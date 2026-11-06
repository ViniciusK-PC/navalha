# A API do Navalha

A API é o servidor do sistema: toda regra de negócio, o acesso ao banco e o login ficam nela. As telas nunca falam com o banco — só com a API.

## Em uma frase

Cada função exportada de um módulo (`src/api/modules/<módulo>/actions.ts` ou `pages.ts`) vira um endereço:

```
POST /api/v1/<módulo>/<função>
Corpo (JSON):  { "args": [ ...argumentos da função, na ordem ] }
```

Exemplo — o que o botão "Salvar cliente" faz:

```bash
curl -X POST https://seu-site/api/v1/clients/saveClient \
  -H "content-type: application/json" -H "cookie: navalha_session=…" \
  -d '{"args":[{"fullName":"João Silva","phoneWhatsapp":"(48) 99123-4567"}]}'
```

`GET /api/v1` lista todos os módulos e funções. `GET /api/v1/saude` responde `{"ok":true}` (para monitoramento).

## Respostas

| Situação | Status | Corpo |
| --- | --- | --- |
| Deu certo | 200 | O que a função devolve. Operações que alteram dados devolvem `{ "ok": true, "data": …, "message"?: "…" }` |
| Erro esperado (campo inválido, regra do negócio) | 422 | `{ "ok": false, "error": "mensagem em português", "fieldErrors"?: { "campo": "mensagem" } }` |
| Sem login / sessão expirada | 401 | idem |
| Sem permissão | 403 | idem |
| Não existe | 404 | idem |
| Falha inesperada | 500 | `{ "ok": false, "error": "Não foi possível concluir a ação. Tente novamente." }` |

- Datas viajam como texto ISO (`2026-10-27T13:00:00.000Z`) e **voltam a ser `Date`** automaticamente, tanto nos argumentos quanto nas respostas (veja `src/shared/json.ts`).
- Envio de arquivos: `POST` com `multipart/form-data`; a função recebe o `FormData` como primeiro argumento (ex.: `clients/uploadClientPhoto`).
- Se a função devolver um `Response` (CSV, ZIP), ele é entregue como veio (ex.: `clients/exportClientsCsv`).
- Fotos enviadas são servidas em `GET /api/v1/arquivos/<pasta>/<arquivo>` (fotos de clientes exigem login da equipe daquela barbearia ou do próprio cliente).

## Login

Cookie `navalha_session` (`HttpOnly`, `SameSite=Lax`), criado por `auth/signIn`. Toda função que mexe em dados da barbearia chama `requireActionContext(permissão)` — o isolamento entre barbearias e as permissões são conferidos **sempre no servidor**.
Pedidos `POST` com cabeçalho `Origin` de outro site são recusados (403).

## Convenção de nomes

- **Leituras** começam com `get`, `list`, `find`, `search`, `load`, `fetch` ou `check`. **Tudo o mais altera dados.**
  Depois de uma operação que altera dados, a tela atual se atualiza sozinha (`src/web/api/api-refresher.tsx`). Por isso uma leitura nunca deve gravar nada importante e uma gravação nunca deve começar com esses prefixos.
- `actions.ts` = operações (salvar, excluir, entrar…). `pages.ts` = dados que uma tela precisa para abrir (uma função por tela, já pronta para usar).
- Operações devolvem `ActionResult`; se precisarem levar a pessoa a outra tela, devolvem `data.redirectTo` e o navegador vai para lá.

## Como o código está organizado

```
src/api/
  index.ts          porta de entrada: recebe um Request e devolve um Response (não depende do Next)
  registry.ts       lista de módulos expostos (o que não está aqui não é público)
  http/             cookies, cabeçalhos e memória por requisição
  db/               conexão com o Postgres + tabelas (schema)
  lib/              login, e-mail, envio de imagens, limite de tentativas, auditoria…
  modules/<nome>/   actions.ts (operações), pages.ts (dados das telas) e arquivos internos
                    (queries.ts, server.ts…) que NÃO são públicos
src/web/api/
  browser.ts        cliente da API para componentes do navegador:  api.clients.saveClient(...)
  server.ts         cliente da API para páginas/layouts (servidor do Next): apiServer.clients.getClientsPage(...)
  create-api.ts     monta os dois (os tipos vêm da API real, só como tipo)
src/app/api/v1/     a rota do Next que entrega /api/v1/* para src/api
```

Regras (conferidas por `npm run check:camadas`):

1. `src/api` não importa nada de `src/web`/`src/app` nem de React/Next.
2. `src/web` e `src/app` só importam **tipos** de `src/api` (`import type`). O único arquivo que importa código da API é `src/web/api/server.ts`.
3. `src/shared` não conhece banco nem React.
4. Em `actions.ts`/`pages.ts` só se exportam `async function` (e tipos): cada uma vira um endereço público. Lógica interna fica em outros arquivos.

## Criando uma operação nova

1. Escreva a função em `src/api/modules/<módulo>/actions.ts` (ou `pages.ts`), validando a entrada com `parseInput(schema, input)`, chamando `requireActionContext("permissão")` e devolvendo `runAction(...)`.
2. Se o módulo é novo, registre-o em `src/api/registry.ts`.
3. No navegador: `await api.<módulo>.<função>(...)`. No servidor do Next: `await apiServer.<módulo>.<função>(...)`. Os tipos já vêm prontos.

## Publicando a API separada (no futuro)

Hoje as páginas chamam a API **dentro do mesmo processo** (sem rede). Para separar:

1. Crie outro projeto na Vercel com o mesmo código, mas que sirva só `/api/v1/*`.
2. No projeto das telas, defina `API_URL=https://endereço-da-api` — `src/web/api/server.ts` passa a fazer `fetch` para lá.
3. Para o navegador falar com a API pelo mesmo endereço do site (e os cookies continuarem funcionando), adicione em `next.config.ts` um `rewrites` de `/api/v1/:path*` para `API_URL`.

Nenhuma tela precisa ser alterada.
