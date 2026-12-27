import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFunnel,
  groupErrors,
  sanitizeRoute,
  sanitizeText,
  toTelemetryRow,
  truncate,
  validateTelemetryPayload,
} from '../lib/telemetry';

describe('sanitizeText', () => {
  it('remove e-mail, CPF, CNPJ e telefone', () => {
    const out = sanitizeText(
      'erro para maria@exemplo.com cpf 123.456.789-00 cnpj 12.345.678/0001-90 tel (11) 98765-4321',
      500,
    );
    assert.ok(!out.includes('maria@exemplo.com'));
    assert.ok(!out.includes('123.456.789-00'));
    assert.ok(!out.includes('12.345.678/0001-90'));
    assert.ok(!out.includes('98765-4321'));
    assert.ok(out.includes('[email]'));
    assert.ok(out.includes('[cpf]'));
  });
  it('remove Bearer, JWT, chaves e query string', () => {
    const jwt = `eyJ${'a'.repeat(12)}.${'b'.repeat(12)}.${'c'.repeat(8)}`;
    const out = sanitizeText(`Bearer abc.def-123 ${jwt} sk_live_12345678 /api/x?token=segredo&ok=1`, 500);
    assert.ok(!out.includes('abc.def-123'));
    assert.ok(!out.includes(jwt));
    assert.ok(!out.includes('sk_live_12345678'));
    assert.ok(!out.includes('segredo'));
    assert.ok(out.includes('token=[oculto]'));
  });
  it('trunca no limite marcando o corte', () => {
    assert.equal(truncate('abc', 10), 'abc');
    const out = truncate('a'.repeat(100), 10);
    assert.equal(out.length, 10);
    assert.ok(out.endsWith('…'));
  });
});

describe('sanitizeRoute', () => {
  it('remove query/hash e garante barra inicial', () => {
    assert.equal(sanitizeRoute('/catalogo?loja=1#topo'), '/catalogo');
    assert.equal(sanitizeRoute('dashboard'), '/dashboard');
    assert.equal(sanitizeRoute(''), '/');
    assert.equal(sanitizeRoute(undefined), '/');
  });
});

describe('validateTelemetryPayload', () => {
  it('evento conhecido passa sanitizado', () => {
    const payload = validateTelemetryPayload({
      kind: 'event',
      name: 'landing_view',
      sessionId: 'abc-123!@#',
      route: '/?utm=x',
      props: { origem: 'indicacao', valor: 14.9, ok: true, ruim: { nested: true } },
    });
    assert.ok(payload);
    assert.equal(payload.name, 'landing_view');
    assert.equal(payload.route, '/');
    assert.equal(payload.sessionId, 'abc-123');
    assert.deepEqual(payload.props, { origem: 'indicacao', valor: 14.9, ok: true });
  });
  it('evento desconhecido e payloads inválidos são rejeitados', () => {
    assert.equal(validateTelemetryPayload({ kind: 'event', name: 'evento_inventado' }), null);
    assert.equal(validateTelemetryPayload({ kind: 'outro', name: 'landing_view' }), null);
    assert.equal(validateTelemetryPayload(null), null);
    assert.equal(validateTelemetryPayload('landing_view'), null);
    assert.equal(validateTelemetryPayload({ kind: 'error', name: 'Nome Com Espaço' }), null);
  });
  it('erro aceita nome livre curto e sanitiza mensagem/stack', () => {
    const payload = validateTelemetryPayload({
      kind: 'error',
      name: 'window_error',
      message: 'falhou para maria@exemplo.com',
      stack: 'at foo (app.js:1:1)',
      userAgent: 'Mozilla/5.0',
    });
    assert.ok(payload);
    assert.ok(!payload.message?.includes('maria@exemplo.com'));
    assert.ok(payload.stack?.includes('app.js'));
  });
  it('toTelemetryRow monta a linha com user_id do servidor', () => {
    const payload = validateTelemetryPayload({ kind: 'event', name: 'pix_generated' });
    assert.ok(payload);
    const row = toTelemetryRow(payload, 'user-1');
    assert.equal(row.user_id, 'user-1');
    assert.equal(row.kind, 'event');
    assert.deepEqual(row.props, {});
  });
});

describe('computeFunnel', () => {
  it('conversões etapa a etapa e do topo', () => {
    const funnel = computeFunnel({
      landing_view: 100,
      signup_started: 50,
      signup_completed: 25,
      trial_started: 25,
      pix_generated: 10,
      subscription_paid: 5,
      catalog_order_placed: 40,
    });
    const byName = Object.fromEntries(funnel.map((s) => [s.name, s]));
    assert.equal(byName.landing_view.conversionFromPrevious, null);
    assert.equal(byName.signup_started.conversionFromPrevious, 50);
    assert.equal(byName.subscription_paid.conversionFromTop, 5);
    // Pedido de catálogo é métrica à parte: sem conversão sequencial.
    assert.equal(byName.catalog_order_placed.conversionFromPrevious, null);
    assert.equal(byName.catalog_order_placed.count, 40);
  });
  it('contagens vazias não dividem por zero', () => {
    const funnel = computeFunnel({});
    assert.ok(funnel.every((s) => s.count === 0));
    assert.ok(funnel.every((s) => s.conversionFromTop === null));
  });
});

describe('groupErrors', () => {
  it('agrupa por mensagem, conta e ordena por frequência', () => {
    const groups = groupErrors([
      { kind: 'error', name: 'window_error', message: 'boom', route: '/', created_at: '2026-12-27T10:00:00Z' },
      { kind: 'error', name: 'window_error', message: 'boom', route: '/pos', created_at: '2026-12-27T11:00:00Z' },
      { kind: 'error', name: 'react_error', message: 'outro', route: '/', created_at: '2026-12-27T12:00:00Z' },
      { kind: 'event', name: 'landing_view', message: null, route: '/', created_at: '2026-12-27T12:00:00Z' },
    ]);
    assert.equal(groups.length, 2);
    assert.equal(groups[0].message, 'boom');
    assert.equal(groups[0].count, 2);
    assert.equal(groups[0].route, '/pos'); // rota da ocorrência mais recente
    assert.equal(groups[0].lastSeen, '2026-12-27T11:00:00Z');
  });
});
