import express from 'express';
import { timingSafeEqual, randomBytes, scrypt } from 'crypto';
import { promisify } from 'util';
import { createClient } from '@supabase/supabase-js';
import { validateTelemetryPayload, toTelemetryRow, type FunnelEventName } from '../lib/telemetry.js';

const app = express();
app.use(express.json());

// Instanciar cliente do Supabase para processamento seguro no backend
const supabaseUrl = process.env.VITE_SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';

const supabaseClient = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false }
}) : null;


// Base da API do Asaas: sandbox por padrão; produção via ASAAS_API_URL
// (ex.: https://api.asaas.com/v3). Nunca hardcode a URL nos endpoints.
const ASAAS_API_URL = (process.env.ASAAS_API_URL || 'https://sandbox.asaas.com/api/v3').replace(/\/$/, '');

const asaasHeaders = (apiKey: string) => ({
  'Content-Type': 'application/json',
  'access_token': apiKey
});

async function fetchAsaasPayment(paymentId: string, apiKey: string) {
  const response = await fetch(`${ASAAS_API_URL}/payments/${encodeURIComponent(paymentId)}`, {
    method: 'GET',
    headers: asaasHeaders(apiKey)
  });
  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Impossível verificar pagamento na API do Asaas (${response.status}): ${errText}`);
  }
  return response.json();
}

// Autenticação: exige o JWT de sessão do Supabase (Authorization: Bearer ...)
// e expõe o usuário validado em req.authUser. Sem isso, qualquer pessoa na
// internet poderia usar as rotas que operam com a service-role key.
async function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  try {
    if (!supabaseClient) {
      return res.status(500).json({ success: false, message: 'Cliente Supabase não inicializado no servidor.' });
    }
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ success: false, message: 'Não autenticado.' });
    }
    const { data, error } = await supabaseClient.auth.getUser(token);
    if (error || !data?.user) {
      return res.status(401).json({ success: false, message: 'Sessão inválida ou expirada.' });
    }
    (req as any).authUser = data.user;
    return next();
  } catch (err) {
    console.error('Erro de autenticação:', err);
    return res.status(401).json({ success: false, message: 'Não autenticado.' });
  }
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}


const scryptAsync = promisify(scrypt);

// ---------------------------------------------------------------------------
// Rate limiting (janela fixa, em memória).
// ATENÇÃO: em ambiente serverless cada instância tem seu próprio contador,
// então isto é uma proteção best-effort contra abuso/rajadas, não um limite
// global exato. Para limite global seria preciso um store compartilhado
// (ex.: Redis/Upstash).
// ---------------------------------------------------------------------------
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function clientIp(req: express.Request): string {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || req.ip || req.socket?.remoteAddress || 'desconhecido';
}

function rateLimit(options: { max: number; windowMs?: number; scope: string; perUser?: boolean }) {
  const windowMs = options.windowMs ?? 60_000;
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const now = Date.now();
    if (rateBuckets.size > 10_000) {
      for (const [k, v] of rateBuckets) if (v.resetAt <= now) rateBuckets.delete(k);
    }
    const userPart = options.perUser ? ((req as any).authUser?.id || 'anon') : '';
    const key = `${options.scope}:${userPart}:${clientIp(req)}`;
    let bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      rateBuckets.set(key, bucket);
    }
    bucket.count += 1;
    if (bucket.count > options.max) {
      const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({
        success: false,
        message: 'Muitas tentativas em pouco tempo. Aguarde um minuto e tente novamente.'
      });
    }
    return next();
  };
}

// ---------------------------------------------------------------------------
// Senha administrativa por usuário (hash scrypt no servidor).
// Formato gravado em profiles.admin_password_hash: scrypt$<salt hex>$<hash hex>
// O hash nunca é devolvido para o navegador.
// ---------------------------------------------------------------------------
async function hashAdminPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

async function verifyAdminPasswordHash(password: string, stored: string): Promise<boolean> {
  const parts = String(stored || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  try {
    const derived = (await scryptAsync(password, parts[1], 64)) as Buffer;
    const expected = Buffer.from(parts[2], 'hex');
    return expected.length === derived.length && timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

async function getAdminPasswordHash(userId: string): Promise<string | null> {
  const { data, error } = await supabaseClient!
    .from('profiles')
    .select('admin_password_hash')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return data?.admin_password_hash || null;
}

const digitsOnly = (value?: string) => String(value || '').replace(/\D/g, '');
// Normaliza telefone brasileiro: remove o 55 do país quando presente.
function normalizePhone(value?: string): string {
  let digits = digitsOnly(value);
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    digits = digits.slice(2);
  }
  return digits;
}

// ---------------------------------------------------------------------------
// Telemetria (monitoramento de erros + funil cadastro→trial→pagante).
// Fail-soft absoluto: sem a tabela (antes da migração 20261227_telemetry)
// ou com qualquer erro, a gravação falha em silêncio e NADA quebra para o
// lojista. Payload validado/sanitizado em lib/telemetry.ts; user_id vem
// do JWT quando logado, nunca do corpo da requisição.
// ---------------------------------------------------------------------------
async function insertTelemetry(
  kind: 'event' | 'error',
  name: string,
  userId: string | null,
  extra?: { props?: Record<string, string | number | boolean>; route?: string },
): Promise<void> {
  try {
    if (!supabaseClient) return;
    const payload = validateTelemetryPayload({ kind, name, ...extra });
    if (!payload) return;
    await supabaseClient.from('telemetry_events').insert([toTelemetryRow(payload, userId)]);
  } catch {
    // Silêncio proposital: telemetria não pode derrubar fluxo nenhum.
  }
}

function trackServerEvent(
  name: FunnelEventName,
  userId: string | null,
  props?: Record<string, string | number | boolean>,
): void {
  void insertTelemetry('event', name, userId, { props });
}

app.post('/api/telemetry', rateLimit({ scope: 'telemetry', max: 60 }), async (req, res) => {
  try {
    const payload = validateTelemetryPayload(req.body);
    if (!payload) {
      return res.status(400).json({ success: false, message: 'Payload de telemetria inválido.' });
    }
    // Autenticação opcional: visitante (landing/cadastro) também conta
    // no funil; logado, o user_id vem do JWT validado.
    let userId: string | null = null;
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (token && supabaseClient) {
      const { data } = await supabaseClient.auth.getUser(token).catch(() => ({ data: null }));
      userId = data?.user?.id || null;
    }
    if (supabaseClient) {
      // Erro aqui (ex.: tabela ainda não criada) não vira erro para o
      // cliente: responde sucesso e segue a vida.
      await supabaseClient
        .from('telemetry_events')
        .insert([toTelemetryRow(payload, userId)])
        .then(undefined, () => undefined);
    }
    return res.json({ success: true });
  } catch {
    return res.json({ success: true });
  }
});

// Rota de Health Check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', serverTime: new Date().toISOString() });
});

// Proxy da API do Asaas Sandbox com tratamento refinado de erros
app.post('/api/asaas/create-pix', requireAuth, rateLimit({ scope: 'create-pix', max: 10, perUser: true }), async (req, res) => {
  try {
    const { name, email, cpfCnpj, userId } = req.body;
    const apiKey = process.env.ASAAS_API_KEY;

    // Validação estrita para a chave de API do Asaas
    if (!apiKey || apiKey.trim() === '') {
      return res.status(500).json({
        success: false,
        error: 'Chave de API do Asaas (ASAAS_API_KEY) não encontrada pelo servidor. Por favor, adicione-a como variável de ambiente (.env).',
        message: 'Chave de API do Asaas (ASAAS_API_KEY) não encontrada pelo servidor. Por favor, adicione-a como variável de ambiente (.env).'
      });
    }

    // O usuário só pode gerar cobrança para si mesmo
    const authUser = (req as any).authUser;
    if (userId && userId !== authUser.id) {
      return res.status(403).json({ success: false, message: 'userId não corresponde ao usuário autenticado.' });
    }
    if (email && authUser.email && email.toLowerCase() !== authUser.email.toLowerCase()) {
      return res.status(403).json({ success: false, message: 'E-mail não corresponde ao usuário autenticado.' });
    }

    if (!name || !email || !userId) {
      return res.status(400).json({ 
        success: false, 
        message: 'Parâmetros name, email e userId são obrigatórios.' 
      });
    }

    const cleanCpfCnpj = (cpfCnpj || '00000000000').replace(/\D/g, '');
    const headers = {
      'Content-Type': 'application/json',
      'access_token': apiKey
    };

    console.log(`Buscando se cliente com email ${email} ou CPF ${cleanCpfCnpj} já existe no Asaas...`);
    // 1. Verificar se o cliente já existe para evitar duplicidades
    const searchUrl = `${ASAAS_API_URL}/customers?email=${encodeURIComponent(email)}`;
    const searchResponse = await fetch(searchUrl, { method: 'GET', headers });
    
    if (!searchResponse.ok) {
      const errText = await searchResponse.text();
      throw new Error(`Falha ao buscar cliente no Asaas (${searchResponse.status}): ${errText}`);
    }

    const searchData = await searchResponse.json();

    let customerId = '';
    if (searchData.data && searchData.data.length > 0) {
      customerId = searchData.data[0].id;
      console.log(`Cliente encontrado no Asaas. ID: ${customerId}`);
    } else {
      // Se não encontrar, cria um novo
      console.log(`Cliente não encontrado. Criando novo cliente no Asaas...`);
      const createCustResponse = await fetch(`${ASAAS_API_URL}/customers`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name,
          email,
          cpfCnpj: cleanCpfCnpj,
          notificationDisabled: true
        })
      });
      
      if (!createCustResponse.ok) {
        const errMsg = await createCustResponse.text();
        console.error('Erro Asaas cadastrar cliente:', errMsg);
        throw new Error('Falha ao cadastrar cliente no Asaas: ' + errMsg);
      }
      
      const newCustData = await createCustResponse.json();
      customerId = newCustData.id;
      console.log(`Novo cliente cadastrado com sucesso. ID: ${customerId}`);
    }

    // Salva o ID do cliente Asaas no Supabase para uso futuro (como histórico de faturas)
    if (supabaseClient && customerId) {
      const { error: updateCustError } = await supabaseClient
        .from('profiles')
        .update({ asaas_customer_id: customerId })
        .eq('id', userId);
      if (updateCustError) {
        console.error('Erro ao salvar asaas_customer_id no perfil:', updateCustError);
      } else {
        console.log(`asaas_customer_id registrado com sucesso no Supabase para ${userId}`);
      }
    }

    // 2. Criar Cobrança para PIX
    console.log(`Criando cobrança PIX para o cliente ${customerId}...`);
    // Data de vencimento: amanhã
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dueDate = tomorrow.toISOString().split('T')[0];

    const paymentResponse = await fetch(`${ASAAS_API_URL}/payments`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        customer: customerId,
        billingType: 'PIX',
        value: 14.90,
        dueDate,
        description: 'Assinatura Vendeei Mensal - ' + email,
        externalReference: userId
      })
    });

    if (!paymentResponse.ok) {
      const errMsg = await paymentResponse.text();
      console.error('Erro Asaas cadastrar cobrança:', errMsg);
      throw new Error('Falha ao gerar cobrança no Asaas: ' + errMsg);
    }

    const paymentData = await paymentResponse.json();
    const paymentId = paymentData.id;
    console.log(`Cobrança criada com êxito. PaymentID: ${paymentId}`);

    // 3. Obter QR Code Pix e Copia e Cola Payload
    console.log(`Buscando QR Code Pix para o pagamento ${paymentId}...`);
    const qrCodeResponse = await fetch(`${ASAAS_API_URL}/payments/${paymentId}/pixQrCode`, {
      method: 'GET',
      headers
    });

    if (!qrCodeResponse.ok) {
      const errMsg = await qrCodeResponse.text();
      console.error('Erro Asaas buscar código Pix:', errMsg);
      throw new Error('Falha ao obter QR Code do Asaas: ' + errMsg);
    }

    const qrCodeData = await qrCodeResponse.json();
    console.log('QR Code Pix e Payload gerados com sucesso!');
    trackServerEvent('pix_generated', authUser.id);

    return res.json({
      success: true,
      simulated: false,
      paymentId,
      encodedImage: qrCodeData.encodedImage, // Base64 da imagem
      payload: qrCodeData.payload // Copia e cola string
    });

  } catch (error: any) {
    console.error('Erro geral detectado no backend (create-pix):', error);
    return res.status(500).json({ 
      success: false, 
      error: error.message || 'Erro desconhecido no servidor para o gateway Asaas.',
      message: error.message || 'Erro desconhecido no servidor para o gateway Asaas.' 
    });
  }
});

// Polling de pagamento com tratamento refinado de erros
app.get('/api/asaas/check-payment/:paymentId', requireAuth, async (req, res) => {
  try {
    const paymentId = String(req.params.paymentId);
    const apiKey = process.env.ASAAS_API_KEY;

    if (!apiKey || apiKey.trim() === '') {
      return res.status(400).json({ 
        success: false, 
        error: 'Chave do Asaas ausente no servidor.',
        message: 'Chave do Asaas ausente no servidor.' 
      });
    }

    const data = await fetchAsaasPayment(paymentId, apiKey);

    // Só o dono da cobrança pode consultar o status dela
    if (data.externalReference !== (req as any).authUser.id) {
      return res.status(403).json({ success: false, message: 'Pagamento não pertence ao usuário autenticado.' });
    }
    return res.json({
      success: true,
      simulated: false,
      status: data.status,
      billingType: data.billingType
    });
  } catch (error: any) {
    console.error('Erro ao verificar pagamento:', error);
    return res.status(500).json({ 
      success: false, 
      error: error.message,
      message: error.message 
    });
  }
});

// Listar histórico de pagamentos do cliente Asaas ou usuário ID do Supabase
app.get('/api/asaas/payments/:customerId', requireAuth, async (req, res) => {
  try {
    let customerId = String(req.params.customerId);
    const apiKey = process.env.ASAAS_API_KEY;

    if (!apiKey || apiKey.trim() === '') {
      return res.status(400).json({
        success: false,
        error: 'Chave do Asaas ausente no servidor.',
        message: 'Chave do Asaas ausente no servidor.'
      });
    }

    if (!customerId || customerId === 'undefined' || customerId.trim() === '') {
      return res.json({ success: true, payments: [] });
    }

    const headers = {
      'Content-Type': 'application/json',
      'access_token': apiKey
    };

    // Só o próprio usuário pode listar suas cobranças: o parâmetro precisa
    // ser o id dele ou o asaas_customer_id gravado no perfil dele.
    const authUser = (req as any).authUser;
    if (customerId !== authUser.id) {
      const { data: ownProfile } = supabaseClient
        ? await supabaseClient.from('profiles').select('asaas_customer_id').eq('id', authUser.id).maybeSingle()
        : { data: null };
      if (!ownProfile?.asaas_customer_id || customerId !== ownProfile.asaas_customer_id) {
        return res.status(403).json({ success: false, message: 'Sem permissão para listar cobranças de outro usuário.' });
      }
    }

    // Se não for um ID do Asaas (que começa com cus_), vamos obter do Supabase ou buscar no Asaas
    if (!customerId.startsWith('cus_')) {
      let resolvedCustomerId = '';
      if (supabaseClient) {
        const { data: profile } = await supabaseClient
          .from('profiles')
          .select('asaas_customer_id, email')
          .eq('id', customerId)
          .maybeSingle();
        
        if (profile?.asaas_customer_id) {
          resolvedCustomerId = profile.asaas_customer_id;
        } else if (profile?.email) {
          // Busca no Asaas pelo e-mail
          const searchUrl = `${ASAAS_API_URL}/customers?email=${encodeURIComponent(profile.email)}`;
          const searchResponse = await fetch(searchUrl, { method: 'GET', headers });
          if (searchResponse.ok) {
            const searchData = await searchResponse.json();
            if (searchData.data && searchData.data.length > 0) {
              resolvedCustomerId = searchData.data[0].id;
              
              // Salva de volta no banco para agilizar próximas vezes
              await supabaseClient
                .from('profiles')
                .update({ asaas_customer_id: resolvedCustomerId })
                .eq('id', customerId);
            }
          }
        }
      }
      customerId = resolvedCustomerId;
    }

    if (!customerId) {
      return res.json({ success: true, payments: [] });
    }

    const response = await fetch(`${ASAAS_API_URL}/payments?customer=${customerId}`, {
      method: 'GET',
      headers
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Impossível listar pagamentos na API do Asaas (${response.status}): ${errText}`);
    }

    const data = await response.json();
    
    // Simplificar lista de cobranças para o frontend
    const payments = (data.data || []).map((p: any) => ({
      id: p.id,
      dateCreated: p.dateCreated,
      dueDate: p.dueDate,
      paymentDate: p.paymentDate,
      value: p.value,
      billingType: p.billingType,
      status: p.status, // CONFIRMED, RECEIVED, OVERDUE, PENDING, etc.
      invoiceUrl: p.invoiceUrl,
      bankSlipUrl: p.bankSlipUrl,
      transactionReceiptUrl: p.transactionReceiptUrl
    }));

    return res.json({
      success: true,
      payments
    });
  } catch (error: any) {
    console.error('Erro ao listar pagamentos do Asaas:', error);
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Novo Endpoint: Salvar pedidos de clientes do catálogo (Público).
// Público por natureza (vitrine), então NADA que vem do navegador é
// confiável: preço, custo, nome e regra do Pix são relidos do banco, e o
// estoque só baixa com update condicional.
app.post('/api/catalog/order', rateLimit({ scope: 'catalog-order', max: 10 }), async (req: express.Request, res: express.Response) => {
  const decremented: { id: string; quantity: number }[] = [];
  let createdOrderId: string | null = null;
  try {
    const { storeId, cart, name, customerName, customerLastName, customerCpf, customerPhone, customerEmail, paymentMethod, randomCents } = req.body;

    if (!supabaseClient) {
      return res.status(500).json({
        success: false,
        message: 'Cliente Supabase não inicializado no servidor.'
      });
    }

    if (!storeId || typeof storeId !== 'string' || !Array.isArray(cart) || cart.length === 0 || cart.length > 100) {
      return res.status(400).json({
        success: false,
        message: 'Parâmetros storeId e cart são obrigatórios.'
      });
    }
    if (!['pix', 'cash', 'card'].includes(paymentMethod)) {
      return res.status(400).json({ success: false, message: 'Forma de pagamento inválida.' });
    }

    // Normaliza o carrinho: só id + quantidade inteira válida, somando duplicados
    const qtyById = new Map<string, number>();
    for (const item of cart) {
      const id = typeof item?.id === 'string' ? item.id : '';
      const quantity = Number(item?.quantity);
      if (!id || !Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
        return res.status(400).json({ success: false, message: 'Item do carrinho inválido.' });
      }
      qtyById.set(id, (qtyById.get(id) || 0) + quantity);
    }
    for (const quantity of qtyById.values()) {
      if (quantity > 100) {
        return res.status(400).json({ success: false, message: 'Quantidade por produto acima do limite.' });
      }
    }

    // Configurações reais da loja (aberto/fechado e regra do Pix) vêm do banco
    const { data: settingsRow } = await supabaseClient
      .from('app_settings')
      .select('value, catalog_open')
      .eq('key', 'catalog_settings_' + storeId)
      .maybeSingle();
    if (settingsRow && settingsRow.catalog_open === false) {
      return res.status(400).json({ success: false, message: 'Catálogo fechado no momento.' });
    }
    const pixRule = settingsRow?.value?.pix_rule || 'valor_real';
    const storeWhatsapp = settingsRow?.value?.whatsapp_number || '';

    // Nome da loja para a mensagem de confirmação (best-effort).
    let storeName = '';
    try {
      const { data: profileRow } = await supabaseClient
        .from('profiles')
        .select('store_name')
        .eq('id', storeId)
        .maybeSingle();
      storeName = profileRow?.store_name || '';
    } catch {
      storeName = '';
    }

    // Produtos reais da loja — preço/custo/nome/estoque do banco, nunca do cliente
    const productIds = [...qtyById.keys()];
    const { data: dbProducts, error: productsError } = await supabaseClient
      .from('products')
      .select('id, name, price, cost_price, stock')
      .eq('user_id', storeId)
      .in('id', productIds);
    if (productsError) throw productsError;
    const productById = new Map((dbProducts || []).map((p: any) => [String(p.id), p]));
    for (const [id, quantity] of qtyById) {
      const product = productById.get(id);
      if (!product) {
        return res.status(400).json({ success: false, message: 'Produto não encontrado nesta loja.' });
      }
      if (Number(product.stock) < quantity) {
        return res.status(400).json({ success: false, message: `Estoque insuficiente para ${product.name}.` });
      }
    }

    const lines = [...qtyById.entries()].map(([id, quantity]) => {
      const product = productById.get(id);
      return {
        id,
        quantity,
        name: product.name,
        price: Number(product.price) || 0,
        costPrice: Number(product.cost_price) || 0,
        stock: Number(product.stock) || 0
      };
    });

    // Calcular totais a partir do banco. Os centavos aleatórios do Pix são
    // limitados a R$ 0,20 (faixa que a vitrine gera) e a regra é a da loja.
    const total = lines.reduce((sum, p) => sum + p.price * p.quantity, 0);
    let finalTotalWithCents = total;
    if (paymentMethod === 'pix') {
      const cents = Math.min(0.20, Math.max(0, Number(randomCents) || 0));
      if (pixRule === 'pix_identified') {
        finalTotalWithCents = total + cents;
      } else if (pixRule === 'pix_promotional') {
        finalTotalWithCents = Math.max(0, total - cents);
      }
    }
    finalTotalWithCents = Number(finalTotalWithCents.toFixed(2));

    const costTotal = lines.reduce((sum, item) => sum + item.costPrice * item.quantity, 0);
    const profitValue = Number((finalTotalWithCents - costTotal).toFixed(2));
    const profit = isNaN(profitValue) ? 0 : profitValue;

    // Define expiração (30 minutos a partir de agora)
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const orderId = `${Date.now()}`;

    const constructedName = `${customerName || ''} ${customerLastName || ''}`.trim();
    const finalCustomerName = constructedName || name || 'Cliente do Catálogo';
    let saleCustomerName = finalCustomerName.toUpperCase();

    let customerIdFoundOrCreated: string | null = null;

    // 0. Salvar ou atualizar cliente na tabela 'customers' (Prevenção de Duplicidade)
    try {
      const cleanDigits = (str?: string) => (str || '').replace(/\D/g, '');
      const cleanEmailStr = (customerEmail || '').trim().toLowerCase();
      const cleanPhoneStr = (customerPhone || '').trim();
      const cleanPhoneDigits = cleanDigits(customerPhone);
      const cleanCpfDigits = cleanDigits(customerCpf);

      // Buscar todos os clientes existentes do lojista
      const { data: existingStoreCustomers } = await supabaseClient
        .from('customers')
        .select('id, name, phone, cpf, email')
        .eq('user_id', storeId)
        .limit(5000);

      let existingCust: any = null;

      if (existingStoreCustomers && existingStoreCustomers.length > 0) {
        const byPhone = existingStoreCustomers.find((c: any) =>
          cleanPhoneDigits.length >= 8 && normalizePhone(c.phone) === normalizePhone(customerPhone));
        const byEmail = existingStoreCustomers.find((c: any) =>
          cleanEmailStr.length > 0 && (c.email || '').trim().toLowerCase() === cleanEmailStr);
        const byCpf = existingStoreCustomers.find((c: any) =>
          cleanCpfDigits.length >= 11 && cleanDigits(c.cpf) === cleanCpfDigits);

        // E-mail/CPF de OUTRO cliente (telefone diferente) = conflito.
        // A mensagem não expõe nenhum dado do outro cliente.
        const conflict = [byEmail, byCpf].find((c: any) => c && (!byPhone || c.id !== byPhone.id));
        if (conflict) {
          const isCpf = byCpf && conflict.id === byCpf.id;
          return res.status(400).json({
            success: false,
            message: isCpf
              ? 'Este CPF já está cadastrado no sistema.'
              : 'Este E-mail já está sendo utilizado por outro cliente.'
          });
        }
        existingCust = byPhone || null;
      }

      if (existingCust) {
        const cPhoneDigits = cleanDigits(existingCust.phone);
        const cCpfDigits = cleanDigits(existingCust.cpf);
        const cEmailLower = (existingCust.email || '').trim().toLowerCase();

        const phoneMatches = cleanPhoneDigits.length >= 8 && normalizePhone(existingCust.phone) === normalizePhone(customerPhone);

        if (!phoneMatches) {
          let mensAviso = "Dados de contato já cadastrados em nossa base.";
          if (cleanCpfDigits.length >= 11 && cCpfDigits === cleanCpfDigits) {
            mensAviso = "Este CPF já está cadastrado no sistema.";
          } else if (cleanEmailStr.length > 0 && cEmailLower === cleanEmailStr) {
            mensAviso = "Este E-mail já está sendo utilizado por outro cliente.";
          } else if (cleanPhoneDigits.length >= 8 && cPhoneDigits === cleanPhoneDigits) {
            mensAviso = "Este WhatsApp/Telefone já está cadastrado em nossa base.";
          }

          console.log(`[Catálogo] Bloqueado backend: ${mensAviso} para ${finalCustomerName}`);
          return res.status(400).json({
            message: mensAviso
          });
        }

        saleCustomerName = (existingCust.name || finalCustomerName).toUpperCase();
        customerIdFoundOrCreated = existingCust.id;

        await supabaseClient
          .from('customers')
          .update({
            phone: cleanPhoneStr || existingCust.phone || undefined,
            cpf: customerCpf || existingCust.cpf || undefined,
            email: customerEmail || existingCust.email || undefined,
          })
          .eq('id', existingCust.id);
      } else {
        const { data: newCustData, error: newCustErr } = await supabaseClient
          .from('customers')
          .insert([{
            user_id: storeId,
            name: finalCustomerName.toUpperCase(),
            last_name: customerLastName || '',
            phone: cleanPhoneStr || '',
            cpf: customerCpf || '',
            email: customerEmail || '',
            total_spent: 0
          }])
          .select('id')
          .single();

        if (!newCustErr && newCustData) {
          customerIdFoundOrCreated = newCustData.id;
        }
      }
    } catch (custErr) {
      console.error('Erro ao salvar/atualizar cliente na base customers:', custErr);
    }

    // 1. Baixar estoque com update condicional (só baixa se ainda houver
    // estoque suficiente e o produto for desta loja). Se qualquer item
    // falhar, devolve o que já baixou e não cria a venda.
    for (const line of lines) {
      const { data: updated, error: stockError } = await supabaseClient
        .from('products')
        .update({ stock: line.stock - line.quantity })
        .eq('id', line.id)
        .eq('user_id', storeId)
        .eq('stock', line.stock)
        .gte('stock', line.quantity)
        .select('id');
      if (stockError || !updated || updated.length === 0) {
        throw new Error(`Estoque insuficiente ou alterado para ${line.name}. Tente novamente.`);
      }
      decremented.push({ id: line.id, quantity: line.quantity });
    }

    // 2. Criar a venda no banco usando bypass do RLS (Service Role)
    const { error: saleError } = await supabaseClient
      .from('sales')
      .insert([{
        id: orderId,
        user_id: storeId,
        customer_id: customerIdFoundOrCreated,
        subtotal: Number(total.toFixed(2)),
        total: finalTotalWithCents,
        discount: 0,
        surcharge: 0,
        profit,
        customer_name: saleCustomerName,
        payment_method: paymentMethod,
        payment_option_type: paymentMethod === 'pix' ? pixRule : null,
        status: paymentMethod === 'pix' ? 'awaiting_payment' : 'completed',
        timestamp: new Date().toISOString(),
        expires_at: expiresAt
      }])
      .select('id')
      .single();

    if (saleError) {
      console.error('Erro ao salvar venda no Supabase (Catalog API):', saleError);
      throw saleError;
    }
    createdOrderId = orderId;

    // 3. Criar itens da venda com os valores do banco
    const saleItems = lines.map((item) => ({
      user_id: storeId,
      sale_id: orderId,
      product_id: item.id,
      name: item.name,
      quantity: item.quantity,
      price_at_sale: item.price,
      cost_price_at_sale: item.costPrice
    }));

    const { error: itemsError } = await supabaseClient
      .from('sale_items')
      .insert(saleItems);

    if (itemsError) {
      console.error('Erro ao salvar itens da venda no Supabase (Catalog API):', itemsError);
      throw itemsError;
    }

    trackServerEvent('catalog_order_placed', storeId, { payment_method: paymentMethod });

    // Resumo confirmado pelo servidor: a tela de confirmação e a mensagem
    // de WhatsApp usam estes itens/valores (do banco), não o carrinho local.
    return res.json({
      success: true,
      orderId,
      expiresAt,
      order: {
        id: orderId,
        items: lines.map((line) => ({ name: line.name, quantity: line.quantity, price: line.price })),
        subtotal: Number(total.toFixed(2)),
        total: finalTotalWithCents,
        paymentMethod,
        customerName: saleCustomerName
      },
      store: {
        name: storeName,
        whatsappNumber: storeWhatsapp
      }
    });

  } catch (error: any) {
    // Rollback: apaga a venda/itens criados e devolve o estoque baixado
    if (supabaseClient) {
      try {
        if (createdOrderId) {
          await supabaseClient.from('sale_items').delete().eq('sale_id', createdOrderId);
          await supabaseClient.from('sales').delete().eq('id', createdOrderId);
        }
        for (const item of decremented) {
          const { data: pData } = await supabaseClient
            .from('products').select('stock').eq('id', item.id).single();
          if (pData) {
            await supabaseClient
              .from('products')
              .update({ stock: Number(pData.stock) + item.quantity })
              .eq('id', item.id);
          }
        }
      } catch (rollbackErr) {
        console.error('Erro no rollback do pedido do catálogo:', rollbackErr);
      }
    }
    console.error('Erro ao criar pedido do catálogo no servidor:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Erro ao processar pedido no servidor.'
    });
  }
});

// Cancelar pedido e devolver estoque.
// Só cancela pedido DESTA loja ainda aguardando pagamento, uma única vez:
// a transição de status é condicional, então cancelar duas vezes não
// devolve estoque em dobro.
app.post('/api/catalog/cancel-order', rateLimit({ scope: 'catalog-cancel', max: 10 }), async (req: express.Request, res: express.Response) => {
  try {
    const { orderId, storeId } = req.body;

    if (!supabaseClient) {
      return res.status(500).json({
        success: false,
        message: 'Cliente Supabase não inicializado no servidor.'
      });
    }

    if (!orderId || !storeId) {
      return res.status(400).json({
        success: false,
        message: 'Parâmetros orderId e storeId são obrigatórios.'
      });
    }

    // Transição atômica: só cancela se for da loja e estiver aguardando pagamento
    const { data: canceled, error: cancelError } = await supabaseClient
      .from('sales')
      .update({ status: 'canceled' })
      .eq('id', orderId)
      .eq('user_id', storeId)
      .eq('status', 'awaiting_payment')
      .select('id');

    if (cancelError) throw cancelError;
    if (!canceled || canceled.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Pedido não encontrado, já cancelado ou não está aguardando pagamento.'
      });
    }

    // Devolve o estoque dos itens (só roda na transição válida acima)
    const { data: items, error: itemsError } = await supabaseClient
      .from('sale_items')
      .select('product_id, quantity')
      .eq('sale_id', orderId)
      .eq('user_id', storeId);

    if (itemsError) {
      console.error('Erro ao buscar itens da venda para cancelamento:', itemsError);
    } else if (items && items.length > 0) {
      for (const item of items) {
        if (item.product_id) {
          const { data: pData } = await supabaseClient
            .from('products')
            .select('stock')
            .eq('id', item.product_id)
            .eq('user_id', storeId)
            .single();
          if (pData) {
            const newStock = Number(pData.stock) + Number(item.quantity);
            await supabaseClient
              .from('products')
              .update({ stock: newStock })
              .eq('id', item.product_id)
              .eq('user_id', storeId);
          }
        }
      }
    }

    // Remove a venda cancelada (CASCADE remove os itens)
    const { error: deleteError } = await supabaseClient
      .from('sales')
      .delete()
      .eq('id', orderId)
      .eq('user_id', storeId)
      .eq('status', 'canceled');

    if (deleteError) {
      console.error('Erro ao deletar venda cancelada:', deleteError);
      throw deleteError;
    }

    return res.json({
      success: true,
      message: 'Pedido cancelado e estoque devolvido com sucesso.'
    });

  } catch (error: any) {
    console.error('Erro ao cancelar pedido no servidor:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Erro ao cancelar pedido no servidor.'
    });
  }
});


// ---------------------------------------------------------------------------
// Senha administrativa por usuário.
// Substitui a antiga senha global em texto puro ('admin' / app_settings):
// cada lojista tem a sua, guardada só como hash scrypt no servidor.
// ---------------------------------------------------------------------------
app.get('/api/admin-password/status', requireAuth, async (req, res) => {
  try {
    const hash = await getAdminPasswordHash((req as any).authUser.id);
    return res.json({ success: true, configured: !!hash });
  } catch (err) {
    console.error('Erro ao consultar status da senha admin:', err);
    return res.status(500).json({ success: false, message: 'Erro ao consultar a senha administrativa.' });
  }
});

app.post('/api/admin-password/set', requireAuth, rateLimit({ scope: 'admin-password-set', max: 10, perUser: true }), async (req, res) => {
  try {
    const userId = (req as any).authUser.id;
    const { currentPassword, newPassword } = req.body || {};
    if (typeof newPassword !== 'string' || newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({ success: false, message: 'A nova senha deve ter no mínimo 6 caracteres.' });
    }
    const existingHash = await getAdminPasswordHash(userId);
    if (existingHash) {
      const ok = typeof currentPassword === 'string'
        && await verifyAdminPasswordHash(currentPassword, existingHash);
      if (!ok) {
        return res.status(401).json({ success: false, message: 'Senha atual incorreta.' });
      }
    }
    const { data: updated, error } = await supabaseClient!
      .from('profiles')
      .update({ admin_password_hash: await hashAdminPassword(newPassword) })
      .eq('id', userId)
      .select('id');
    if (error) throw error;
    if (!updated || updated.length === 0) {
      return res.status(404).json({ success: false, message: 'Perfil não encontrado.' });
    }
    return res.json({ success: true, configured: true });
  } catch (err) {
    console.error('Erro ao definir senha admin:', err);
    return res.status(500).json({ success: false, message: 'Erro ao salvar a senha administrativa.' });
  }
});

app.post('/api/admin-password/verify', requireAuth, rateLimit({ scope: 'admin-password-verify', max: 10, perUser: true }), async (req, res) => {
  try {
    const { password } = req.body || {};
    if (typeof password !== 'string' || !password) {
      return res.status(400).json({ success: false, message: 'Senha obrigatória.' });
    }
    const hash = await getAdminPasswordHash((req as any).authUser.id);
    if (!hash) {
      return res.json({ success: true, valid: false, configured: false });
    }
    const valid = await verifyAdminPasswordHash(password, hash);
    return res.json({ success: true, valid, configured: true });
  } catch (err) {
    console.error('Erro ao verificar senha admin:', err);
    return res.status(500).json({ success: false, message: 'Erro ao verificar a senha administrativa.' });
  }
});

// Recuperação da senha administrativa esquecida: o lojista prova que é o
// dono da conta informando a senha de LOGIN (Supabase Auth) e define uma
// nova senha admin. A senha da conta é conferida no servidor, direto no
// endpoint de token do Supabase Auth, e nunca é gravada nem logada.
app.post('/api/admin-password/reset', requireAuth, rateLimit({ scope: 'admin-password-reset', max: 10, perUser: true }), async (req, res) => {
  try {
    const authUser = (req as any).authUser;
    const { accountPassword, newPassword } = req.body || {};
    if (typeof accountPassword !== 'string' || !accountPassword) {
      return res.status(400).json({ success: false, message: 'Informe a senha da sua conta (a de login).' });
    }
    if (typeof newPassword !== 'string' || newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({ success: false, message: 'A nova senha deve ter no mínimo 6 caracteres.' });
    }
    if (!authUser?.email || !supabaseUrl) {
      return res.status(500).json({ success: false, message: 'Não foi possível recuperar a senha agora.' });
    }

    // Confere a senha da conta no Supabase Auth (grant_type=password).
    // A apikey é a anon (pública); sem ela, usa a chave já configurada.
    const apikey = process.env.VITE_SUPABASE_ANON_KEY || supabaseKey;
    const tokenResponse = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey, Authorization: `Bearer ${apikey}` },
      body: JSON.stringify({ email: authUser.email, password: accountPassword })
    });
    if (!tokenResponse.ok) {
      return res.status(401).json({ success: false, message: 'Senha da conta incorreta.' });
    }
    const tokenData: any = await tokenResponse.json().catch(() => null);
    // A senha precisa ser da MESMA conta da sessão (não de outra conta).
    if (!tokenData?.user?.id || tokenData.user.id !== authUser.id) {
      return res.status(401).json({ success: false, message: 'Senha da conta incorreta.' });
    }

    const { data: updated, error } = await supabaseClient!
      .from('profiles')
      .update({ admin_password_hash: await hashAdminPassword(newPassword) })
      .eq('id', authUser.id)
      .select('id');
    if (error) throw error;
    if (!updated || updated.length === 0) {
      return res.status(404).json({ success: false, message: 'Perfil não encontrado.' });
    }
    return res.json({ success: true, configured: true });
  } catch (err) {
    console.error('Erro ao recuperar senha admin:', err);
    return res.status(500).json({ success: false, message: 'Erro ao recuperar a senha administrativa.' });
  }
});

// Reconhecimento de cliente da vitrine pública.
// Antes o navegador baixava TODOS os clientes da loja (nome, e-mail, CPF,
// telefone). Agora a busca é no servidor e a resposta traz só se achou e o
// primeiro nome, para a saudação — nenhum outro dado pessoal sai daqui.
app.post('/api/catalog/customer-lookup', rateLimit({ scope: 'customer-lookup', max: 20 }), async (req: express.Request, res: express.Response) => {
  try {
    const { storeId, phone } = req.body || {};
    const normalized = normalizePhone(typeof phone === 'string' ? phone : '');
    if (!storeId || typeof storeId !== 'string' || normalized.length < 10 || normalized.length > 11) {
      return res.status(400).json({ success: false, message: 'Informe a loja e um telefone válido com DDD.' });
    }
    if (!supabaseClient) {
      return res.status(500).json({ success: false, message: 'Cliente Supabase não inicializado no servidor.' });
    }
    const { data: customers, error } = await supabaseClient
      .from('customers')
      .select('name, phone')
      .eq('user_id', storeId)
      .limit(5000);
    if (error) throw error;
    const found = (customers || []).find((c: any) => normalizePhone(c.phone) === normalized);
    if (!found) {
      return res.json({ success: true, found: false });
    }
    const firstName = String(found.name || '').trim().split(/\s+/)[0] || '';
    return res.json({ success: true, found: true, firstName });
  } catch (err) {
    console.error('Erro no reconhecimento de cliente do catálogo:', err);
    return res.status(500).json({ success: false, message: 'Erro ao verificar o telefone.' });
  }
});

// Webhook do Asaas.
// Defesa em duas camadas: (1) token do webhook no header
// 'asaas-access-token' (configurar ASAAS_WEBHOOK_TOKEN aqui e o mesmo
// valor no painel do Asaas); (2) antes de ativar, busca o pagamento na
// API do Asaas e confirma status + externalReference — nunca confia só
// no corpo da requisição.
app.post('/api/asaas/webhook', async (req, res) => {
  try {
    const webhookToken = process.env.ASAAS_WEBHOOK_TOKEN;
    if (webhookToken) {
      const received = String(req.headers['asaas-access-token'] || '');
      if (!safeEqual(received, webhookToken)) {
        console.warn('Webhook do Asaas rejeitado: token inválido.');
        return res.status(401).json({ success: false, error: 'Token do webhook inválido.' });
      }
    } else if (process.env.NODE_ENV === 'production') {
      console.error('ASAAS_WEBHOOK_TOKEN não configurado em produção. Webhook rejeitado.');
      return res.status(500).json({ success: false, error: 'Webhook não configurado no servidor.' });
    } else {
      console.warn('AVISO: ASAAS_WEBHOOK_TOKEN não configurado; aceitando webhook sem token apenas fora de produção.');
    }

    const event = req.body;
    console.log('Webhook do Asaas recebido:', event?.event, event?.payment?.id);

    if (event && (event.event === 'PAYMENT_CONFIRMED' || event.event === 'PAYMENT_RECEIVED')) {
      const paymentData = event.payment;
      if (!paymentData?.id) {
        console.warn('payment.id ausente no corpo do webhook.');
        return res.status(400).json({ success: false, error: 'payment.id ausente.' });
      }

      const apiKey = process.env.ASAAS_API_KEY;
      if (!apiKey || apiKey.trim() === '') {
        console.error('ASAAS_API_KEY ausente; não é possível verificar o pagamento do webhook.');
        return res.status(500).json({ success: false, error: 'Gateway não configurado no servidor.' });
      }
      if (!supabaseClient) {
        console.error('supabaseClient não inicializado no backend. Chaves do Supabase ausentes.');
        return res.status(500).json({ success: false, error: 'Banco não configurado no servidor.' });
      }

      // Confirma na fonte: status real e dono real do pagamento
      const verified = await fetchAsaasPayment(String(paymentData.id), apiKey);
      if (verified.status !== 'CONFIRMED' && verified.status !== 'RECEIVED') {
        console.warn(`Webhook ignorado: pagamento ${paymentData.id} está ${verified.status}, não confirmado.`);
        return res.status(200).json({ received: true, ignored: true });
      }
      const userId = verified.externalReference;
      if (!userId) {
        console.warn('externalReference (userId) não encontrado no pagamento verificado.');
        return res.status(200).json({ received: true, ignored: true });
      }

      const expiryDate = new Date();
      expiryDate.setDate(expiryDate.getDate() + 30);
      const ISOExpiry = expiryDate.toISOString();

      const { error } = await supabaseClient
        .from('profiles')
        .update({
          subscription_status: 'active',
          subscription_expiry: ISOExpiry,
          expires_at: ISOExpiry
        })
        .eq('id', userId);

      if (error) {
        console.error(`Erro ao atualizar perfil do usuário ${userId} por webhook:`, error);
        throw error;
      }

      console.log(`Sucesso na ativação do usuário: ${userId}.`);
      // Fonte confiável do funil: pagamento confirmado no Asaas.
      trackServerEvent('subscription_paid', userId);
    }
    return res.status(200).json({ received: true });
  } catch (error: any) {
    console.error('Erro no webhook:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

export default app;
