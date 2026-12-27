// Telemetria própria do Vendeei (monitoramento de erros + funil).
// Lógica pura e testável, compartilhada entre navegador e API.
// Regra de ouro: NENHUM dado sensível entra aqui — sem senha, token,
// e-mail, CPF, telefone ou dado de cliente. Só nome do evento/erro,
// rota, mensagem sanitizada e ids internos.

export const FUNNEL_EVENTS = [
  'landing_view',
  'signup_started',
  'signup_completed',
  'trial_started',
  'pix_generated',
  'subscription_paid',
  'catalog_order_placed',
] as const;

export type FunnelEventName = (typeof FUNNEL_EVENTS)[number];

export const FUNNEL_LABELS: Record<FunnelEventName, string> = {
  landing_view: 'Visitaram a landing',
  signup_started: 'Começaram o cadastro',
  signup_completed: 'Concluíram o cadastro',
  trial_started: 'Iniciaram o teste grátis',
  pix_generated: 'Geraram o Pix da assinatura',
  subscription_paid: 'Pagaram a assinatura',
  catalog_order_placed: 'Pedidos pelo catálogo',
};

export interface TelemetryPayload {
  kind: 'event' | 'error';
  name: string;
  sessionId?: string;
  route?: string;
  message?: string;
  stack?: string;
  userAgent?: string;
  props?: Record<string, string | number | boolean>;
}

export interface TelemetryRow {
  kind: 'event' | 'error';
  name: string;
  user_id: string | null;
  session_id: string | null;
  route: string | null;
  message: string | null;
  stack: string | null;
  user_agent: string | null;
  props: Record<string, string | number | boolean>;
  created_at?: string;
}

const MAX_NAME = 64;
const MAX_ROUTE = 200;
const MAX_MESSAGE = 500;
const MAX_STACK = 2000;
const MAX_UA = 200;
const MAX_SESSION = 64;
const MAX_PROPS_KEYS = 10;
const MAX_PROP_VALUE = 100;

/** Corta texto no limite, marcando o corte. */
export function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  return value.slice(0, Math.max(0, max - 1)) + '…';
}

/**
 * Remove o que pode ser dado pessoal ou segredo de um texto livre
 * (mensagem/stack de erro): e-mails, CPF/telefone formatados, tokens
 * Bearer/JWT, chaves longas em hex/base64 e query strings de URL.
 */
export function sanitizeText(input: unknown, max: number): string {
  let text = typeof input === 'string' ? input : String(input ?? '');
  text = text
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, '[cpf]')
    .replace(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, '[cnpj]')
    .replace(/\(\d{2}\)\s?9?\d{4}-\d{4}/g, '[telefone]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [token]')
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}\b/g, '[jwt]')
    .replace(/\b(?:sk|pk|asaas|sbp)_[A-Za-z0-9_-]{8,}\b/gi, '[chave]')
    .replace(/\b[0-9a-f]{32,}\b/gi, '[hash]')
    .replace(/([?&][^=\s&]+)=[^&\s]+/g, '$1=[oculto]')
    .replace(/\s+/g, ' ')
    .trim();
  return truncate(text, max);
}

/** Rota sem query/hash (query pode carregar dado pessoal). */
export function sanitizeRoute(input: unknown): string {
  const raw = typeof input === 'string' ? input : '';
  const path = raw.split(/[?#]/)[0] || '/';
  return truncate(path.startsWith('/') ? path : `/${path}`, MAX_ROUTE);
}

function sanitizeProps(input: unknown): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (Object.keys(out).length >= MAX_PROPS_KEYS) break;
    if (!/^[a-z0-9_]{1,32}$/i.test(key)) continue;
    if (typeof value === 'boolean') out[key] = value;
    else if (typeof value === 'number' && Number.isFinite(value)) out[key] = value;
    else if (typeof value === 'string') out[key] = sanitizeText(value, MAX_PROP_VALUE);
  }
  return out;
}

const EVENT_NAME_RE = /^[a-z][a-z0-9_]{1,63}$/;

/**
 * Valida e normaliza o payload vindo do navegador. Retorna null para
 * qualquer coisa fora do formato — a API responde 400 e nada é gravado.
 * Eventos só aceitam nomes conhecidos do funil; erros aceitam nome livre
 * curto (ex.: "window_error", "react_error", "unhandled_rejection").
 */
export function validateTelemetryPayload(input: unknown): TelemetryPayload | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  const kind = raw.kind;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (kind !== 'event' && kind !== 'error') return null;
  if (!EVENT_NAME_RE.test(name) || name.length > MAX_NAME) return null;
  if (kind === 'event' && !(FUNNEL_EVENTS as readonly string[]).includes(name)) return null;

  const payload: TelemetryPayload = { kind, name };
  if (typeof raw.sessionId === 'string' && raw.sessionId) {
    payload.sessionId = truncate(raw.sessionId.replace(/[^A-Za-z0-9-]/g, ''), MAX_SESSION);
  }
  if (typeof raw.route === 'string' && raw.route) payload.route = sanitizeRoute(raw.route);
  if (kind === 'error') {
    payload.message = sanitizeText(raw.message ?? name, MAX_MESSAGE);
    if (typeof raw.stack === 'string' && raw.stack) payload.stack = sanitizeText(raw.stack, MAX_STACK);
  }
  if (typeof raw.userAgent === 'string' && raw.userAgent) {
    payload.userAgent = sanitizeText(raw.userAgent, MAX_UA);
  }
  const props = sanitizeProps(raw.props);
  if (Object.keys(props).length > 0) payload.props = props;
  return payload;
}

/** Monta a linha da tabela a partir do payload validado. */
export function toTelemetryRow(payload: TelemetryPayload, userId: string | null): TelemetryRow {
  return {
    kind: payload.kind,
    name: payload.name,
    user_id: userId,
    session_id: payload.sessionId || null,
    route: payload.route || null,
    message: payload.message || null,
    stack: payload.stack || null,
    user_agent: payload.userAgent || null,
    props: payload.props || {},
  };
}

export interface FunnelStep {
  name: FunnelEventName;
  label: string;
  count: number;
  /** Conversão em relação à etapa anterior (null na primeira). */
  conversionFromPrevious: number | null;
  /** Conversão em relação ao topo do funil. */
  conversionFromTop: number | null;
}

/**
 * Calcula o funil a partir das contagens por evento.
 * catalog_order_placed é métrica à parte (pedido de cliente final, não
 * etapa do lojista no funil), então não tem conversão em relação à
 * etapa anterior.
 */
export function computeFunnel(counts: Partial<Record<FunnelEventName, number>>): FunnelStep[] {
  const top = counts[FUNNEL_EVENTS[0]] || 0;
  return FUNNEL_EVENTS.map((name, i) => {
    const count = counts[name] || 0;
    const previous =
      i === 0 || name === 'catalog_order_placed' ? null : counts[FUNNEL_EVENTS[i - 1]] || 0;
    return {
      name,
      label: FUNNEL_LABELS[name],
      count,
      conversionFromPrevious:
        previous === null ? null : previous > 0 ? (count / previous) * 100 : null,
      conversionFromTop: top > 0 ? (count / top) * 100 : null,
    };
  });
}

export interface ErrorGroup {
  message: string;
  name: string;
  count: number;
  lastSeen: string | null;
  route: string | null;
}

/** Agrupa erros recentes por mensagem, mais frequentes primeiro. */
export function groupErrors(
  rows: Pick<TelemetryRow, 'kind' | 'name' | 'message' | 'route' | 'created_at'>[],
  limit = 20,
): ErrorGroup[] {
  const groups = new Map<string, ErrorGroup>();
  for (const row of rows) {
    if (row.kind !== 'error') continue;
    const message = row.message || row.name;
    const existing = groups.get(message);
    if (existing) {
      existing.count += 1;
      if (row.created_at && (!existing.lastSeen || row.created_at > existing.lastSeen)) {
        existing.lastSeen = row.created_at;
        existing.route = row.route || existing.route;
      }
    } else {
      groups.set(message, {
        message,
        name: row.name,
        count: 1,
        lastSeen: row.created_at || null,
        route: row.route || null,
      });
    }
  }
  return [...groups.values()]
    .sort((a, b) => b.count - a.count || String(b.lastSeen).localeCompare(String(a.lastSeen)))
    .slice(0, limit);
}
