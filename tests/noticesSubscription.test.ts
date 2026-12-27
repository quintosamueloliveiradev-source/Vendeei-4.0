import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildNotices, daysRemaining } from '../lib/notices';
import { hasSubscriptionAccess, subscriptionBlockReason } from '../lib/subscription';

const NOW = new Date('2026-12-27T12:00:00Z');
const inDays = (days: number) =>
  new Date(NOW.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
const kinds = (notices: ReturnType<typeof buildNotices>) => notices.map((n) => n.kind);

describe('daysRemaining', () => {
  it('arredonda para cima e trata inválida', () => {
    assert.equal(daysRemaining(inDays(2.5), NOW), 3);
    assert.equal(daysRemaining(inDays(-1), NOW), -1);
    assert.equal(daysRemaining(null, NOW), null);
    assert.equal(daysRemaining('não é data', NOW), null);
  });
});

describe('buildNotices — trial', () => {
  it('faltando 4 dias não avisa; 3/2 avisa warning; 1 avisa urgent', () => {
    assert.deepEqual(kinds(buildNotices({ status: 'trial', expiry: inDays(4), products: [], now: NOW })), []);
    const three = buildNotices({ status: 'trial', expiry: inDays(3), products: [], now: NOW });
    assert.equal(three[0].kind, 'trial-ending');
    assert.equal(three[0].severity, 'warning');
    const one = buildNotices({ status: 'trial', expiry: inDays(1), products: [], now: NOW });
    assert.equal(one[0].severity, 'urgent');
    assert.ok(one[0].title.includes('amanhã'));
  });
  it('trial vencido e dismissKey muda ao piorar', () => {
    const expired = buildNotices({ status: 'trial', expiry: inDays(-1), products: [], now: NOW });
    assert.equal(expired[0].kind, 'trial-expired');
    const k3 = buildNotices({ status: 'trial', expiry: inDays(3), products: [], now: NOW })[0].dismissKey;
    const k1 = buildNotices({ status: 'trial', expiry: inDays(1), products: [], now: NOW })[0].dismissKey;
    assert.notEqual(k3, k1);
  });
});

describe('buildNotices — assinatura paga', () => {
  it('faltando 6 dias não avisa; 5 avisa; vencida avisa urgent', () => {
    assert.deepEqual(kinds(buildNotices({ status: 'active', expiry: inDays(6), products: [], now: NOW })), []);
    assert.equal(buildNotices({ status: 'active', expiry: inDays(5), products: [], now: NOW })[0].kind, 'subscription-ending');
    const expired = buildNotices({ status: 'active', expiry: inDays(-2), products: [], now: NOW });
    assert.equal(expired[0].kind, 'subscription-expired');
    assert.equal(expired[0].severity, 'urgent');
  });
  it('status expired/canceled/inactive avisa; admin não recebe cobrança', () => {
    for (const status of ['expired', 'canceled', 'inactive']) {
      assert.equal(buildNotices({ status, products: [], now: NOW })[0].kind, 'subscription-expired');
    }
    assert.deepEqual(
      kinds(buildNotices({ status: 'trial', expiry: inDays(1), role: 'admin', products: [], now: NOW })),
      [],
    );
  });
});

describe('buildNotices — estoque baixo', () => {
  const products = [
    { id: 'a', name: 'Arroz', stock: 5 },
    { id: 'b', name: 'Feijão', stock: 4 },
    { id: 'c', name: 'Café', stock: 0 },
    { id: 'd', name: 'Açúcar', stock: 50 },
  ];
  it('stock < 5 entra, 5 não; zerado torna urgent e vem primeiro', () => {
    const [notice] = buildNotices({ status: 'active', expiry: inDays(20), products, now: NOW });
    assert.equal(notice.kind, 'low-stock');
    assert.equal(notice.severity, 'urgent');
    assert.ok(notice.message.startsWith('Café, Feijão'));
    assert.ok(notice.title.includes('1 sem estoque'));
  });
  it('sem produto baixo não avisa; limiar customizado é respeitado', () => {
    assert.deepEqual(kinds(buildNotices({ products: [{ id: 'x', name: 'X', stock: 5 }], now: NOW })), []);
    const custom = buildNotices({ products, lowStockThreshold: 51, now: NOW });
    assert.ok(custom[0].message.includes('abaixo de 51'));
  });
  it('cobrança vem antes de estoque', () => {
    const notices = buildNotices({ status: 'trial', expiry: inDays(2), products, now: NOW });
    assert.deepEqual(kinds(notices), ['trial-ending', 'low-stock']);
  });
});

describe('subscriptionBlockReason / hasSubscriptionAccess', () => {
  it('admin sempre entra, mesmo vencido', () => {
    assert.equal(subscriptionBlockReason({ role: 'admin', status: 'expired', expiry: inDays(-10), now: NOW }), null);
    assert.equal(hasSubscriptionAccess({ role: 'admin', status: null, now: NOW }), true);
  });
  it('trial válido entra; no instante do vencimento bloqueia', () => {
    assert.equal(subscriptionBlockReason({ status: 'trial', expiry: inDays(1), now: NOW }), null);
    assert.equal(subscriptionBlockReason({ status: 'trial', expiry: NOW.toISOString(), now: NOW }), 'trial-expired');
    assert.equal(subscriptionBlockReason({ status: 'trial', expiry: null, now: NOW }), null);
  });
  it('assinatura paga válida entra; vencida bloqueia; sem data entra', () => {
    assert.equal(subscriptionBlockReason({ status: 'active', expiry: inDays(10), now: NOW }), null);
    assert.equal(subscriptionBlockReason({ status: 'active', expiry: inDays(-1), now: NOW }), 'subscription-expired');
    assert.equal(subscriptionBlockReason({ status: 'active', expiry: null, now: NOW }), null);
  });
  it('expired/canceled/inactive/desconhecido/ausente bloqueiam', () => {
    for (const status of ['expired', 'canceled', 'inactive', 'qualquer', null, undefined]) {
      assert.equal(subscriptionBlockReason({ status, now: NOW }), 'subscription-inactive');
      assert.equal(hasSubscriptionAccess({ status, now: NOW }), false);
    }
  });
});
