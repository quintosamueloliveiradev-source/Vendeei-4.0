import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, ShoppingBag, Plus, Minus, X, Trash2, ChevronRight, Store, QrCode, Copy, Check, MessageCircle, CheckCircle2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { Product } from '../types';
import { buildOrderWhatsAppMessage, buildWhatsAppUrl, formatBRL, OrderMessageItem } from '../lib/whatsapp';

// Resumo do pedido confirmado pelo servidor (itens/total do banco), usado na
// tela de confirmação e na mensagem de WhatsApp para a loja.
interface ConfirmedOrder {
  orderId: string;
  expiresAt: string | null;
  items: OrderMessageItem[];
  total: number;
  storeName: string;
  whatsappNumber: string;
}

interface CartItem extends Product {
  quantity: number;
}

export const Catalog: React.FC = () => {
  const [searchParams] = useSearchParams();
  const storeId = searchParams.get('store');
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  
  // Checkout State
  const [customerName, setCustomerName] = useState('');
  const [customerLastName, setCustomerLastName] = useState('');
  const [customerCpf, setCustomerCpf] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [duplicateErrors, setDuplicateErrors] = useState({
    cpf: false,
    phone: false,
    email: false
  });
  const [errorMessages, setErrorMessages] = useState({
    cpf: '',
    phone: '',
    email: ''
  });
  const [deliveryType, setDeliveryType] = useState<'pickup' | 'delivery'>('pickup');
  const [address, setAddress] = useState('');
  const [number, setNumber] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [reference, setReference] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'pix' | 'cash' | 'card'>('pix');
  const [changeFor, setChangeFor] = useState('');
  const [catalogSettings, setCatalogSettings] = useState({ isOpen: true });
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [pixSettings, setPixSettings] = useState({ key: '', bank: '', rule: 'valor_real' as 'pix_identified' | 'pix_promotional' | 'valor_real' });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [randomCents, setRandomCents] = useState(0);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [checkoutStep, setCheckoutStep] = useState<'cart' | 'pix_instructions' | 'confirmation'>('cart');
  const [confirmedOrder, setConfirmedOrder] = useState<ConfirmedOrder | null>(null);
  const [whatsappOpened, setWhatsappOpened] = useState(false);
  const [stepCheckout, setStepCheckout] = useState<'phone_check' | 'complete_form' | 'ready_to_buy'>('phone_check');
  const [isExistingCustomer, setIsExistingCustomer] = useState(false);
  const [recognizedFirstName, setRecognizedFirstName] = useState('');
  const [isCheckingPhone, setIsCheckingPhone] = useState(false);
  const [avisoTelefone, setAvisoTelefone] = useState('');
  const [copied, setCopied] = useState(false);
  const [pixCopiado, setPixCopiado] = useState(false);
  const pixFoiCopiadoRef = useRef(false);
  const [avisoPix, setAvisoPix] = useState('');

  const resetCustomerForm = () => {
    setCustomerName('');
    setCustomerLastName('');
    setCustomerCpf('');
    setCustomerPhone('');
    setCustomerEmail('');
    setStepCheckout('phone_check');
    setIsExistingCustomer(false);
    setRecognizedFirstName('');
    setAvisoTelefone('');
    setPixCopiado(false);
    pixFoiCopiadoRef.current = false;
    setAvisoPix('');
    setDuplicateErrors({ cpf: false, phone: false, email: false });
    setErrorMessages({ cpf: '', phone: '', email: '' });
  };

  const checkCustomerByPhone = async (phoneToVerify: string) => {
    const cleanDigits = phoneToVerify.replace(/\D/g, '');
    if (!cleanDigits || cleanDigits.length < 8 || !storeId) return;

    setIsCheckingPhone(true);
    try {
      // Busca no servidor: o navegador não baixa mais a base de clientes
      // da loja. A resposta traz só se achou e o primeiro nome.
      const response = await fetch('/api/catalog/customer-lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storeId, phone: phoneToVerify })
      });
      const data = await response.json().catch(() => null);

      if (response.ok && data?.found) {
        // Saúda pelo primeiro nome, mas NÃO pré-preenche e-mail/CPF:
        // o cliente confirma os próprios dados no formulário.
        setRecognizedFirstName(data.firstName || '');
        setIsExistingCustomer(true);
        setStepCheckout('ready_to_buy');
      } else {
        setRecognizedFirstName('');
        setIsExistingCustomer(false);
        setStepCheckout('complete_form');
      }
    } catch (err) {
      console.error("Erro ao verificar telefone:", err);
      setStepCheckout('complete_form');
    } finally {
      setIsCheckingPhone(false);
    }
  };

  const handleVerificarTelefone = async () => {
    const cleanDigits = customerPhone.replace(/\D/g, '');
    if (cleanDigits.length < 11) {
      setAvisoTelefone("Por favor, informe o WhatsApp completo com DDD e 9 dígitos.");
      return;
    }
    setAvisoTelefone('');
    await checkCustomerByPhone(customerPhone);
  };

  const handlePhoneChange = (value: string) => {
    const cleanDigits = value.replace(/\D/g, '');
    if (cleanDigits.length > 11) return;

    if (avisoTelefone) setAvisoTelefone('');

    setCustomerPhone(value);
    if (duplicateErrors.phone) {
      setDuplicateErrors(prev => ({ ...prev, phone: false }));
      setErrorMessages(prev => ({ ...prev, phone: '' }));
    }

    if (cleanDigits.length === 11) {
      checkCustomerByPhone(value);
    } else {
      setStepCheckout('phone_check');
      setIsExistingCustomer(false);
      setRecognizedFirstName('');
    }
  };

  const handleCpfChange = (value: string) => {
    const apenasNumeros = value.replace(/\D/g, '');
    if (apenasNumeros.length <= 11) {
      setCustomerCpf(apenasNumeros);
      if (avisoTelefone) setAvisoTelefone('');
      if (duplicateErrors.cpf) {
        setDuplicateErrors(prev => ({ ...prev, cpf: false }));
        setErrorMessages(prev => ({ ...prev, cpf: '' }));
      }
    }
  };

  const copiarChavePix = () => {
    if (!pixSettings.key) return;
    navigator.clipboard.writeText(pixSettings.key);
    pixFoiCopiadoRef.current = true;
    setCopied(true);
    setPixCopiado(true);
    setAvisoPix('');
    setTimeout(() => setCopied(false), 3000);
  };
  
  useEffect(() => {
    // Gera valor aleatório entre 0.01 e 0.20 apenas quando a opção Pix muda
    if (paymentMethod === 'pix' && pixSettings.rule !== 'valor_real') {
      const val = (Math.floor(Math.random() * 20) + 1) / 100;
      setRandomCents(val);
    } else {
      setRandomCents(0);
    }
  }, [paymentMethod, pixSettings.rule]);

  useEffect(() => {
    const fetchProducts = async () => {
      setLoading(true);
      
      if (!storeId) {
          setLoading(false);
          return;
      }

      try {
        const { data, error } = await supabase
          .from('products')
          .select('*')
          .eq('user_id', storeId)
          .gt('stock', 0);
        
        if (error) throw error;
        setProducts(data || []);
        
        // Buscar configurações do catálogo (status e whatsapp) na tabela app_settings
        const { data: settingsData, error: settingsError } = await supabase
            .from('app_settings')
            .select('value, catalog_open')
            .eq('key', 'catalog_settings_' + storeId)
            .maybeSingle();
            
        if (settingsData) {
            if (settingsData.value) {
              setWhatsappNumber(settingsData.value.whatsapp_number || '');
              setPixSettings({
                key: settingsData.value.pix_key || '',
                bank: settingsData.value.pix_bank || '',
                rule: settingsData.value.pix_rule || 'valor_real'
              });
            }
            setCatalogSettings({ isOpen: settingsData.catalog_open ?? true });
        }

        
      } catch (err) {
        console.error('Erro ao buscar produtos/configurações:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchProducts();
  }, [storeId]);

  // Novo useEffect para Realtime (Depuração e Sincronização em Tempo Real)
  useEffect(() => {
    if (!storeId) return;

    console.log('Iniciando subscrição Realtime para sincronização...');

    const channel = supabase
      .channel('catalog_realtime')
      .on('postgres_changes', { 
        event: '*', 
        schema: 'public', 
        table: 'app_settings',
        filter: `key=eq.catalog_settings_${storeId}`
      }, (payload) => {
        console.log('EVENTO REALTIME RECEBIDO:', payload);
        if (payload.new) {
            const newRecord = payload.new as any;
            if (newRecord.catalog_open !== undefined) {
                setCatalogSettings({ isOpen: newRecord.catalog_open ?? true });
            }
            if (newRecord.value) {
                const val = newRecord.value;
                setWhatsappNumber(val.whatsapp_number || '');
                setPixSettings({
                    key: val.pix_key || '',
                    bank: val.pix_bank || '',
                    rule: val.pix_rule || 'valor_real'
                });
            }
        }
      })
      .subscribe((status, err) => {
        if (status === 'SUBSCRIBED') console.log('Conectado ao Realtime em app_settings!');
        if (status === 'CHANNEL_ERROR') console.error('Erro de conexão ao Realtime:', err);
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [storeId]);

  const addToCart = (product: Product) => {
    setCart(prev => {
      const existing = prev.find(i => i.id === product.id);
      if (existing) {
        return prev.map(i => i.id === product.id ? { ...i, quantity: i.quantity + 1 } : i);
      }
      return [...prev, { ...product, quantity: 1 }];
    });
  };

  const updateQuantity = (productId: string, delta: number) => {
    setCart(prev => prev.map(i => i.id === productId ? { ...i, quantity: Math.max(1, i.quantity + delta) } : i));
  };

  const removeFromCart = (productId: string) => {
    setCart(prev => prev.filter(i => i.id !== productId));
  };

  const total = cart.reduce((sum, p) => sum + (p.price * p.quantity), 0);
  
  const calculateTotal = () => {
      if (paymentMethod !== 'pix') return total;
      switch (pixSettings.rule) {
          case 'pix_identified': return total + randomCents;
          case 'pix_promotional': return Math.max(0, total - randomCents);
          default: return total;
      }
  }
  const finalTotalWithCents = paymentMethod === 'pix' ? Number(calculateTotal().toFixed(2)) : total;
  const itemCount = cart.reduce((sum, p) => sum + p.quantity, 0);

  const saveOrder = async () => {
    if (!storeId || cart.length === 0) return null;

    if (!customerName.trim() || !customerPhone.trim() || !customerEmail.trim()) {
      setAvisoTelefone('Por favor, preencha todos os campos obrigatórios (*).');
      return null;
    }

    setIsSubmitting(true);
    setDuplicateErrors({ cpf: false, phone: false, email: false });
    setErrorMessages({ cpf: '', phone: '', email: '' });
    setAvisoTelefone('');

    const fullName = `${customerName} ${customerLastName}`.trim();

    try {
      // Sem pré-validação no navegador (isso baixava todos os clientes da
      // loja). Duplicidade/conflito é decidido no servidor, no endpoint do
      // pedido, que devolve a mensagem de erro adequada.
      const response = await fetch('/api/catalog/order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          storeId,
          cart,
          name: fullName,
          customerName,
          customerLastName,
          customerCpf,
          customerPhone,
          customerEmail,
          paymentMethod,
          pixSettings,
          randomCents
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Falha ao processar pedido no servidor');
      }

      const responseData = await response.json();
      const newOrderId = responseData.orderId;
      const orderExpiresAt = responseData.expiresAt;

      setOrderId(newOrderId);
      setExpiresAt(orderExpiresAt || null);

      // Itens/total confirmados pelo servidor; o carrinho local é só
      // fallback se a API antiga não devolver o resumo.
      const summary: ConfirmedOrder = {
        orderId: newOrderId,
        expiresAt: orderExpiresAt || null,
        items: Array.isArray(responseData.order?.items) && responseData.order.items.length > 0
          ? responseData.order.items
          : cart.map(i => ({ name: i.name, quantity: i.quantity, price: i.price })),
        total: typeof responseData.order?.total === 'number' ? responseData.order.total : finalTotalWithCents,
        storeName: responseData.store?.name || '',
        whatsappNumber: responseData.store?.whatsappNumber || whatsappNumber
      };
      setConfirmedOrder(summary);
      return summary;
    } catch (err: any) {
      console.error('Erro ao salvar pedido via API:', err);
      const msg = err.message || '';
      setAvisoTelefone(msg || 'Erro ao processar pedido no servidor.');
      if (msg.includes('Telefone') || msg.includes('WhatsApp') || msg.includes('E-mail') || msg.includes('CPF')) {
        const newDup = { cpf: false, phone: false, email: false };
        const newMsgs = { cpf: '', phone: '', email: '' };
        if (msg.includes('Telefone') || msg.includes('WhatsApp')) {
          newDup.phone = true;
          newMsgs.phone = msg;
        }
        if (msg.includes('E-mail')) {
          newDup.email = true;
          newMsgs.email = msg;
        }
        if (msg.includes('CPF')) {
          newDup.cpf = true;
          newMsgs.cpf = msg;
        }
        setDuplicateErrors(newDup);
        setErrorMessages(newMsgs);
      }
      return null;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelarPedidoAtual = async (action: 'back' | 'full') => {
    if (!orderId) {
      if (action === 'full') {
        setCart([]);
        setIsCartOpen(false);
      }
      setCheckoutStep('cart');
      return;
    }

    try {
      console.log(`Cancelando pedido #${orderId} em tempo real...`);
      const response = await fetch('/api/catalog/cancel-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          orderId,
          storeId
        })
      });

      if (!response.ok) {
        console.error('Falha ao cancelar pedido no servidor.');
      }
    } catch (err) {
      console.error('Erro ao chamar cancelamento de pedido:', err);
    } finally {
      // Limpa as variáveis do pedido localmente
      setOrderId(null);
      setExpiresAt(null);
      setConfirmedOrder(null);
      setWhatsappOpened(false);
      
      if (action === 'full') {
        setCart([]);
        setIsCartOpen(false);
      }
      setCheckoutStep('cart');
    }
  };

  // Monta o link wa.me do pedido a partir do resumo confirmado pelo servidor.
  // Retorna null quando a loja não configurou um WhatsApp válido — nesse caso
  // a confirmação segue normal, sem botão quebrado.
  const orderWhatsAppUrl = (summary: ConfirmedOrder): string | null => {
    const message = buildOrderWhatsAppMessage({
      orderId: summary.orderId,
      storeName: summary.storeName || null,
      customerName: `${customerName} ${customerLastName}`.trim(),
      customerPhone,
      customerEmail,
      deliveryType,
      address,
      number,
      neighborhood,
      reference,
      paymentMethod,
      changeFor,
      items: summary.items,
      total: summary.total,
      pixExpiresAt: paymentMethod === 'pix' ? summary.expiresAt : null
    });
    return buildWhatsAppUrl(summary.whatsappNumber, message);
  };

  const finishOrder = () => {
    setCart([]);
    setIsCartOpen(false);
    resetCustomerForm();
    setOrderId(null);
    setExpiresAt(null);
    setConfirmedOrder(null);
    setWhatsappOpened(false);
    setCheckoutStep('cart');
  };

  const sendWhatsAppOrder = async () => {
    const summary = await saveOrder();
    if (!summary) return;

    if (paymentMethod === 'pix') {
      // Pix: primeiro paga/copia a chave; o envio do pedido completo +
      // comprovante acontece no botão da tela de instruções.
      pixFoiCopiadoRef.current = false;
      setPixCopiado(false);
      setAvisoPix('');
      setCheckoutStep('pix_instructions');
      return;
    }

    // Tenta abrir o WhatsApp direto, mas a tela de confirmação fica como
    // caminho garantido: se o navegador bloquear o popup (comum depois de
    // uma chamada assíncrona, principalmente no Safari), o botão grande
    // "Enviar pedido no WhatsApp" resolve com um toque.
    const url = orderWhatsAppUrl(summary);
    let opened = false;
    if (url) {
      opened = window.open(url, '_blank') !== null;
    }
    setWhatsappOpened(opened);
    setCheckoutStep('confirmation');
  };

  const sendPixProof = () => {
    if (!pixFoiCopiadoRef.current && !pixCopiado) {
      setAvisoPix('Atenção: Você precisa clicar em "Copiar Chave Pix" antes de enviar o comprovante.');
      return;
    }
    if (!confirmedOrder) return;
    // Manda o pedido COMPLETO (itens, total, cliente) junto do aviso de
    // comprovante — antes ia só "aguardando comprovante", sem os itens.
    const url = orderWhatsAppUrl(confirmedOrder);
    if (url) {
      window.open(url, '_blank');
    }
    finishOrder();
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-slate-900 text-white p-4 sticky top-0 z-40">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-500 p-1.5 rounded-lg">
              <Store size={20} className="text-white" />
            </div>
            <h1 className="text-xl font-bold font-vendeei tracking-tight">Vendeei</h1>
          </div>
          <span className={`text-[10px] uppercase px-2 py-1 rounded-full font-bold ${catalogSettings.isOpen ? 'bg-green-600' : 'bg-red-600'}`}>
            {catalogSettings.isOpen ? '🟢 Aberto' : '🔴 Fechado'}
          </span>
        </div>
        <div className="max-w-4xl mx-auto mt-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input 
              placeholder="Buscar produtos..."
              className="w-full bg-slate-800 text-white placeholder:text-slate-500 pl-10 pr-4 py-2 rounded-xl text-sm outline-none focus:ring-2 focus:ring-green-500"
            />
          </div>
        </div>
      </header>

      <main className="p-4 max-w-4xl mx-auto pb-24">
        {loading ? (
            <p className="text-center text-slate-500">Carregando...</p>
        ) : !catalogSettings.isOpen ? (
             <div className="bg-white p-8 rounded-2xl shadow-sm border border-slate-100 max-w-sm mx-auto text-center mt-10">
               <h2 className="text-xl font-bold mb-4">Catálogo Fechado</h2>
               <p className="text-slate-600">No momento este catálogo está fechado. Por favor, volte mais tarde ou entre em contato pelo WhatsApp.</p>
             </div>
        ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {products.map(p => (
                <div key={p.id} className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col gap-2">
                    <div className="h-40 bg-slate-200 rounded-xl mb-2 flex items-center justify-center text-slate-400 overflow-hidden">
                        <img 
                            src={p.imageUrl || (p as any).image_url || (p as any).image || 'https://placehold.co/200x200?text=Sem+Imagem'}
                            alt={p.name} 
                            className="w-full h-full object-cover" 
                        />
                    </div>
                    <h3 className="font-bold text-slate-900 uppercase text-sm">{p.name}</h3>
                    <div className="flex items-center justify-between mt-auto">
                        <span className="text-green-600 font-black text-lg">R$ {p.price.toFixed(2)}</span>
                        <button 
                         onClick={() => addToCart(p)}
                         className="bg-slate-900 text-white p-2 rounded-full hover:bg-slate-800 transition">
                            <Plus size={18} />
                        </button>
                    </div>
                </div>
              ))}
            </div>
        )}
      </main>

      {/* Cart Drawer/Modal */}
      {isCartOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex justify-end">
            <div className="bg-white w-full max-w-sm h-full overflow-y-auto p-6 animate-slide-in-right">
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-lg font-bold">
                        {checkoutStep === 'cart' ? 'Seu Pedido' : checkoutStep === 'confirmation' ? 'Pedido Registrado' : 'Pagamento Pix'}
                    </h2>
                    <button onClick={() => {
                        if (checkoutStep === 'pix_instructions') {
                            handleCancelarPedidoAtual('full');
                        } else if (checkoutStep === 'confirmation') {
                            finishOrder();
                        } else {
                            setIsCartOpen(false);
                            setCheckoutStep('cart');
                        }
                    }}><X size={24}/></button>
                </div>
                
                {checkoutStep === 'cart' ? (
                  <>
                    <div className="space-y-4 mb-6">
                        {cart.map(item => (
                            <div key={item.id} className="flex gap-4 items-center">
                                <div className="w-16 h-16 bg-slate-100 rounded-lg" />
                                <div className="flex-1">
                                    <h4 className="font-bold text-sm">{item.name}</h4>
                                    <span className="text-green-600 font-bold">R$ {item.price.toFixed(2)}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button onClick={() => updateQuantity(item.id, -1)} className="p-1 border rounded"><Minus size={14}/></button>
                                    <span>{item.quantity}</span>
                                    <button onClick={() => updateQuantity(item.id, 1)} className="p-1 border rounded"><Plus size={14}/></button>
                                    <button onClick={() => removeFromCart(item.id)} className="text-red-500 ml-2"><Trash2 size={14}/></button>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="space-y-4 border-t pt-4">
                        {/* DADOS DO CLIENTE */}
                        <div className="space-y-3">
                            {/* Passo 1: Sempre pede apenas o WhatsApp primeiro */}
                            <div>
                                <label className="text-xs text-gray-500 font-semibold mb-1 block">
                                    WhatsApp / Telefone *
                                </label>
                                <div className="flex gap-2">
                                    <input
                                        type="tel"
                                        placeholder="(00) 90000-0000"
                                        maxLength={15}
                                        value={customerPhone}
                                        onChange={(e) => handlePhoneChange(e.target.value)}
                                        onBlur={() => {
                                            const cleanDigits = customerPhone.replace(/\D/g, '');
                                            if (cleanDigits.length === 11 && stepCheckout === 'phone_check' && !isCheckingPhone) {
                                                checkCustomerByPhone(customerPhone);
                                            }
                                        }}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' && stepCheckout === 'phone_check') {
                                                e.preventDefault();
                                                handleVerificarTelefone();
                                            }
                                        }}
                                        disabled={isCheckingPhone || stepCheckout === 'ready_to_buy'}
                                        required
                                        className={`w-full p-3 bg-gray-50 border rounded-xl text-sm outline-none focus:bg-white focus:ring-2 transition-all ${
                                            duplicateErrors.phone
                                                ? 'border-red-500 ring-2 ring-red-500/20 bg-red-50/50'
                                                : 'border-gray-200 focus:ring-green-500'
                                        }`}
                                    />
                                    {stepCheckout === 'phone_check' && (
                                        <button
                                            type="button"
                                            onClick={handleVerificarTelefone}
                                            disabled={isCheckingPhone || !customerPhone.trim()}
                                            className="bg-green-600 text-white px-4 py-2 rounded-xl font-bold text-sm hover:bg-green-700 active:scale-95 disabled:opacity-50 transition-all flex items-center justify-center min-w-[60px]"
                                        >
                                            {isCheckingPhone ? '...' : 'OK'}
                                        </button>
                                    )}
                                </div>
                                <span className="text-xs text-gray-500 mt-1 block">Informe o DDD e o número com 9 dígitos.</span>
                                {avisoTelefone && (
                                    <div className="flex items-center gap-1.5 text-amber-700 text-xs mt-1.5 bg-amber-50 p-2 rounded-lg border border-amber-200 font-medium animate-fade-in">
                                        <span>⚠️</span>
                                        <span>{avisoTelefone}</span>
                                    </div>
                                )}
                                {duplicateErrors.phone && (
                                    <p className="text-xs text-red-600 font-semibold mt-1 px-1 flex items-center gap-1">
                                        ⚠️ {errorMessages.phone}
                                    </p>
                                )}
                            </div>

                            {/* Se já for cliente cadastrado, mostra mensagem amigável */}
                            {stepCheckout === 'ready_to_buy' && isExistingCustomer && (
                                <div className="bg-green-50 border border-green-200 p-3 rounded-xl text-sm text-green-800 space-y-1 animate-fade-in">
                                    <p className="font-semibold">
                                        👋 Olá{recognizedFirstName ? <>, <b>{recognizedFirstName}</b></> : ''}! Reconhecemos seu número. Confirme seus dados para finalizar:
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setStepCheckout('phone_check');
                                            setIsExistingCustomer(false);
                                            setRecognizedFirstName('');
                                        }}
                                        className="text-xs text-blue-600 hover:underline block font-medium"
                                    >
                                        Não é você? Alterar número
                                    </button>
                                </div>
                            )}

                            {/* Cliente novo preenche; cliente reconhecido confirma os dados */}
                            {(stepCheckout === 'complete_form' || stepCheckout === 'ready_to_buy') && (
                                <div className="space-y-3 bg-slate-50 p-3 rounded-xl border border-dashed border-slate-300 animate-fade-in">
                                    <p className="text-xs text-green-700 font-semibold flex items-center gap-1">
                                        {stepCheckout === 'ready_to_buy'
                                          ? '🔒 Por segurança, confirme nome, CPF e e-mail:'
                                          : '✨ Número novo! Por favor, preencha seus dados:'}
                                    </p>
                                    <div className="grid grid-cols-2 gap-2">
                                        <input
                                            type="text"
                                            placeholder="Nome *"
                                            value={customerName}
                                            onChange={(e) => { setCustomerName(e.target.value); if (avisoTelefone) setAvisoTelefone(''); }}
                                            required
                                            className="w-full p-2.5 bg-white border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-green-500"
                                        />
                                        <input
                                            type="text"
                                            placeholder="Sobrenome"
                                            value={customerLastName}
                                            onChange={(e) => { setCustomerLastName(e.target.value); if (avisoTelefone) setAvisoTelefone(''); }}
                                            className="w-full p-2.5 bg-white border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-green-500"
                                        />
                                    </div>

                                    <div>
                                        <input
                                            type="text"
                                            placeholder="CPF (apenas números ex: 12345678901)"
                                            value={customerCpf}
                                            onChange={(e) => handleCpfChange(e.target.value)}
                                            maxLength={11}
                                            className={`w-full p-2.5 bg-white border rounded-lg text-sm outline-none focus:ring-2 transition-all ${
                                                duplicateErrors.cpf
                                                    ? 'border-red-500 ring-2 ring-red-500/20'
                                                    : 'border-gray-200 focus:ring-green-500'
                                            }`}
                                        />
                                        {duplicateErrors.cpf && (
                                            <p className="text-xs text-red-600 font-semibold mt-1 px-1 flex items-center gap-1">
                                                ⚠️ {errorMessages.cpf}
                                            </p>
                                        )}
                                    </div>

                                    <div>
                                        <input
                                            type="email"
                                            placeholder="E-mail *"
                                            value={customerEmail}
                                            onChange={(e) => {
                                                setCustomerEmail(e.target.value);
                                                if (duplicateErrors.email) {
                                                    setDuplicateErrors(prev => ({ ...prev, email: false }));
                                                    setErrorMessages(prev => ({ ...prev, email: '' }));
                                                }
                                            }}
                                            required
                                            className={`w-full p-2.5 bg-white border rounded-lg text-sm outline-none focus:ring-2 transition-all ${
                                                duplicateErrors.email
                                                    ? 'border-red-500 ring-2 ring-red-500/20'
                                                    : 'border-gray-200 focus:ring-green-500'
                                            }`}
                                        />
                                        {duplicateErrors.email && (
                                            <p className="text-xs text-red-600 font-semibold mt-1 px-1 flex items-center gap-1">
                                                ⚠️ {errorMessages.email}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                        
                        <div className="flex gap-2">
                            <button onClick={() => setDeliveryType('pickup')} className={`flex-1 p-2 rounded-lg ${deliveryType === 'pickup' ? 'bg-green-600 text-white' : 'bg-slate-100'}`}>Retirada</button>
                            <button onClick={() => setDeliveryType('delivery')} className={`flex-1 p-2 rounded-lg ${deliveryType === 'delivery' ? 'bg-green-600 text-white' : 'bg-slate-100'}`}>Entrega</button>
                        </div>

                        {deliveryType === 'delivery' && (
                            <div className="space-y-2">
                                <input value={address} onChange={e => setAddress(e.target.value)} placeholder="Rua / Avenida" className="w-full border p-2 rounded-lg" />
                                <div className="flex gap-2">
                                    <input value={number} onChange={e => setNumber(e.target.value)} placeholder="Nº" className="w-full border p-2 rounded-lg" />
                                    <input value={neighborhood} onChange={e => setNeighborhood(e.target.value)} placeholder="Bairro" className="w-full border p-2 rounded-lg" />
                                </div>
                                <input value={reference} onChange={e => setReference(e.target.value)} placeholder="Ponto de referência" className="w-full border p-2 rounded-lg" />
                            </div>
                        )}

                        <select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value as any)} className="w-full border p-2 rounded-lg">
                            <option value="pix">Pagamento: Pix</option>
                            <option value="cash">Pagamento: Dinheiro</option>
                            <option value="card">Pagamento: Cartão</option>
                        </select>

                        {paymentMethod === 'cash' && (
                            <input value={changeFor} onChange={e => setChangeFor(e.target.value)} placeholder="Precisa de troco para quanto?" className="w-full border p-2 rounded-lg" />
                        )}

                        {paymentMethod === 'pix' && pixSettings.key && (
                            <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-100 space-y-3 animate-fade-in">
                                <div className="flex items-center gap-2 text-emerald-700 font-bold text-sm">
                                    <QrCode size={18} /> Pagamento via Pix
                                </div>
                                <div className="bg-amber-50 p-2 rounded-lg border border-amber-100">
                                    <p className="text-[11px] text-amber-700 font-bold leading-tight">
                                        💡 Ao finalizar, seu total será de <span className="text-sm">R$ {finalTotalWithCents.toFixed(2)}</span>.
                                    </p>
                                </div>
                            </div>
                        )}

                        {/* Botão de Enviar Pedido (só aparece se já validou o telefone ou completou o cadastro) */}
                        {(stepCheckout === 'ready_to_buy' || stepCheckout === 'complete_form') && (
                            <button 
                                onClick={sendWhatsAppOrder}
                                disabled={isSubmitting || cart.length === 0 || !customerName.trim() || !customerPhone.trim() || !customerEmail.trim()}
                                className={`w-full py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all ${isSubmitting || !customerName.trim() || !customerPhone.trim() || !customerEmail.trim() ? 'bg-slate-300 cursor-not-allowed' : 'bg-green-600 text-white hover:bg-green-700 active:scale-95'}`}
                            >
                                {isSubmitting ? 'Processando...' : 'Enviar Pedido'} <ChevronRight size={18}/>
                            </button>
                        )}
                    </div>
                  </>
                ) : checkoutStep === 'confirmation' && confirmedOrder ? (
                  <div className="space-y-6 animate-fade-in py-4">
                    <div className="text-center space-y-2">
                      <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                        <CheckCircle2 size={32} />
                      </div>
                      <h3 className="font-bold text-lg">Pedido registrado!</h3>
                      <p className="text-sm text-slate-500">
                        Pedido <span className="font-bold text-slate-700">#{confirmedOrder.orderId}</span>
                        {confirmedOrder.storeName ? <> na <span className="font-bold text-slate-700">{confirmedOrder.storeName}</span></> : null}
                        {' '}· Total <span className="font-bold text-emerald-600">{formatBRL(confirmedOrder.total)}</span>
                      </p>
                    </div>

                    <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 space-y-1.5 text-left">
                      {confirmedOrder.items.map((item, idx) => (
                        <div key={idx} className="flex justify-between text-sm">
                          <span className="text-slate-700">{item.quantity}x {item.name}</span>
                          <span className="font-semibold text-slate-800">{formatBRL(item.price * item.quantity)}</span>
                        </div>
                      ))}
                    </div>

                    {orderWhatsAppUrl(confirmedOrder) ? (
                      <div className="space-y-3">
                        <p className="text-sm text-slate-600 text-center">
                          {whatsappOpened
                            ? 'Abrimos o WhatsApp da loja com seu pedido pronto — é só enviar por lá. Se não abriu, toque no botão abaixo.'
                            : 'Falta um toque: envie o pedido para o WhatsApp da loja para ela receber na hora.'}
                        </p>
                        <a
                          href={orderWhatsAppUrl(confirmedOrder) as string}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full py-4 bg-green-600 hover:bg-green-700 text-white rounded-2xl font-bold flex items-center justify-center gap-2 transition-all shadow-lg shadow-green-200 active:scale-95"
                        >
                          <MessageCircle size={20} />
                          {whatsappOpened ? 'Abrir WhatsApp novamente' : 'Enviar pedido no WhatsApp'}
                        </a>
                        <button
                          onClick={finishOrder}
                          className="w-full py-2 text-slate-400 hover:text-slate-600 font-medium text-xs text-center transition-colors"
                        >
                          Concluir
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <p className="text-sm text-slate-600 text-center">
                          Seu pedido já está registrado no sistema da loja. Ela entrará em contato pelo telefone informado.
                        </p>
                        <button
                          onClick={finishOrder}
                          className="w-full py-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-bold flex items-center justify-center gap-2 transition-all active:scale-95"
                        >
                          Concluir
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-6 animate-fade-in py-4">
                    <div className="text-center space-y-2">
                      <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                        <QrCode size={32} />
                      </div>
                      <h3 className="font-bold text-lg">Quase lá!</h3>
                      <p className="text-sm text-slate-500">Realize o pagamento Pix para confirmar seu pedido.</p>
                    </div>

                    <div className="bg-slate-50 p-5 rounded-2xl border-2 border-slate-100 space-y-4">
                      <div className="space-y-1">
                        <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Valor Exato</p>
                        <p className="text-2xl font-black text-emerald-600">{formatBRL(confirmedOrder?.total ?? finalTotalWithCents)}</p>
                        <div className="bg-amber-50 p-3 rounded-xl border border-amber-100">
                          <p className="text-xs text-amber-800 font-medium leading-relaxed">
                            <span className="font-bold">Atenção:</span> Para sua segurança e nossa agilidade, realize o pagamento com este <span className="font-bold underline">valor exato</span>.
                          </p>
                        </div>
                      </div>

                      <div className="space-y-3 pt-2 border-t border-slate-200 text-left">
                        {pixSettings.bank && (
                          <div className="flex flex-col">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Destinatário
                            </span>
                            <span className="text-sm font-semibold text-slate-800">
                              {pixSettings.bank}
                            </span>
                          </div>
                        )}

                        <div className="space-y-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                            Chave Pix
                          </span>
                          <div className="text-sm font-mono font-bold text-slate-800 break-all select-none bg-white p-2.5 rounded-xl border border-slate-200 text-center">
                            {pixSettings.key}
                          </div>
                          
                          <button
                            onClick={copiarChavePix}
                            className="w-full mt-1.5 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs transition-all flex items-center justify-center gap-2 border border-slate-200 active:scale-95 shadow-sm cursor-pointer"
                          >
                            {copied ? (
                              <>
                                <Check size={14} className="text-emerald-600" />
                                <span className="text-emerald-600">Chave Copiada!</span>
                              </>
                            ) : (
                              <>
                                <Copy size={14} />
                                <span>Copiar Chave Pix</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {avisoPix && (
                        <div className="flex items-center gap-2 text-amber-800 text-xs bg-amber-50 p-3 rounded-xl border border-amber-300 shadow-sm text-left">
                          <span className="text-base">⚠️</span>
                          <span className="font-semibold">{avisoPix}</span>
                        </div>
                      )}

                      {confirmedOrder && !orderWhatsAppUrl(confirmedOrder) ? (
                        <>
                          <p className="text-sm text-slate-600 text-center">
                            Seu pedido já está registrado no sistema da loja. Após pagar, guarde o comprovante — a loja entrará em contato pelo telefone informado.
                          </p>
                          <button
                            onClick={finishOrder}
                            className="w-full py-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-bold flex items-center justify-center gap-2 transition-all active:scale-95"
                          >
                            Concluir
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={sendPixProof}
                          disabled={!pixFoiCopiadoRef.current && !pixCopiado}
                          className={`w-full py-4 rounded-2xl font-bold flex items-center justify-center gap-2 transition-all duration-200 ${
                            (pixFoiCopiadoRef.current || pixCopiado)
                              ? 'bg-green-600 text-white hover:bg-green-700 shadow-lg shadow-green-200 cursor-pointer transform active:scale-98'
                              : 'bg-gray-200 text-gray-400 cursor-not-allowed opacity-60 border border-gray-300'
                          }`}
                        >
                          <MessageCircle size={20} />
                          <span>Enviar pedido e comprovante no WhatsApp</span> <ChevronRight size={18}/>
                        </button>
                      )}

                      <button 
                        onClick={() => handleCancelarPedidoAtual('full')}
                        className="w-full py-3 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl font-bold text-xs transition-all flex items-center justify-center gap-2 border border-red-100 active:scale-95"
                      >
                        <Trash2 size={14} /> Cancelar Pedido e Limpar Carrinho
                      </button>

                      <button 
                        onClick={() => handleCancelarPedidoAtual('back')}
                        className="w-full py-2 text-slate-400 hover:text-slate-600 font-medium text-xs text-center transition-colors"
                      >
                        Voltar para o carrinho
                      </button>
                    </div>
                  </div>
                )}
            </div>
        </div>
      )}

      {/* Cart Float */}
      {itemCount > 0 && (
        <button 
            onClick={() => setIsCartOpen(true)}
            className="fixed bottom-4 left-4 right-4 bg-green-600 text-white p-4 rounded-2xl shadow-lg flex items-center justify-between font-bold z-30"
        >
           <div className="flex items-center gap-2">
            <ShoppingBag size={20} />
            <span>{itemCount} itens</span>
           </div>
           <span>Total: R$ {total.toFixed(2)}</span>
        </button>
      )}
    </div>
  );
};
