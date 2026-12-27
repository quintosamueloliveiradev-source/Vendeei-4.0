# Vendeei — Gestão Comercial

Sistema de gestão para pequenos comércios: PDV, estoque, clientes, histórico
de vendas, catálogo online com pedidos pelo WhatsApp/Pix e assinatura mensal
cobrada via Pix (Asaas).

## Stack

- **Frontend:** React 19 + Vite + TypeScript + React Router
- **Backend:** Express (`api/index.ts`, publicado como função na Vercel)
- **Banco/Auth:** Supabase (Postgres + Auth + RLS + Realtime)
- **Pagamentos:** Asaas (Pix da assinatura, com webhook de confirmação)
- **Deploy:** Vercel

## Rodando localmente

Pré-requisitos: Node.js 20+ e um projeto no Supabase.

```bash
npm install
cp .env.example .env   # preencha os valores (nunca commite o .env)
npm run dev
```

Scripts: `npm run dev` (desenvolvimento), `npm run lint` (TypeScript),
`npm test` (testes automáticos), `npm run build` (build de produção),
`npm start` (servidor do build).

## Testes

```bash
npm test
```

Roda a suíte em `tests/` com o runner nativo do Node (`node:test` via
`tsx`, sem framework extra): lógica pura das libs (importação/exportação
CSV, WhatsApp, avisos, assinatura, telemetria), fluxos críticos extraídos
para módulos testáveis (totais de venda/pedido, decisões do webhook Asaas,
hash da senha administrativa) e um teste de fumaça que compila a API como
ESM — o formato da função serverless da Vercel — e confere `/api/health`
(import relativo em `api/` exige extensão `.js`; sem ela a API cai em
produção mesmo com lint/build verdes).

O CI (`.github/workflows/ci.yml`) roda lint, testes e build em todo PR e
push na `main`. Não usa segredos nem faz deploy.

## Variáveis de ambiente

| Variável | Onde | Descrição |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | navegador + servidor | URL do projeto Supabase |
| `VITE_SUPABASE_ANON_KEY` | navegador | Chave pública (anon) do Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | **só servidor** | Chave service-role; nunca exponha no frontend |
| `ASAAS_API_KEY` | **só servidor** | Chave de API do Asaas (sandbox ou produção) |
| `ASAAS_API_URL` | servidor | `https://sandbox.asaas.com/api/v3` (teste) ou `https://api.asaas.com/v3` (produção) |
| `ASAAS_WEBHOOK_TOKEN` | **só servidor** | Token secreto do webhook; o mesmo valor precisa estar cadastrado no painel do Asaas |

## Banco de dados

Para uma instalação nova, rode `schema.sql` no SQL Editor do Supabase
(atenção: ele é um script de reset, apaga e recria as tabelas) e depois as
migrações em `supabase/migrations/`, em ordem:

1. `20261226_security_hardening.sql` — RLS em `app_settings` e trava contra
   auto-ativação de assinatura/role pelo próprio usuário.
2. `20261226_admin_password_customers.sql` — senha administrativa por usuário
   (hash no servidor) e RLS da tabela `customers` (só o lojista dono acessa;
   a vitrine pública reconhece cliente por telefone via API, sem ler a tabela).

## Segurança (resumo)

- Rotas da API que mexem com assinatura/Pix exigem o JWT de sessão do Supabase
  e só operam para o próprio usuário.
- O webhook do Asaas valida o token e confirma o pagamento na API do Asaas
  antes de ativar a assinatura.
- Pedido do catálogo online recalcula preço, custo e estoque no servidor;
  nada que vem do navegador é confiável.
- Senha administrativa é por usuário, guardada só como hash scrypt no
  servidor (`/api/admin-password/*`).
- Rotas públicas e de senha têm rate limiting básico por IP/usuário.

## Deploy

O projeto publica na Vercel a partir da branch `main`. Antes de publicar
mudanças que incluam migração SQL, rode a migração no Supabase primeiro e
confira se as variáveis de ambiente acima existem no projeto da Vercel
(Production/Preview). Variável nova/alterada só vale em deployment novo.
