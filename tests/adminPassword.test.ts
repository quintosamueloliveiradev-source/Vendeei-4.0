import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { hashAdminPassword, verifyAdminPasswordHash } from '../lib/adminPassword';

describe('senha administrativa (scrypt)', () => {
  it('hash tem o formato scrypt$salt$hash e verifica a senha certa', async () => {
    const stored = await hashAdminPassword('minha-senha-123');
    assert.match(stored, /^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
    assert.equal(await verifyAdminPasswordHash('minha-senha-123', stored), true);
  });
  it('senha errada não verifica', async () => {
    const stored = await hashAdminPassword('certa-123');
    assert.equal(await verifyAdminPasswordHash('errada-123', stored), false);
    assert.equal(await verifyAdminPasswordHash('', stored), false);
  });
  it('salt aleatório: mesma senha gera hashes diferentes', async () => {
    const [a, b] = await Promise.all([
      hashAdminPassword('mesma-senha'),
      hashAdminPassword('mesma-senha'),
    ]);
    assert.notEqual(a, b);
    assert.equal(await verifyAdminPasswordHash('mesma-senha', a), true);
    assert.equal(await verifyAdminPasswordHash('mesma-senha', b), true);
  });
  it('hash malformado retorna false sem lançar', async () => {
    for (const stored of ['', 'admin', 'scrypt$sódois', 'bcrypt$aa$bb', 'scrypt$zz$yy']) {
      assert.equal(await verifyAdminPasswordHash('qualquer', stored), false);
    }
  });
});
