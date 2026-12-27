// Hash da senha administrativa por usuário (scrypt, só no servidor).
// Extraído de api/index.ts sem mudar o formato gravado em
// profiles.admin_password_hash: scrypt$<salt hex>$<hash hex>.
// O hash nunca é devolvido para o navegador.
//
// IMPORTANTE: api/index.ts importa como '../lib/adminPassword.js'
// (extensão .js obrigatória em import relativo dentro de api/).

import { randomBytes, scrypt, timingSafeEqual } from 'crypto';
import { promisify } from 'util';

const scryptAsync = promisify(scrypt);

export async function hashAdminPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

export async function verifyAdminPasswordHash(
  password: string,
  stored: string,
): Promise<boolean> {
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
