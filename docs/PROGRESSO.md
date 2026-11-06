# Progresso do Navalha

## Fase 1 — Fundação ✅ (27/10/2026)
- Banco de dados completo (56 tabelas, todas as fases) + trava contra horário duplicado por barbeiro.
- Cadastro, confirmação de e-mail, login, recuperar/redefinir senha, sair.
- Configuração inicial em 6 passos (barbearia + CEP automático, horários, serviços, equipe, pagamentos/Pix).
- Painel com menu lateral por função, tema claro/escuro, Início com primeiros passos.
- Serviços (categorias, preço/duração por barbeiro, busca e filtros, desativar/excluir).
- Equipe (cadastro, jornada, folgas/férias, serviços, convites por e-mail/link/WhatsApp, funções, desativar).
- Aceite de convite, Meu perfil (dados, foto, senha, tema), Termos e Privacidade, páginas de erro/404.
- Teste automático: `node scripts/teste-fase-1.mjs` → tudo certo.

## Fase 2 — Operação ✅ (27/10/2026)
- Clientes: lista com busca sem acento, filtros (retorno, sumidos, aniversariantes…), paginação, ficha do corte
  com fotos (câmera do celular), histórico, linha do tempo, mesclar duplicados, excluir/anonimizar (LGPD),
  importar CSV/XLSX com relatório de erros e exportar CSV.
- Agenda: dia por barbeiro e semana, horários livres calculados, encaixe manual, arrastar para reagendar,
  status (confirmar, chegou, iniciar, falta, cancelar), bloqueios (inclusive semanais), lista de espera,
  WhatsApp com mensagens prontas e link para o cliente gerenciar.
- Página pública /b/<link>: serviços, equipe, avaliações, clube, horários; agendamento em 4 passos com trava
  contra horário duplo; /a/<token> para confirmar/reagendar/cancelar; /avaliar/<token>.
- Produtos e estoque (entradas, ajustes, inventário, lista de compras), comandas (serviços, produtos,
  descontos, gorjeta, pagamento dividido, Pix copia e cola + QR Code, recibo), caixa (abertura, sangria,
  suprimento, fechamento com conferência), fila de chegada com tempo estimado e modo TV.
- Notificações (sino + página), barra superior com status do caixa, "+ Novo" e busca (Ctrl+K).
- Testes: `node scripts/teste-fase-2.mjs` → tudo certo; `npm test` → 10 testes unitários ok.

## Fase 3 — Gestão e lançamento ✅ (28/10/2026)
- Clube de assinatura: planos, assinantes, cobranças mensais sem duplicar, pagamento (Pix), tolerância e
  suspensão automática, pausar/retomar/cancelar, pedidos vindos da página pública, saúde do clube.
- Fidelidade (selos por comanda, recompensa, validade), comissões (extrato, vales, pagamento que vira despesa),
  financeiro (resultado do mês, despesas recorrentes, contas a pagar, movimentação, formas de pagamento).
- Comunicação pelo WhatsApp: lembretes de hoje/amanhã, campanhas por grupo (só quem aceitou), modelos com
  variáveis e prévia, histórico. Avaliações com médias, distribuição, tratativa e exibição na página pública.
- Início completo por função: administração (indicadores, "Agora na barbearia", radar de retorno, estoque baixo,
  aniversariantes, caixa, gráficos), recepção (dia operacional) e barbeiro ("Meu dia" com a ficha do cliente).
- Rotina diária automática (a cada 12 h ao abrir o painel): clube, despesas recorrentes, selos vencidos e avisos.
- Relatórios (faturamento, agenda, clientes, equipe, produtos, clube) com gráficos e "Exportar CSV".
- Configurações completas (barbearia, identidade visual com prévia, agendamento online, pagamentos, comissões,
  clube e fidelidade, permissões, notificações por pessoa, integrações "Quero ser avisado", assinatura do Navalha,
  exportação de todos os dados em ZIP, rotinas, excluir barbearia).
- Portal do cliente (/cliente): conta criada pelo link do agendamento, próximo horário, "Agendar de novo",
  histórico com "Avaliar", assinatura com Pix, cartão fidelidade, perfil e "Excluir minha conta" (LGPD).
- "Visualizar como" (recepção, barbeiro ou portal de um cliente, somente leitura), painel da plataforma
  (/plataforma), página de apresentação (/), app instalável no celular, dados de demonstração (criar/remover).
- Testes: `teste-fase-1`, `teste-fase-2` e `teste-fase-3` → tudo certo (também no build de produção);
  `npm test` → 13 testes unitários ok.

## Refatoração — API separada das telas + só Postgres ✅ (06/11/2026)
- O código agora tem três camadas: `src/api` (servidor), `src/web` + `src/app` (telas) e `src/shared` (o que os dois usam).
  As telas não acessam mais o banco: tudo passa pela API em `/api/v1/<módulo>/<função>` (veja `docs/API.md`).
  `npm run check:camadas` impede que as camadas se misturem de novo.
- Fim do banco embutido (PGlite): o sistema usa Postgres de verdade via `DATABASE_URL`. As tabelas são criadas/atualizadas por
  `npm run db:migrate` (roda antes do `npm run dev` e no deploy), não mais durante o uso.
- Preparado para a Vercel: fotos e logos agora ficam no Postgres (tabela `uploaded_files`), o limite de tentativas também (`rate_limits`),
  conexão com pool pequeno e compatível com Neon/Supabase, `vercel-build` com migração, `.env.example`.
- Corrigido no caminho: datas em consultas SQL escritas à mão quebravam no Postgres de verdade (o banco embutido escondia isso).
- Testes de ponta a ponta reescritos para falar com a API (`scripts/lib/client.mjs`); fases 1, 2 e 3 passam.

## Próximos passos (para colocar no ar)
- Criar o banco Postgres de produção (Neon/Supabase), cadastrar as variáveis na Vercel e publicar (passo a passo no README).
- Provedor de e-mail (Resend/SMTP) para enviar o que está na tabela `email_outbox`.
- Revisar Termos e Privacidade com um advogado. Integrações reais (WhatsApp API, pagamentos) quando houver demanda.
- Opcional: mover fotos para um bucket (Vercel Blob/Supabase Storage) trocando só `src/api/lib/uploads.ts`; rotina diária por Vercel Cron.
