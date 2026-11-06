# Navalha — SaaS para barbearias

Especificação completa em `docs/especificacao/` (00 = completa; parte-1/2/3 = fases). Progresso em `docs/PROGRESSO.md`. API em `docs/API.md`.
O dono do projeto (Vini) não é desenvolvedor: fale em pt-BR, sem jargão, e não peça confirmações desnecessárias.

## Como rodar
- Banco: **só Postgres de verdade** (Neon/Supabase), sempre via `DATABASE_URL` em `.env.local` (modelo em `.env.example`). Não existe banco local embutido.
- `npm run dev` → http://localhost:3000. Antes de subir roda `npm run db:migrate` (cria/atualiza as tabelas).
- E-mails não saem de verdade: veja em http://localhost:3000/dev/emails.
- `npm run typecheck` — checagem de tipos. `npm run check:camadas` — separação API / telas.
- Testes de ponta a ponta (com o servidor ligado e um banco de TESTES): `node scripts/teste-fase-1.mjs`, `teste-fase-2.mjs`, `teste-fase-3.mjs`.
  Contra o build de produção: `npm run build` e `NAVALHA_EMAILS_DE_TESTE=1 npm start` (libera /dev/emails só localmente).
- `npm run dev` reinicia sozinho quando a memória passa de 80% (comportamento do Next em desenvolvimento) — é normal.
- Admin da plataforma (/plataforma): `node scripts/admin-plataforma.mjs email`.
- Testes unitários (horários livres, Pix, ciclos do clube): `npm test` — rodam direto no Node, então os arquivos testados e os `*.test.ts` usam imports relativos com `.ts` (sem o atalho `@/`).
- Após mudar o schema (`src/api/db/schema/*`): `npm run db:generate` (gera SQL em `./drizzle`; aplicado por `npm run db:migrate`).
- Deploy na Vercel: `npm run vercel-build` (migra o banco e monta o site). Passo a passo no README.

## Arquitetura: um projeto, três camadas
- `src/api` — a API (servidor). Banco (`api/db`), login, regras, e-mail, uploads. **Não importa nada de `src/web`/`src/app`, React ou Next.**
- `src/web` + `src/app` — as telas (`src/app` são as rotas do Next). Só falam com a API pelo cliente de `src/web/api`.
- `src/shared` — código puro usado pelos dois lados: schemas zod, permissões, i18n pt-BR, formatação, datas, Pix. Sem banco, sem React.
- `npm run check:camadas` valida as regras acima (e que `actions.ts`/`pages.ts` exportam só `async function`).

### A API
- Porta de entrada: `handleApiRequest(Request) → Response` em `src/api/index.ts`; o Next só repassa em `src/app/api/v1/[[...caminho]]/route.ts`.
- Cada função exportada de `src/api/modules/<módulo>/actions.ts` (operações) ou `pages.ts` (dados de uma tela) vira `POST /api/v1/<módulo>/<função>` com corpo `{ "args": [...] }`. Registro dos módulos: `src/api/registry.ts`.
- Nomes: leituras começam com `get|list|find|search|load|fetch|check`; o resto altera dados e faz a tela atual se atualizar sozinha (`src/shared/api-names.ts`).
- Cliente no navegador: `import { api } from "@/web/api/browser"` → `await api.clients.saveClient(values)`. Cliente nas páginas/layouts (servidor do Next): `apiServer` de `@/web/api/server` (único arquivo das telas que importa código da API; roda em processo, ou via `fetch` se `API_URL` estiver definida).
- Downloads (CSV/ZIP): a função da API devolve um `Response`; a rota do Next usa `apiServerRaw(módulo, função)`.
- Operações que levam a outra tela devolvem `data.redirectTo` (tipo `WithRedirect`); o cliente do navegador navega sozinho. Nada de `redirect()`/`revalidatePath` dentro de `src/api`.
- Páginas: `requireAppContext()`/`requirePortalContext()` de `@/web/lib/session` (redirecionam); dentro da API use `requireActionContext(permissão, { read: true })` — as telas redirecionam por conveniência, **a API sempre confere a permissão de novo**.
- Contexto da requisição na API (cookies, cabeçalhos, memória por requisição): `src/api/http/request-context.ts` (AsyncLocalStorage). Não use `next/headers` na API.
- Datas viajam como ISO e voltam a ser `Date` (revive automático nos dois sentidos). `AppContext` enviado às telas nunca leva `passwordHash` (`session/pages.ts`).

## Stack e desvios em relação à especificação (que foi escrita para Lovable/Supabase)
- Next.js 15 (App Router) + React 19 + Tailwind 4 + shadcn/ui (radix-ui) + Drizzle ORM.
- Banco: Postgres via `postgres` (postgres-js), `prepare: false` (compatível com poolers). Sem RLS.
- Autenticação própria (bcrypt + tabela `sessions` + cookie `navalha_session`), sem Supabase Auth.
- Sem RLS: o isolamento é feito no servidor — toda consulta filtra por `organizationId` vindo de `getAppContext()`
  e toda função pública da API chama `requireActionContext(permissão)`. Permissões em `src/shared/permissions.ts`.
- "Edge Functions"/RPCs da especificação = funções da API (`src/api/modules/*`).
- Uploads (logos, fotos) ficam na tabela `uploaded_files` do Postgres, servidos por `/api/v1/arquivos/...` (trocar por bucket mexendo só em `src/api/lib/uploads.ts`).
- Limite de tentativas (login, agendamento público) fica na tabela `rate_limits` (funciona com várias instâncias).

## Convenções
- Interface 100% pt-BR; código/identificadores em inglês; rótulos de enums em `src/shared/i18n/pt-BR.ts`.
- Dinheiro em centavos (`*Cents`), datas `timestamptz`, fuso `America/Sao_Paulo` (`src/shared/format.ts`, `src/shared/time.ts`).
- Funções da API retornam `ActionResult` via `runAction()`; validação com zod + `parseInput()`; erros esperados com `ActionError` (3º argumento = status HTTP: 401/403/404; padrão 422).
- Formulários: react-hook-form + zod + `useActionForm()` (toasts e erros por campo).
- **Dentro de `db.transaction(tx => …)` use só `tx`.** Com `DATABASE_POOL_MAX=1` (e em qualquer pool pequeno) uma consulta fora da
  transação trava esperando. Por isso e-mails (`sendEmail`) são enviados depois da transação.
- Datas dentro de `sql\`…\`` cru: o conversor da conexão (`api/db/index.ts`) aceita `Date`; mas colunas de data lidas por `sql<Date>` vêm como texto — use `.mapWith(asDate)`.
- Não passe componentes/funções de Server Components para Client Components (ex.: ícones vão como nome).
- Em subconsultas SQL cruas, escreva a coluna da tabela de fora qualificada à mão (ex.: `"orders"."id"`):
  `${orders.id}` dentro de `select` sai sem o nome da tabela e o Postgres casa com a tabela de dentro.
- Em `actions.ts`/`pages.ts` só se exporta `async function` (e tipos): **toda função exportada vira endpoint público** — chame `requireActionContext()` (ou valide token/slug) no início. Lógica interna fica em `server.ts`/`queries.ts`.
- Links públicos (gerenciar agendamento, avaliação) são assinados com HMAC (`src/api/lib/signing.ts`), não guardados.
- Menu lateral (`src/web/lib/navigation.ts`): `permission` pode ser lista ("basta uma"); `labelFor` muda o rótulo por papel.
- Não exporte constantes/objetos de arquivos `"use client"` para usar no servidor (viram referência de cliente):
  rótulos ficam em `src/shared/i18n/pt-BR.ts` ou em arquivos sem `"use client"`.
- "Visualizar como": `getAppContext()` troca o papel do admin (cookie `navalha_view_as`); `requireActionContext`
  bloqueia escrita nesse modo — leituras usam `requireActionContext(perm, { read: true })`.
- Clientes (papel `client`) usam o portal: `getPortalContext()`/`requirePortalAction()` em `src/api/modules/portal/context.ts`.
  `getAppContext()` ignora vínculos de cliente.
- Dados de demonstração: `src/api/modules/demo` (tudo com `is_demo = true`; remoção em `clearDemo`).
- Rotina diária: `src/api/modules/maintenance/server.ts` (chamada em `panel/getPanelShell` a cada 12 h).
- Arquivos do projeto ficam todos dentro desta pasta (Sa).
