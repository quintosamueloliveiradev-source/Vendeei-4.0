import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Server } from 'node:http';

// Teste de fumaça da API compilada como ESM — o formato que a função
// serverless da Vercel executa. Em 2026-12-27 um import relativo sem
// extensão .js em api/ derrubou a API inteira em produção com
// ERR_MODULE_NOT_FOUND, mesmo com lint/build verdes. Este teste compila
// api/index.ts com tsc (module NodeNext), importa o JS gerado com o
// Node ESM puro e bate nos endpoints: se algum import relativo voltar
// a ficar sem extensão, o CI quebra aqui, não em produção.

const repoRoot = join(import.meta.dirname, '..');
let outDir = '';
let server: Server | undefined;
let baseUrl = '';

before(async () => {
  outDir = mkdtempSync(join(repoRoot, '.tmp-api-smoke-'));
  execFileSync(
    process.execPath,
    [
      join(repoRoot, 'node_modules', 'typescript', 'bin', 'tsc'),
      'api/index.ts',
      '--outDir', outDir,
      '--rootDir', '.',
      '--module', 'NodeNext',
      '--moduleResolution', 'NodeNext',
      '--target', 'ES2022',
      '--skipLibCheck',
      '--esModuleInterop',
    ],
    { cwd: repoRoot, stdio: 'pipe' },
  );

  // Sem Supabase/Asaas: health e telemetria fail-soft têm que responder.
  process.env.NODE_ENV = 'test';
  process.env.VITE_SUPABASE_URL = '';
  process.env.SUPABASE_SERVICE_ROLE_KEY = '';
  process.env.VITE_SUPABASE_ANON_KEY = '';
  delete process.env.ASAAS_API_KEY;
  delete process.env.ASAAS_WEBHOOK_TOKEN;

  const mod = await import(pathToFileURL(join(outDir, 'api', 'index.js')).href);
  const app = mod.default;
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  const address = server!.address();
  assert.ok(address && typeof address === 'object');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolve) => {
    if (server) server.close(() => resolve());
    else resolve();
  });
  if (outDir) rmSync(outDir, { recursive: true, force: true });
});

describe('API compilada em ESM (formato Vercel)', () => {
  it('importa sem ERR_MODULE_NOT_FOUND e /api/health responde ok', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
  });

  it('telemetria válida responde sucesso mesmo sem banco (fail-soft)', async () => {
    const res = await fetch(`${baseUrl}/api/telemetry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'event', name: 'landing_view', route: '/' }),
    });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { success: true });
  });

  it('telemetria inválida é rejeitada com 400', async () => {
    const res = await fetch(`${baseUrl}/api/telemetry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'event', name: 'evento_inventado' }),
    });
    assert.equal(res.status, 400);
  });

  it('webhook sem token fora de produção não ativa nada e responde received', async () => {
    const res = await fetch(`${baseUrl}/api/asaas/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'PAYMENT_CREATED', payment: { id: 'pay_x' } }),
    });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { received: true });
  });
});
