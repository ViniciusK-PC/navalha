# Navalha — sistema para barbearias

Agenda online 24h, fila de chegada, comanda e caixa, comissões, clube de assinatura, fidelidade, estoque, financeiro, comunicação pelo WhatsApp, avaliações, relatórios, portal do cliente e painel da plataforma. Tudo em português.

## Como o projeto é organizado

O código tem **três camadas**, cada uma na sua pasta dentro de `src/`:

| Pasta | O que é |
| --- | --- |
| `src/api` | **A API** (o "cérebro"): regras do negócio, banco de dados, login, permissões. Não sabe nada de telas. |
| `src/web` e `src/app` | **As telas**: componentes, páginas e formulários. Para qualquer dado ou ação, elas chamam a API. |
| `src/shared` | O que os dois lados usam: validações, permissões, textos em português, formatação de dinheiro e datas. |

Tudo é **um único projeto** (uma publicação só na Vercel). A API fica em `/api/v1/...`. Detalhes em [docs/API.md](docs/API.md).
Para conferir que ninguém misturou as camadas: `npm run check:camadas`.

## Como rodar no computador

O Navalha usa **Postgres de verdade** (não existe banco embutido). Você precisa de um banco — o plano gratuito do [Neon](https://neon.tech) serve:

1. Instale o [Node.js 20 ou mais novo](https://nodejs.org).
2. Crie um banco no Neon (ou Supabase) e copie o endereço de conexão (começa com `postgres://`).
3. Nesta pasta, copie o arquivo `.env.example` para `.env.local` e preencha `DATABASE_URL` (e `APP_SECRET`: um texto aleatório longo).
4. Rode `npm install` (só na primeira vez).
5. Rode `npm run dev` e abra http://localhost:3000. As tabelas são criadas/atualizadas sozinhas antes de o servidor subir (`npm run db:migrate`).

Use um banco **só para testes** no computador — não o de produção.

No computador os e-mails não saem de verdade (a menos que você preencha `RESEND_API_KEY`): veja em http://localhost:3000/dev/emails.
Para ver o sistema cheio de informações, depois de criar sua barbearia clique em **Explorar com dados de demonstração** (no Início ou em Configurações › Dados e privacidade). Dá para remover tudo com um clique.

## Endereços

| Endereço | O que é |
| --- | --- |
| `/` | Página de apresentação do Navalha |
| `/cadastro`, `/entrar` | Criar conta e entrar |
| `/app` | Painel da barbearia (dono, recepção e barbeiros) |
| `/b/<link-da-barbearia>` | Página pública de agendamento |
| `/cliente` | Portal do cliente (conta criada a partir do link do agendamento) |
| `/plataforma` | Painel do dono do Navalha (todas as barbearias) |
| `/api/v1` | A API (lista de tudo que ela oferece); `/api/v1/saude` confere se está no ar |

## Links de acesso (produção)

| Para quem | Link |
| --- | --- |
| **Administração da plataforma** (dono do Navalha: todas as barbearias, planos, pedidos) | https://navalha-puce-tau.vercel.app/plataforma |
| **Acesso padrão** (donos, recepção e barbeiros das barbearias) | https://navalha-puce-tau.vercel.app/entrar (cadastro novo: `/cadastro`) |

Quem não está logado é levado ao `/entrar` e volta para o endereço que tentou abrir.

## Como liberar o acesso (enquanto o Resend não estiver configurado)

Sem `RESEND_API_KEY` o e-mail de confirmação não é enviado de verdade. Para uma conta poder entrar, rode no seu computador (com a `DATABASE_URL` de produção no `.env.local`):

```bash
node scripts/confirmar-email.mjs email-da-pessoa@exemplo.com      # acesso padrão
node scripts/admin-plataforma.mjs seu-email@exemplo.com           # administração da plataforma (já confirma o e-mail)
```

A pessoa precisa ter se cadastrado antes em `/cadastro`. Ou, no editor SQL do banco:

```sql
update users set email_verified_at = now() where email = 'email@exemplo.com';
insert into platform_admins (user_id) select id from users where email = 'seu-email@exemplo.com' on conflict do nothing;  -- só para administração
```

## Colocar no ar (Vercel)

1. **Banco:** crie um banco Postgres de produção (Neon ou Supabase), **separado** do de testes. Use o endereço "pooled" (com pooler) em `DATABASE_URL`.
2. **GitHub:** envie este projeto para um repositório (o `.gitignore` já protege `.env*` e `node_modules`).
3. **Vercel:** "Add New Project" → escolha o repositório. Em *Environment Variables* configure:
   - `DATABASE_URL` — o endereço do banco (com pooler).
   - `DATABASE_URL_DIRETA` — *(opcional, recomendado)* o endereço direto, sem pooler, usado só para criar/atualizar as tabelas. Se você criar o banco pela integração do Neon dentro da Vercel (aba *Storage*), ela já cadastra `DATABASE_URL` e `DATABASE_URL_UNPOOLED` sozinha.
   - `APP_URL` — o endereço do site, ex.: `https://navalha.com.br` (usado nos links dos e-mails e convites).
   - `APP_SECRET` — texto aleatório longo (assina os links de agendamento e avaliação). **Não troque depois**, senão os links já enviados deixam de valer.
4. A cada publicação a Vercel roda `npm run vercel-build`, que atualiza as tabelas do banco e depois monta o site.
5. Fotos e logos já ficam no próprio Postgres (nada de disco local). Cada imagem pode ter até 4 MB.
6. **E-mails (Resend):** crie uma conta em [resend.com](https://resend.com), gere uma chave em *API Keys* e cadastre na Vercel `RESEND_API_KEY`. Para enviar a qualquer pessoa, verifique um domínio seu no Resend (*Domains*) e cadastre também `EMAIL_FROM`, ex.: `Navalha <ola@seudominio.com.br>`. Sem domínio, o Resend só entrega para o e-mail dono da conta (serve para testar). Depois de mudar variáveis, faça um novo deploy. Cada e-mail continua registrado na tabela `email_outbox` (coluna `sent_at` preenchida quando o Resend aceitou).

Se um dia quiser publicar a API separada das telas, defina `API_URL` no projeto das telas apontando para ela — veja [docs/API.md](docs/API.md).

## Testes

Com o `npm run dev` ligado (e o `DATABASE_URL` de um banco **de testes**):

```bash
node scripts/teste-fase-1.mjs   # cadastro, onboarding, equipe, serviços
node scripts/teste-fase-2.mjs   # clientes, agenda, agendamento online, fila, comandas, caixa, estoque
node scripts/teste-fase-3.mjs   # clube, fidelidade, comissões, financeiro, comunicação, relatórios, portal…
npm test                        # cálculos (horários livres, Pix, ciclos do clube)
npm run typecheck               # checagem de tipos
npm run check:camadas           # separação API / telas
```

Detalhes técnicos e convenções para quem for programar: veja `CLAUDE.md`. Especificação completa: `docs/especificacao/`.
