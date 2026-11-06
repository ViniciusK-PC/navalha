# NAVALHA — Build Specification · PART 3 of 3: Management, portal & launch

This is the final part of the Navalha specification. Parts 1 and 2 (already implemented) defined the rules, design system, roles, database, security and the operational modules (clients, agenda, queue, booking page, comandas, cash register, stock). **Keep following everything from Parts 1 and 2**: 100% pt-BR UI and demo data, Brazilian formats, every button working, complete list and form states, confirmations, database-enforced rules and design tokens.

Implement **Part 3 now**: subscription club, loyalty, commissions, finances, communication, reviews, the full dashboards (replacing the simple Part 1 Início), reports, all settings, client portal, platform panel, landing page, legal pages and demo data. Finish with a full QA pass of the whole product against the final acceptance criteria.

---

## Clube de assinatura
- **Planos:** nome, descrição, preço mensal, serviços incluídos with quantity per cycle (or "Ilimitado"), intervalo mínimo entre usos (dias, e.g., 7), dias permitidos (optional, e.g., "Somente terça a quinta" for cheaper plans), barbeiros participantes, ativo, mostrar na página de agendamento.
- **Assinantes:** cliente, plano, status, início, próximo vencimento, usos no ciclo, valor; filters; actions: Nova assinatura (client + plan + start date + due day), Registrar pagamento, Pausar, Trocar plano, Cancelar (reason).
- **Cobranças:** generated per cycle by `generate_subscription_charges` (idempotent; also run by the maintenance job), each with a Pix QR/copia e cola and a WhatsApp reminder; statuses Pendente / Paga / Atrasada. After the tolerance days (default 5) the subscription becomes "Suspensa" and the benefits are blocked at checkout until payment.
- **Metrics ("Saúde do clube"):** assinantes ativos, MRR, churn, uso médio por assinante, receita do clube × valor dos serviços consumidos.
- The booking page shows public plans with "Quero assinar" → creates a `subscription_requests` record and notifies the reception (no fake online payment).

---

## Fidelidade
Settings: ativar cartão fidelidade; selos necessários (default 10); what earns a stamp (any completed visit with a minimum amount, or specific services); reward (a free service or a discount in R$/%); stamp validity (months). Stamps are added automatically when a comanda is closed; rewards are redeemed in checkout. The page lists clients with stamps, those close to a reward ("Falta 1 selo"), and the redemption history. The client portal shows the digital card (circles with a Scissors icon that fill up).

---

## Comissões
- **Defaults per barber:** % serviços (default 50%), % produtos (default 10%), valor por atendimento de assinante (default R$ 15,00, or % of the service list price — setting). Global settings: base de cálculo (valor bruto ou valor líquido das taxas de cartão), gorjeta 100% para o profissional (default on). Discounts reduce the commission base proportionally.
- **Page:** period selector (presets: Esta semana, Quinzena atual, Este mês, Mês passado) → table per barber: atendimentos, faturamento gerado, comissão de serviços, comissão de produtos, assinantes, gorjetas, vales, **a pagar**.
- **Statement per barber:** every entry (date, client, item, base, %, value).
- **Actions:** "Registrar vale" (barber, amount, date, note); "Fechar e pagar comissão" (period, pending entries minus pending vales = net amount; payment method; confirmation) → marks entries and vales as paid, creates a payout record and automatically an expense in the category "Comissões". Printable statement + "Enviar extrato no WhatsApp".
- A barber sees only their own statement in "Minhas comissões" (pending, paid history, vales).

---

## Financeiro (admin only)
- **Visão geral:** month selector; simplified income statement — Receita bruta (serviços, produtos, clube), (−) Taxas de cartão, (−) Comissões, (−) Custo dos produtos vendidos, (−) Despesas, **= Lucro estimado** — with a 6-month chart and a revenue-by-payment-method donut.
- **Movimentações:** all revenue (closed comandas, paid club charges) and expenses, filters, CSV export.
- **Despesas:** CRUD — categoria (Aluguel, Energia, Água, Internet, Produtos/fornecedores, Comissões, Salários, Marketing, Impostos, Contador, Manutenção, Outros), fornecedor, valor, vencimento, pago em, recorrente mensal, receipt attachment.
- **Contas a pagar:** upcoming and overdue expenses with "Marcar como paga".
- **Formas de pagamento e taxas:** CRUD (Pix, Dinheiro, Débito, Crédito à vista, Crédito parcelado), fee %, fixed fee, settlement days, active.

---

## Comunicação
Default templates (pt-BR), editable, with variable chips: {{primeiro_nome}}, {{nome}}, {{barbearia}}, {{barbeiro}}, {{servicos}}, {{data}}, {{hora}}, {{link_gerenciar}}, {{link_agendamento}}, {{link_avaliacao}}, {{valor}}, {{vencimento}}, {{chave_pix}}, {{dias_desde_ultima_visita}}, {{selos}}, {{selos_faltando}}.
- **Confirmação de agendamento:** "Fala, {{primeiro_nome}}! ✂️ Seu horário na {{barbearia}} está marcado: {{servicos}} com {{barbeiro}}, {{data}} às {{hora}}. Para confirmar, reagendar ou cancelar: {{link_gerenciar}}"
- **Lembrete (véspera):** "Oi, {{primeiro_nome}}! Passando para lembrar do seu horário amanhã, {{data}} às {{hora}}, com {{barbeiro}}. Confirma pra gente? {{link_gerenciar}}"
- **Lembrete (no dia):** "{{primeiro_nome}}, te esperamos hoje às {{hora}} na {{barbearia}}! Se precisar remarcar: {{link_gerenciar}}"
- **Pós-atendimento:** "Valeu pela visita, {{primeiro_nome}}! Como foi seu atendimento com {{barbeiro}}? Leva só 10 segundos: {{link_avaliacao}}"
- **Hora de voltar:** "E aí, {{primeiro_nome}}! Já faz {{dias_desde_ultima_visita}} dias desde o seu último corte. Bora dar aquele tapa no visual? Agende aqui: {{link_agendamento}}"
- **Cliente sumido:** "{{primeiro_nome}}, sentimos sua falta aqui na {{barbearia}}! Que tal voltar esta semana? Seu horário está a um clique: {{link_agendamento}}"
- **Falta:** "Oi, {{primeiro_nome}}, sentimos sua falta no horário de hoje às {{hora}}. Aconteceu alguma coisa? Quando quiser remarcar: {{link_agendamento}}"
- **Aniversário:** "Feliz aniversário, {{primeiro_nome}}! 🎉 A {{barbearia}} deseja um ano incrível. Passa aqui para ficar na régua no seu dia!"
- **Cobrança do clube:** "Oi, {{primeiro_nome}}! A mensalidade do seu clube ({{valor}}) vence em {{vencimento}}. Chave Pix: {{chave_pix}}. Valeu!"
- **Fidelidade:** "{{primeiro_nome}}, você já tem {{selos}} selos no cartão fidelidade! Faltam só {{selos_faltando}} para ganhar sua recompensa. 💈"

Tabs:
- **Lembretes:** tomorrow's and today's appointments not yet reminded → WhatsApp queue; marks `reminder_sent_at`.
- **Campanhas:** segment (todos com consentimento, para retorno, sumidos, aniversariantes, assinantes, não assinantes, por barbeiro, por serviço) + template → queue. Only clients with marketing consent are included in campaigns.
- **Modelos:** CRUD with live preview using sample data.
- **Histórico:** `message_logs` (date, recipient, template, channel, sent by, status).

**WhatsApp queue modal:** "Mensagem 3 de 12 — Abrir WhatsApp / Pular / Próxima"; each "Abrir WhatsApp" opens `https://wa.me/<E.164 number>?text=<encoded message>` in a new tab and logs it. Numbers normalized to E.164 (`55` + DDD + number).

---

## Avaliações
List with filters (barbeiro, nota, período), average per barber, rating distribution chart, quick tags ranking. Low ratings (≤ 3) trigger an admin notification and allow an internal "Tratativa" note. Toggle "Exibir na página de agendamento" per review (admin decides).

---

## Início (dashboard)
**Admin:** greeting by time of day ("Boa tarde, Ricardo") + date.
- **KPI cards** (with comparison and trend arrow): Faturamento hoje (vs average of the same weekday in the last 4 weeks); Faturamento do mês (vs the previous month up to the same day); Atendimentos hoje (concluídos / agendados); Ticket médio (mês); Ocupação da agenda (hoje e semana); Taxa de faltas (30 dias); Assinantes ativos + receita recorrente mensal (MRR); Nota média (30 dias).
- **"Agora na barbearia":** each barber's chair status — client in service (with elapsed time) or free, plus next client and time.
- **Próximos atendimentos de hoje:** quick actions (Cliente chegou, Iniciar, Abrir comanda, WhatsApp).
- **Confirmações de amanhã:** count of unconfirmed appointments + "Enviar lembretes" (opens the WhatsApp queue).
- **Radar de retorno:** clients due back this week and clients who disappeared, each with "Chamar no WhatsApp".
- Estoque baixo; Aniversariantes da semana; Caixa (status, opening time, totals by payment method).
- **Charts:** Faturamento últimos 30 dias (serviços × produtos × clube); Movimento por dia da semana e horário (heatmap); Ranking de barbeiros (faturamento, atendimentos, ticket médio, nota).
- **Quick actions:** Novo agendamento, Abrir comanda, Venda de produto, Novo cliente.

**Recepção:** agenda do dia (compact), fila de chegada, comandas abertas, caixa, confirmações de amanhã, aniversariantes.

**Barbeiro — "Meu dia":** next client card with the **Ficha** (preferences, last photo, last services, notes, "Assinante" badge); my agenda today; my numbers (atendimentos hoje, comissão estimada do dia e do mês, nota média); "Bloquear horário" button (if allowed).

---

## Relatórios
Date range presets (Hoje, Esta semana, Este mês, Mês passado, Últimos 3 meses, Este ano, Personalizado), charts + table + "Exportar CSV" in each tab:
- **Faturamento:** by day/week/month, by barber, by service, by product, by payment method; ticket médio; comparison with the previous period.
- **Agenda:** occupancy by barber/day/hour (heatmap), online vs internal bookings, no-show and cancellation rates, average booking lead time.
- **Clientes:** new vs returning, return rate (came back within 45 days), average return interval, top clients by spend, acquisition sources.
- **Equipe:** per barber — atendimentos, faturamento, ticket médio, comissão, nota média, fidelização (% of clients who return to the same barber).
- **Produtos:** best sellers, margin, stock value, losses.
- **Clube:** MRR, assinantes, churn, uso.

---

## Configurações (sub-navigation)
- **Meu perfil:** nome, foto, telefone, e-mail (with confirmation), alterar senha, tema (Claro/Escuro/Sistema).
- **Barbearia:** nome, razão social, CPF/CNPJ, telefone, WhatsApp, e-mail, Instagram, address (ViaCEP), descrição; opening hours (per weekday, multiple intervals); closed dates/holidays.
- **Identidade visual:** logo (square crop), cover photo, accent color with live preview of the booking page and client portal (if the chosen color has low contrast with white, automatically use dark text on it), "Restaurar padrão".
- **Agendamento online:** ativar/desativar; modo de operação (Agendamento / Fila / Ambos); intervalo entre horários (10/15/20/30 min, default 15); antecedência mínima (default 60 min) e máxima (default 30 dias); intervalo entre atendimentos (buffer, default 0 min); permitir escolher profissional; prazo para cancelar/reagendar online (default 2 h); máximo de agendamentos futuros por cliente (default 2); bloquear agendamento online após N faltas em 90 dias (default 3); mensagem personalizada na confirmação; link de avaliação do Google.
- **Pagamentos:** formas e taxas; chave Pix (tipo, chave, nome do recebedor, cidade); exigir caixa aberto; desconto máximo para Recepção/Barbeiro (%; above it only admin).
- **Comissões:** defaults and calculation base.
- **Clube de assinatura** and **Fidelidade:** links to their modules + tolerance days.
- **Equipe e permissões:** the toggles defined in Part 1 (Roles & permissions).
- **Notificações:** per-event toggles per user.
- **Integrações:** cards (WhatsApp automático (API oficial), E-mail personalizado, Pagamentos online e cobrança recorrente (Asaas / Mercado Pago), Google Agenda, Inteligência artificial, Nota fiscal de serviço) with "Em breve" and "Quero ser avisado" (saves interest; becomes "Você será avisado ✓").
- **Assinatura Navalha:** current plan, trial days left, usage (profissionais ativos vs limit), plan comparison from `saasPlans.ts`, "Solicitar mudança de plano" (saves a request and notifies the platform admin).
- **Dados e privacidade:** export all data (CSV files in a zip), "Remover dados de demonstração" (deletes every row with `is_demo = true`, with confirmation), "Executar rotinas agora" (runs the maintenance job), delete the barbershop (owner only; type the barbershop name to confirm).

---

## Portal do cliente `/cliente`
Branded with the barbershop identity; mobile-first.
- **Início:** next appointment (Confirmar / Reagendar / Cancelar, .ics); **"Agendar de novo"** (repeats the last services with the same barber, straight to the slot picker); loyalty card; subscription status, uses in the cycle and "Pagar com Pix" for an open charge; last photos of their own cuts.
- **Agendar:** the same wizard as the booking page, with data pre-filled.
- **Histórico:** past visits with services, barber, value, and "Avaliar" when pending.
- **Assinatura**, **Fidelidade**, **Perfil** (nome, WhatsApp, e-mail, data de nascimento, consentimento de marketing, senha, "Excluir minha conta" — LGPD).

---

## Painel da plataforma `/plataforma` (super admin)
Organizations list (name, owner, city, Navalha plan, status, trial end, active professionals, appointments in 30 days, created at, last activity) with search/filters; detail page to change plan/status/trial end; lists of plan change requests and "Quero ser avisado" interests. Document in the README how to add the first platform admin via SQL.

---

## Landing page `/` (use this pt-BR copy; refine if needed, keep the tone direct and confident)
- **Header (sticky, blurred background, mobile hamburger):** logo "Navalha"; links Funcionalidades, Como funciona, Preços, Dúvidas; "Entrar"; button "Testar grátis".
- **Hero:** H1 "Agenda cheia, cadeira girando e caixa no controle." Subheadline: "O sistema completo para barbearias: agendamento online 24 horas, lembretes no WhatsApp, comanda, caixa, comissões automáticas e clube de assinatura. Pare de responder agendamento com a máquina na mão." CTAs: "Testar grátis por 14 dias" (→ `/cadastro`) and "Ver como funciona" (scroll). Microcopy: "Sem cartão de crédito. Sua página de agendamento no ar em 10 minutos." Visual: a composition built from real UI components (a phone frame with the booking slot picker, an agenda card with barber columns, and a commission statement card), not an image placeholder.
- **Problems** — title "Se a sua barbearia funciona no WhatsApp e no caderno, você já viveu isso:" — 5 cards: "Responder agendamento no meio do corte", "Cliente que marca e não aparece", "Comissão e vale calculados na mão no fim do mês", "Caixa que nunca bate", "Cliente que some e vai para a barbearia da esquina".
- **Features** — "Tudo o que a sua barbearia precisa, em um só lugar" — 10 cards: Agendamento online 24h; Agenda por barbeiro; Confirmação e lembretes no WhatsApp; Fila de chegada; Comanda e caixa; Comissões e vales automáticos; Clube de assinatura; Cartão fidelidade digital; Estoque de produtos; Ficha do cliente com fotos do corte; Relatórios e avaliações.
- **Highlight 1 — "Sua barbearia aberta para agendamentos 24 horas por dia":** an interactive mini booking demo (illustrative content from `marketing.ts`) + copy about the personal link for Instagram bio and WhatsApp.
- **Highlight 2 — "Qualquer barbeiro sabe exatamente como o cliente gosta":** Ficha do cliente card with preferences and before/after photos.
- **Highlight 3 — "Comissão sem discussão no fim do mês":** statement card showing services, products, vales and net amount.
- **Como funciona (3 steps):** "Cadastre seus serviços e sua equipe" → "Compartilhe seu link no Instagram e no WhatsApp" → "Atenda, receba e acompanhe tudo pelo celular".
- **Para quem é:** Barbeiro autônomo, Barbearia de bairro, Barbearia premium, Redes com várias unidades.
- **Preços** (read from `src/config/saasPlans.ts`, also used inside the app): **Solo** R$ 49,90/mês (1 profissional), **Barbearia** R$ 99,90/mês (até 6 profissionais) — highlighted "Mais escolhido", **Premium** R$ 179,90/mês (profissionais ilimitados, várias unidades, suporte prioritário). "Todos os planos incluem todas as funcionalidades e 14 dias grátis." Monthly/annual toggle (annual = 2 months free).
- **Dúvidas (accordion):** "Preciso de cartão de crédito para testar?", "Meus clientes precisam baixar algum aplicativo?" (no — it works in the browser and can be added to the home screen), "Como os clientes recebem a confirmação e os lembretes?", "Funciona para barbearia que atende por ordem de chegada?", "Consigo importar meus clientes?", "Como funciona o clube de assinatura?", "Os meus dados e os dos meus clientes estão seguros?" (LGPD), "Posso cancelar quando quiser?".
- **Final CTA** band in charcoal with the gold button. **Footer:** product links, Termos de uso, Política de privacidade, contato, "© {current year} Navalha".
- A `Testimonials` component fed by an **empty** array in `marketing.ts`; the section renders only when the array has items.

---

## `/termos` and `/privacidade`
Reasonable pt-BR template text for a SaaS under LGPD (the barbershop is the data controller; Navalha is the operator), with a visible note recommending review by a lawyer.

---

## Business rules for this part

- **Club:** monthly cycle anchored on the start date; charges generated idempotently; tolerance days → "Suspensa"; usage counter resets every cycle.
- **Loyalty:** a stamp per qualifying closed comanda (minimum amount); when stamps reach the required number, `rewards_available` +1 and stamps reset; stamps expire after the validity period.
- **Return radar:** expected return date = last visit + (client's average interval between visits if ≥ 3 visits, otherwise `default_return_days`). "Para retorno" = expected date between 7 days ago and 7 days ahead; "Sumido" = no visit for max(2 × average interval, 60 days).
- **Metric definitions:**
  - Faturamento = services + products of closed comandas (excluding tips) + paid club charges; tips are reported separately.
  - Ticket médio = (services + products of closed comandas) ÷ number of closed comandas.
  - Ocupação = booked minutes (excluding cancelled/no-show) ÷ available working minutes of barbers in the period.
  - Taxa de faltas = no-shows ÷ (completed + no-shows).
  - MRR = sum of the prices of active subscriptions.
  - Taxa de retorno = clients with a new visit within 45 days after a visit ÷ clients with visits in the period.
- **Navalha plan limits:** no limits during the trial; afterwards enforce the number of active professionals from `saasPlans.ts` with a friendly dialog "Você atingiu o limite de 1 profissional do plano Solo" + "Solicitar mudança de plano".
- All dates and times are computed in `America/Sao_Paulo`.

---

## Integrations — prepare for the future

**Prepare (interfaces and database fields, no fake UI):**
- `services/messaging/MessagingProvider` `{ send(to, body, meta): Promise<SendResult> }` with `WaMeLinkProvider` implemented; future official WhatsApp Cloud API / Z-API / Evolution API through an Edge Function `send-whatsapp` for automatic reminders.
- `services/email/EmailProvider` for future transactional e-mails (Resend/SMTP).
- `services/payments/PaymentProvider` `{ createCharge(), getStatus(), handleWebhook() }` with `ManualPixProvider` implemented; `provider`, `provider_payment_id`, `checkout_url` fields ready for Asaas/Mercado Pago (dynamic Pix, card-on-file recurring billing for the club, booking deposit "sinal" to reduce no-shows).
- `saas_subscriptions` provider fields ready for billing the barbershops themselves (Stripe/Asaas).
- `services/ai/` typed interfaces for future features (sugestão de horários vazios para campanhas, resumo do cliente, mensagens personalizadas, previsão de faltas). v1 uses rule-based insights only (return radar, no-show risk by history) — no LLM calls.
- Future: NFS-e (nota fiscal de serviço), Google Calendar sync for barbers, chair-rental model ("aluguel de cadeira"), multi-unit consolidated reports.
- `integration_settings` table + the Configurações › Integrações page with the "Quero ser avisado" pattern.
- Feature flags in `src/config/features.ts`; plan limits in `saasPlans.ts`.

---

## Demo data (`seed-demo-data` Edge Function)

Realistic pt-BR data inside the current barbershop, all dates **relative to today**, every row flagged `is_demo = true`, inserted in batches, removable with one click. While demo data exists show a dismissible banner: "Você está usando dados de demonstração. Remover dados de demonstração".
- **Team (staff without login):** Diego Santos — "Barbeiro master — degradê e navalhado" (comissão 50%), Matheus Lima — "Barba, pigmentação e platinado" (45%), Kauã Ferreira — "Barbeiro júnior" (40%), and Larissa Mendes — Recepção. Different working hours and lunch breaks, Tuesday to Saturday; one barber with time off next week.
- **Services:** the onboarding list plus Luzes (90 min, R$ 120,00), Relaxamento (40 min, R$ 60,00) and Barboterapia com toalha quente (40 min, R$ 45,00); Diego with a higher price override on the degradê.
- **Products (with cost, price and stock):** Pomada modeladora efeito matte (R$ 45,00), Pomada efeito brilho (R$ 42,00), Cera modeladora (R$ 38,00), Óleo para barba (R$ 39,00), Balm para barba (R$ 42,00), Shampoo para barba (R$ 35,00), Shampoo antiqueda (R$ 49,00), Pós-barba (R$ 32,00), Pente de madeira (R$ 25,00), Cerveja long neck (R$ 10,00), Refrigerante lata (R$ 6,00), Água mineral (R$ 4,00), Energético (R$ 12,00), Café expresso (R$ 5,00) — two with low stock and one out of stock; stock entries from suppliers.
- **150 clients** with varied Brazilian names (e.g., Carlos Souza, Rafael Oliveira, Lucas Almeida, Gabriel Pereira, Bruno Costa, Thiago Ribeiro, Felipe Martins, Gustavo Rocha, João Pedro Nunes, Vinícius Araújo, Leonardo Carvalho, Henrique Barbosa, Arthur Gomes, Enzo Fernandes, Paulo Henrique Dias…, plus some women and children), WhatsApp numbers using the DDD of the barbershop's WhatsApp (11 if unknown), birthdays spread so some fall this week, preferences filled for ~60% of them, sources mixed, 3 duplicates to test "Mesclar", 2 blocked for no-shows.
- **90 days of history:** ~900 completed appointments with realistic distribution (busier Friday/Saturday and evenings), ~6% no-shows, ~8% cancellations, 35% online bookings; matching closed comandas with payments (Pix 45%, crédito 25%, débito 20%, dinheiro 10%), products in ~25% of comandas, occasional tips and discounts.
- **Next 7 days:** ~60 appointments (about 70% occupancy), some confirmed, some unconfirmed for tomorrow; today: one appointment in service, one client arrived, two walk-ins in the queue (if the mode includes the queue), one open comanda.
- **Cash:** closed sessions for past working days (some with small differences), today's session open.
- **Club:** "Clube Corte" R$ 89,90 (cortes ilimitados, mínimo 7 dias entre usos), "Clube Corte + Barba" R$ 139,90, "Clube Barba" R$ 69,90 (4 barbas por ciclo); 28 subscribers (24 active, 3 pending/overdue, 1 cancelled) with 3 months of charges and usages.
- **Loyalty:** enabled (10 selos = 1 corte grátis), cards consistent with history, some redemptions.
- **Commissions:** last month paid (payouts + expense entries), current month pending, 4 vales.
- **Reviews:** ~120 reviews averaging about 4.7, a few low ratings with internal notes, about 20 marked as public.
- **Expenses (6 months):** Aluguel R$ 3.500,00, Energia, Água, Internet, Produtos (fornecedor), Marketing (Instagram), Contador.
- Waitlist entries, message logs, notifications for the admin, one subscription request from the booking page.

---

## Build order for Part 3
1. Clube de assinatura (`generate_subscription_charges`, `register_subscription_payment`) and Fidelidade — club coverage and loyalty are now active in checkout.
2. Comissões (vales, `create_commission_payout`) and Financeiro.
3. Comunicação (templates, reminders, campaigns, WhatsApp queue) and Avaliações.
4. Full dashboards for admin, reception and barber (`dashboard_metrics`, `clients_return_radar`), the Edge Function `daily-maintenance`, and Relatórios.
5. Configurações (all sections, including Integrações with "Quero ser avisado", Assinatura Navalha, and Dados e privacidade with `export-data`), Portal do cliente, Painel da plataforma.
6. Landing page and legal pages; demo data (`seed-demo-data`, `clear-demo-data`) — now also show "Explorar com dados de demonstração" in onboarding step 6.
7. Final QA pass of the whole product against the criteria below; fix everything that fails.

## Final acceptance criteria (whole product — verify before finishing)
- Every screen is in pt-BR with no English strings, uses BRL/date/time formats correctly, and works at 360px, 768px and 1440px.
- Sign-up → e-mail confirmation → onboarding → dashboard with checklist works; "Explorar com dados de demonstração" fills every module; "Remover dados de demonstração" removes all of it.
- On the booking page, a client books "Corte + Barba" with "Sem preferência"; the slot disappears for other clients; two simultaneous bookings for the same slot result in one success and one friendly conflict message.
- The client confirms, reschedules and cancels via `/a/:token`, respecting the deadline; staff receive notifications.
- Searching "joao" finds "João Pedro Nunes"; filters persist in the URL; empty and no-result states appear correctly.
- Closing a comanda with a subscriber's covered haircut + a product paid half Pix / half cash: totals, change, card fees, commissions, stock, club usage, loyalty stamp and dashboard metrics are all updated correctly; cancelling it reverses everything.
- The cash session closes with the correct expected values per payment method and shows differences.
- Commission payout for a barber deducts vales, marks entries as paid and creates an expense.
- The Pix "copia e cola" is valid (unit tests pass for the CRC).
- Club charges are not duplicated when generated twice; overdue beyond tolerance suspends benefits at checkout.
- The WhatsApp reminder queue opens the right pre-filled messages and logs them.
- A barber cannot access Caixa, Financeiro or other barbers' commissions (menu, route and database), and does not see client phones when the setting is off; a client cannot read any other client's data; users of barbershop A never see barbershop B's data (verify with RLS).
- Every destructive action asks for confirmation; every form validates; no button is without an action.
