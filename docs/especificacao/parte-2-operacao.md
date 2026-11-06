# NAVALHA — Build Specification · PART 2 of 3: Operation

This is Part 2 of the Navalha specification. Part 1 (already implemented) defined the non-negotiable rules, product, design system, roles and permissions, routes, the complete database schema, security/RLS and the reusable components. **Keep following all of Part 1**, especially: 100% of the UI in pt-BR (labels, toasts, validation, empty states), Brazilian formats, every button working, every list with search/filters/pagination/loading/empty/error states, confirmation before destructive or important actions, business rules enforced in the database, and the design tokens (never hard-coded colors). Use the existing tables; add a migration only if something is strictly missing.

Implement **only Part 2 now**: clients, agenda, walk-in queue, public booking/manage/review pages, products and stock, comandas with payments and Pix, and the cash register. Show each new module in the sidebars and in "+ Novo" as soon as it is complete, according to each role's permissions.

---

## Clientes
- **List:** avatar/initials, nome, WhatsApp (hidden per permission), última visita ("há 12 dias"), visitas, ticket médio, total gasto, barbeiro preferido, badges, tags. Accent-insensitive search (name, WhatsApp, e-mail; "joao" finds "João"), filters (barbeiro preferido, assinante, aniversariantes do mês, sem visita há X dias, para retorno, sumidos, com faltas, bloqueados, tags, origem), sorting, server-side pagination (25/page), filters synced to the URL, "Limpar filtros". Bulk actions: exportar CSV (admin), campanha no WhatsApp, adicionar tag.
- **Form:** nome*, WhatsApp* (unique per barbershop; on duplicate show "Já existe um cliente com este WhatsApp: Carlos Souza — Abrir cadastro"), e-mail, data de nascimento, CPF (optional, validated), gênero (optional), como conheceu (Instagram, Indicação, Google, Passou na frente, Outro), barbeiro preferido, tags, observações, marketing consent (LGPD).
- **Import** `/app/clientes/importar`: template download, CSV/XLSX upload, column mapping, preview with per-row errors, import valid rows, summary "142 clientes importados, 3 com erro" + downloadable error report.
- **Profile `/app/clientes/:id`:** header (name, badges, stats: visitas, total gasto, ticket médio, frequência média "a cada 18 dias", próxima visita prevista, faltas) and actions (Agendar, Abrir comanda, WhatsApp, Editar, ⋯: Bloquear/Desbloquear agendamento online, Mesclar com duplicado, Excluir / Anonimizar dados). Tabs:
  - **Ficha do corte:** structured preferences — Cabelo (máquina e altura nas laterais, tipo de degradê: baixo/médio/alto/navalhado, em cima: tesoura/máquina, risco/desenho, finalização e produto usado), Barba (estilo, contorno, navalha sim/não), Sensibilidades (pele sensível, alergias) — free notes, and a **photo gallery** (before/after, linked to an appointment, uploaded straight from the phone camera with `accept="image/*" capture`), plus "Último atendimento: Degradê navalhado com Diego em 02/10".
  - **Histórico:** appointments and comandas (date, barber, services, products, value, status, review).
  - **Clube e fidelidade:** subscription status, uses in the cycle, charges; loyalty stamps and redemptions.
  - **Avaliações**, **Linha do tempo** (notes, messages sent, status changes, merges) with "Adicionar anotação".
- **Merge duplicates:** choose the main record; all history moves to it.
- **Excluir:** soft delete with typed-name confirmation; for clients with history offer "Anonimizar dados (LGPD)".

---

## Agenda
- **Day view (default):** one column per barber working that day (on mobile: barber selector chips + single column), rows by the slot interval, current-time line, closed hours shaded, breaks/time off hatched with label. **Week view** per barber. Prev/next, "Hoje", date picker, filters (barbeiro, status, serviço).
- **Appointment block:** client name, services, time range, status color, icons (Crown = assinante, Sparkles = primeira visita, Cake = aniversário, StickyNote = nota interna, AlertTriangle = 2+ faltas anteriores).
- **Click on an empty slot → quick create sheet:** client (search, or quick inline create with name + WhatsApp), services, barber, time (pre-filled), duration auto-calculated, price shown, notes; after saving, "Enviar confirmação no WhatsApp".
- **Click on an appointment → side sheet:** details, client mini-Ficha, and status-dependent actions: Confirmar, Cliente chegou, Iniciar atendimento, Abrir comanda / Ir para a comanda, Reagendar, Marcar falta (confirmation; increments no-show count; optional "Enviar mensagem de falta"), Cancelar (reason), WhatsApp (confirmation/reminder templates), Copiar link de gerenciamento, Histórico de alterações.
- **Drag-and-drop** on desktop to move or resize, with confirmation and conflict checking; on mobile use the "Reagendar" dialog.
- **Bloquear horário:** barber, period, reason (Almoço, Folga, Compromisso, Outro), optional weekly recurrence.
- **Encaixe:** "Encontrar encaixe" shows the nearest free gaps for the chosen services across barbers; durations can be shortened manually by admin/reception. Overlaps are never allowed.
- **Lista de espera:** client, date, period (manhã/tarde/noite), services, preferred barber. When a cancellation frees a matching slot, reception gets a notification listing waitlist candidates with "Avisar no WhatsApp".

---

## Fila de chegada (walk-ins)
Available when the operation mode includes the queue. "Adicionar à fila": client (search, quick create or just a first name), services, preferred barber or "Qualquer barbeiro". The queue list shows order, waiting time so far and **estimated wait** (computed from barbers' current and upcoming appointments plus queue durations). Actions: Chamar (assigns a barber → creates an appointment starting now with status "Em atendimento"), Subir/Descer, Remover (reason: Desistiu). **TV mode** `/app/fila/painel`: full-screen, large typography, first names only + estimated time, auto-refresh via Realtime.

---

## Public booking pages

### Booking page `/b/:slug` (the most important public screen — make it beautiful and fast)
**Header:** cover photo, logo, barbershop name, average rating (computed from real reviews only; hidden if fewer than 5 reviews), address with a Google Maps link, "Aberto agora / Fechado" status from opening hours, WhatsApp and Instagram buttons. Sections: Serviços (by category, with price and duration), Equipe (barber cards with photo, specialties and "Próximo horário: hoje 15:30"), Clube de assinatura (if enabled and public), Avaliações (public reviews only), Localização e horários.

**Booking wizard** (progress indicator; on mobile a sticky bottom summary such as "Corte + Barba · 1h10 · R$ 75,00 — Continuar"):
1. **Serviços:** multi-select; shows total duration and price ("a partir de" when applicable).
2. **Profissional:** "Sem preferência" first, then barbers who perform all selected services (photo, specialties, next available time). Per-barber price/duration overrides are reflected.
3. **Data e horário:** horizontal date strip (up to the max advance setting; closed days disabled), slots grouped Manhã / Tarde / Noite. Empty day: "Nenhum horário disponível neste dia" + "Ver próximo dia disponível" + "Entrar na lista de espera".
4. **Seus dados:** nome*, WhatsApp*, e-mail (optional), observação, LGPD consent checkbox, optional marketing consent. Returning clients are recognized by WhatsApp server-side (show only "Que bom te ver de novo, Carlos!" — never reveal any other data).
5. **Confirmação:** summary, cancellation policy text, "Confirmar agendamento".

**Success screen:** "Agendamento confirmado!" with details; "Adicionar à agenda" (.ics download); "Gerenciar agendamento" (link `/a/:token` + copy button + "Salve este link para confirmar, reagendar ou cancelar"); "Falar com a barbearia no WhatsApp"; optional "Criar minha conta" (email + password) to see history and loyalty.

**Rules:** honeypot field; rate limit per IP and per phone; max future appointments per phone (setting, default 2); clients blocked for no-shows see "Para agendar, fale com a barbearia pelo WhatsApp." The booking is created by the Edge Function `public-booking`, which re-validates availability inside a transaction; the database exclusion constraint (created in Part 1) makes double booking impossible — on conflict return "Esse horário acabou de ser reservado. Escolha outro, por favor." Unknown slug or disabled online booking → friendly page with the barbershop WhatsApp (if any).

### Manage appointment `/a/:token`
Shows barbershop, services, barber, date/time, address. Buttons: "Confirmar presença", "Reagendar" (same slot picker, same rules), "Cancelar" (optional reason). After the cancellation deadline: "O prazo para cancelar ou reagendar online terminou. Fale com a barbearia." + WhatsApp. Completed appointments show "Avaliar atendimento". Tokens are long random strings, single-appointment scope, and expire 30 days after the appointment.

### Review `/avaliar/:token`
1–5 stars, quick tags (Pontualidade, Atendimento, Resultado do corte, Ambiente, Limpeza), optional comment. One review per appointment. After a 4–5 star review, if the barbershop configured a Google review URL: "Que tal deixar sua avaliação no Google também? Ajuda muito a barbearia!" button.

---

## Produtos e estoque
- **Produtos:** nome, categoria (Cabelo, Barba, Bebidas, Acessórios, Outros), marca, código/EAN, foto, custo, preço de venda, margem (auto), estoque atual (read-only, computed from movements), estoque mínimo, comissão % na venda, "Uso interno" flag (consumables like lâminas), ativo.
- **Estoque:** movement history (Entrada/compra with supplier and unit cost, Ajuste with reason, Venda — automatic, Uso interno, Perda/avaria); "Entrada de mercadoria" form with multiple items; low-stock list with "Gerar lista de compras" (CSV/print); **Inventário** (enter counted quantities → automatic adjustments). Stock can never go negative without an explicit admin confirmation.

---

## Comandas (orders / POS)
- **List:** "Abertas" (cards with client, barber, items, elapsed time, total) and "Histórico" (table with filters: período, barbeiro, cliente, status, forma de pagamento; totals footer).
- **Open a comanda** from an appointment (services and barber pre-filled), from the queue, for a walk-in, or as "Venda balcão" (products only, no client required).
- **Comanda screen** (two columns on desktop, stacked on mobile): client header with Assinante and fidelidade badges; items (type, name, barbeiro, quantidade, preço unitário, desconto, total); "Adicionar serviço" (catalog search + barber); "Adicionar produto" (search or barcode input, shows stock); **club coverage applied automatically** ("Coberto pelo Clube — 2 de 4 usos no ciclo") when the client has an active subscription covering that service; **loyalty redemption** ("Usar recompensa: corte grátis"); discount (R$ or %; reason required); tip (gorjeta) assigned to a barber; subtotal, descontos, gorjeta, total.
- **"Receber pagamento":** split across methods — Pix (shows the Pix QR code + copia e cola for the exact amount), Dinheiro (amount received → troco), Débito, Crédito (installments). The sum must equal the total (cash may exceed, generating change).
- **"Fechar comanda"** calls the transactional RPC `close_order` (see Business rules below). Then show the receipt (print-friendly, 80mm-friendly) with "Enviar recibo no WhatsApp" and "Enviar link de avaliação".
- **Cancel / reopen** a closed comanda: admin only, reason required; reverses payments, commissions, stock, loyalty stamps and club usage.

---

## Caixa
- **Abrir caixa:** opening amount (troco inicial).
- **Current session panel:** totals by payment method, number of comandas, tips, list of sangrias/suprimentos with reasons, expected cash in drawer.
- **Sangria** and **Suprimento** dialogs (amount + reason).
- **Fechar caixa:** enter the counted amount per method (at least cash); show differences (sobra/falta) in color; notes; confirmation; printable closing report.
- **History** of sessions with filters.
- Setting "Exigir caixa aberto para receber pagamentos" (default on): if closed, checkout shows "Abra o caixa para receber pagamentos" + "Abrir caixa". Notification if a session from a previous day is still open.

---

## Business rules for this part

- **Availability (`get_available_slots`):** for each eligible barber (active, accepts online booking, performs all selected services) and date: barber working intervals for that weekday ∩ barbershop opening hours − closed dates − time off/blocks − existing appointments (status not cancelled/no_show, plus buffer) − times earlier than now + minimum advance. Total duration = sum of service durations (using per-barber overrides). Candidate start times step by `slot_interval_min`. A slot is valid only if the whole duration fits. For "Sem preferência", return the union of times and assign the barber with the fewest appointments that day (tie → `sort_order`). Never offer dates beyond `max_advance_days`.
- **Appointment lifecycle:** scheduled → confirmed → arrived → in_progress → completed; or no_show / cancelled. Online cancellation/reschedule only until `cancel_deadline_hours` before start. Marking "Faltou" increments `no_show_count`; with ≥ `block_after_no_shows` no-shows in 90 days the client is blocked from online booking (admin can unblock).
- **Closing a comanda (`close_order`, one transaction):** validate cash session (if required) and permissions; recompute totals from items; validate payments sum (cash change allowed); compute card fees per payment method; allocate the order discount proportionally across items; create commission entries per item (service: base × barber/service %; product: base × product % or barber product %; subscription-covered service: fixed value or % of list price according to the setting; tip: 100% to the tip barber if enabled; base gross or net of proportional card fees according to the setting); create `stock_movements` of type sale; register club usage (respecting quantity per cycle, minimum days between uses and allowed weekdays); add loyalty stamps or redeem the reward; set the appointment to completed; update client stats (last_visit_at, visits_count, total_spent, avg_return_days); generate the review token.
- **Cash session:** expected per method = sum of payments of the session + suprimentos − sangrias (cash also includes the opening amount); difference = counted − expected.

Implement `close_order` completely, including the club-usage and loyalty logic exactly as described — it simply has no effect while there are no subscriptions and loyalty is disabled. The club and loyalty screens come in Part 3.

---

## Integrations implemented in this part

Implement whatever is still missing from this list (auth and invitation e-mails already exist from Part 1):

**Implement now:** Supabase Auth e-mails (pt-BR); invitation e-mails (Supabase invite) + shareable links; ViaCEP lookup; WhatsApp through `wa.me` deep links with message logging and the queue; in-app realtime notifications (Supabase Realtime on `notifications`, queue and agenda); **static Pix BR Code** (EMV "copia e cola" + QR) generated in `lib/pix/brcode.ts` from the barbershop's key, amount, beneficiary name (max 25 chars, uppercase, no accents), city (max 15 chars) and txid (max 25 alphanumeric chars, e.g., the comanda number), with CRC16-CCITT-FALSE (polynomial 0x1021, initial 0xFFFF) — include unit tests, and always also show the raw key with "Copiar chave Pix"; `.ics` calendar files; CSV/XLSX import and CSV export.

---

## Build order for Part 2
1. Clientes (list, form, import, profile with Ficha and photos, merge, delete/anonymize) with `merge_clients`.
2. Agenda (`get_available_slots`, `create_appointment`, `reschedule_appointment`, `update_appointment_status`, blocks, encaixe, waitlist, drag-and-drop) and Fila de chegada (`call_next_in_queue`, TV mode).
3. Public pages: `/b/:slug` (`get_public_booking_page`, Edge Function `public-booking`), `/a/:token` (`appointment-manage`), `/avaliar/:token` (`submit-review`). Now also show the booking link + QR code in onboarding step 6 and in the "Primeiros passos" checklist.
4. Produtos e estoque; Comandas (`open_order`, `close_order`, `cancel_order`, Pix BR Code); Caixa (`open_cash_session`, `register_cash_movement`, `close_cash_session`).

## Acceptance criteria for Part 2
- Booking page: a client books "Corte + Barba" with "Sem preferência"; the slot disappears for other clients; two simultaneous bookings for the same slot result in one success and one friendly conflict message.
- `/a/:token`: confirm, reschedule and cancel work and respect the deadline; staff receive in-app notifications.
- Agenda: create, move (drag-and-drop with conflict check), block time, mark no-show (with online-booking block after N no-shows), waitlist notification after a cancellation; the queue shows estimated waits and "Chamar" creates the appointment.
- Searching "joao" finds "João Pedro Nunes"; filters persist in the URL; import produces an error report; merging keeps all history.
- Closing a comanda with a service + a product paid half Pix / half cash: totals, change, card fees, commission entries, stock movement and client stats are correct; cancelling the comanda reverses everything.
- The cash session closes with the correct expected values per payment method and shows differences; with "Exigir caixa aberto" on, checkout asks to open the cash register first.
- The Pix "copia e cola" is valid (CRC unit tests pass).
- A barber cannot access Caixa and does not see client phones when the setting is off.

When Part 2 is complete, reply with a short summary of what was built. Part 3 will follow in the next message.
