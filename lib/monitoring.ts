// Cliente de telemetria do navegador: eventos do funil + erros.
// Fail-soft absoluto: telemetria nunca pode quebrar o sistema do lojista.
// Se a API/tabela não existir ainda (antes da migração), falha em silêncio.
import { getAuthHeaders } from './supabase';
import type { FunnelEventName, TelemetryPayload } from './telemetry';

const SESSION_KEY = 'vendeei_telemetry_session';
const MAX_ERRORS_PER_SESSION = 10;

let sessionId: string | null = null;
let errorsSent = 0;
const sentOnce = new Set<string>();
const recentErrors = new Map<string, number>();

function getSessionId(): string {
  if (sessionId) return sessionId;
  try {
    sessionId = sessionStorage.getItem(SESSION_KEY);
    if (!sessionId) {
      sessionId =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `s-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(SESSION_KEY, sessionId);
    }
  } catch {
    sessionId = `s-${Date.now()}`;
  }
  return sessionId;
}

async function send(payload: TelemetryPayload): Promise<void> {
  try {
    const headers = await getAuthHeaders().catch(
      () => ({ 'Content-Type': 'application/json' }) as Record<string, string>,
    );
    await fetch('/api/telemetry', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        ...payload,
        sessionId: getSessionId(),
        route: payload.route || window.location.pathname,
        userAgent: navigator.userAgent,
      }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Silêncio: monitoramento jamais atrapalha o uso.
  }
}

/** Registra um evento do funil. `once` evita duplicar na mesma sessão. */
export function trackEvent(
  name: FunnelEventName,
  options?: { once?: boolean; props?: TelemetryPayload['props'] },
): void {
  try {
    if (options?.once) {
      if (sentOnce.has(name)) return;
      sentOnce.add(name);
    }
    void send({ kind: 'event', name, props: options?.props });
  } catch {
    // idem
  }
}

/** Reporta um erro do cliente (dedupe por mensagem, teto por sessão). */
export function reportError(name: string, error: unknown): void {
  try {
    if (errorsSent >= MAX_ERRORS_PER_SESSION) return;
    const message =
      error instanceof Error ? error.message : typeof error === 'string' ? error : 'Erro desconhecido';
    const now = Date.now();
    const last = recentErrors.get(message) || 0;
    if (now - last < 60_000) return;
    recentErrors.set(message, now);
    errorsSent += 1;
    void send({
      kind: 'error',
      name,
      message,
      stack: error instanceof Error ? error.stack : undefined,
    });
  } catch {
    // idem
  }
}

let handlersInstalled = false;

/** Captura erros globais não tratados. Chamar uma vez, na raiz do app. */
export function installGlobalErrorHandlers(): void {
  if (handlersInstalled || typeof window === 'undefined') return;
  handlersInstalled = true;
  window.addEventListener('error', (event) => {
    reportError('window_error', event.error || event.message);
  });
  window.addEventListener('unhandledrejection', (event) => {
    reportError('unhandled_rejection', event.reason);
  });
}
