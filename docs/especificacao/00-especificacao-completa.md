# NAVALHA — Complete Build Specification (for Lovable)

You are going to build the first complete, production-ready version of **Navalha**, a multi-tenant SaaS for barbershops in Brazil. Read the entire specification before writing any code and follow it precisely. Where a detail is not specified, make the decision a senior product designer specialized in barbershop software would make, always consistent with the rest of this document.

---

## 0. Non-negotiable rules

1. **Language.** This prompt is written in English, but **100% of the user-facing product must be in Brazilian Portuguese (pt-BR)**: page titles, menus, buttons, labels, placeholders, tooltips, toasts, validation and error messages, empty states, emails, notifications, help texts, legal pages, the 404 page, date pickers, charts, receipts and **all demo data**. No English may ever appear to end users (including library defaults such as "No results", "Loading…", "Submit", "Next"). Code, file names, database identifiers and enum values stay in English and are mapped to pt-BR labels in `src/lib/i18n/pt-BR.ts`. Set `<html lang="pt-BR">`, pt-BR meta title/description and Open Graph tags.
2. **Brazilian formats everywhere:** dates `dd/MM/yyyy`, 24h times (`14:30`), currency `R$ 1.234,56` via `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`, week starts on Monday, timezone `America/Sao_Paulo`, phones `(11) 98765-4321`, CPF `000.000.000-00`, CNPJ `00.000.000/0000-00`, CEP `00000-000`. Use `date-fns` with the `ptBR` locale.
3. **Everything must work.** No button without an action, no placeholder pages, no lorem ipsum, no hard-coded business data inside components — all app data comes from the database. (Only the marketing landing page may use illustrative sample content, and it must live in `src/config/marketing.ts`.) Features planned for later are either hidden or use the **"Quero ser avisado"** pattern (§13), which really saves the user's interest in the database.
4. **Every list** has search, filters, sorting, pagination, a loading skeleton, an empty state and an error state with "Tentar novamente". **Every form** uses zod + react-hook-form with inline errors, a disabled/loading submit button, success and error toasts, and an unsaved-changes guard. **Every destructive or important action** opens a confirmation dialog that explains the consequence.
5. **Security first:** Row Level Security on every table; roles are never stored on the profile table and never trusted from the client; no service-role key in the frontend; business rules enforced in the database (RPCs/constraints), not only in the UI.
6. **Mobile-first and responsive:** flawless at 360px, tablet and desktop. Barbers use the app on their phones between clients, the reception uses a tablet or desktop, and clients book from their phones.
7. **No fabricated social proof:** do not invent testimonials, customer logos, ratings or statistics on the marketing site.

### Glossary (use these pt-BR terms consistently across the whole product)
Barbearia (tenant), Barbeiro / Profissional, Recepção, Cliente, Serviço, Agendamento, Agenda, Encaixe, Fila de chegada, Lista de espera, Comanda, Caixa, Sangria, Suprimento, Comissão, Vale (cash advance to a barber), Gorjeta, Clube de assinatura / Assinante, Cartão fidelidade / Selo, Ficha do cliente, Avaliação, Falta (no-show), Produto, Estoque, Despesa.

---

## 1. Product

- **Name:** Navalha
- **Tagline (pt-BR):** "Agenda cheia, cadeira girando e caixa no controle."
- **Audience:** Brazilian barbershops with 1 to 15 professionals — from the solo barber to multi-chair and multi-unit shops — their owners/managers, receptionists, barbers, and their clients.
- **Problem:** Most barbershops run on WhatsApp, a paper notebook and a cash drawer. As a result:
  - barbers stop mid-haircut to answer booking messages, and messages sent after hours become lost bookings;
  - clients book and don't show up, leaving empty chairs and lost revenue;
  - double bookings and a messy walk-in order;
  - commissions and cash advances ("vales") are calculated by hand at month-end, causing errors and distrust;
  - the cash register never balances, and nobody knows the real profit after card fees, commissions and product costs;
  - products (pomadas, óleos, bebidas) run out without warning;
  - clients disappear to the shop around the corner because nobody reminds them it's time to come back;
  - the popular subscription club ("clube de assinatura") is tracked on a spreadsheet.
- **Objective:** In one place the barbershop can receive online bookings 24/7 on its own booking page, manage each barber's agenda and the walk-in queue, send WhatsApp confirmations and reminders with one tap, open comandas and check out services and products, run the cash register, calculate commissions automatically and pay barbers net of advances, sell and control a subscription club, reward loyalty, control product stock, record client preferences and haircut photos, and see revenue, occupancy, no-show and retention metrics. Clients get a beautiful booking page and a simple portal.
- **Differentiators (make them shine in the UI and on the landing page):**
  1. **Booking page with real availability per barber**, plus self-service links for the client to confirm, reschedule or cancel — reduces no-shows without needing the WhatsApp API.
  2. **"Ficha do cliente"**: structured haircut preferences ("máquina 1 na lateral, degradê navalhado, tesoura em cima") and before/after photos, so any barber in the house delivers the same cut.
  3. **Automatic commissions** with vales and a transparent statement per barber.
  4. **Subscription club and digital loyalty card** integrated into checkout.
  5. **"Radar de retorno"**: who is due to come back and who has disappeared, with ready-made WhatsApp messages.

---

## 2. Tech stack & architecture

- React + TypeScript + Vite, Tailwind CSS, shadcn/ui, lucide-react icons, React Router, TanStack Query, react-hook-form + zod, date-fns (ptBR), Recharts, sonner (toasts), cmdk (command palette), @dnd-kit (agenda drag-and-drop), `qrcode` (Pix and booking-link QR codes), papaparse + SheetJS/xlsx (imports), JSZip (data export).
- Backend: **Lovable Cloud (Supabase)** — Postgres, Auth (email + password), Storage, Realtime, Edge Functions, RLS. Enable the extensions `unaccent` and `btree_gist`.
- **Multi-tenant:** every business table has `organization_id`. A user can belong to several barbershops (organization switcher; also used for multiple units).
- Folder structure:
```
src/
  components/ui/          shadcn primitives
  components/common/      shared building blocks (§15)
  components/layout/      AppShell, Sidebar, Topbar, ClientShell, PublicLayout, BookingLayout
  features/<module>/      components, hooks (queries/mutations), schemas (zod), types
  lib/                    supabase client, format.ts, validators (cpf, cnpj, phone), permissions.ts, i18n/pt-BR.ts, pix/brcode.ts
  services/               messaging/, payments/, email/, ai/ — provider interfaces (§13)
  config/                 saasPlans.ts, features.ts, marketing.ts
  pages/                  route components (thin; compose features)
supabase/migrations, supabase/functions
```
- All data access goes through typed hooks in `features/*/hooks` (no Supabase queries inside page JSX). Query keys are organized per module; mutations invalidate the right keys; use optimistic updates for agenda status changes.
- Money is stored as integer cents (`*_cents`). Timestamps as `timestamptz`. Soft delete (`deleted_at`) for clients, staff, services, products.
- PWA manifest and icons for the staff app and the client portal ("Adicionar à tela inicial").

---

## 3. Design system

**Visual direction:** "classic barbershop meets modern fintech" — charcoal, warm gold and cream, generous whitespace, crisp cards, confident typography. Premium, never kitsch (no barber-pole stripes inside the app; a subtle detail is acceptable on the landing page). Light theme by default; dark theme supported as a user preference (Claro / Escuro / Sistema).

**Colors** — define as HSL CSS variables in `index.css` and map them in `tailwind.config`; never hard-code hex values in components.

| Token | Light | Dark | Usage |
|---|---|---|---|
| `--primary` (Dourado) | `#D4A64A` | `#D4A64A` | primary buttons and key highlights — **text on primary is always `#18181B`** (dark text on gold) |
| `--primary-hover` | `#C29338` | `#E0B65E` | hover/pressed |
| `--accent-text` (Bronze) | `#8A6420` | `#E0B65E` | links, active text, small highlights on light backgrounds |
| `--primary-soft` | `#F7EFDC` | `#2A2112` | icon circles, selected rows, soft badges |
| `--sidebar` (Carvão) | `#18181B` | `#0F0F10` | sidebar background; items `#E4E4E7`; active item: gold left bar + `#27272A` background + gold icon |
| `--background` (Creme) | `#FAF7F2` | `#0F0F10` | app background |
| `--card` | `#FFFFFF` | `#1A1A1C` | cards, tables, dialogs |
| `--border` | `#E8E2D9` | `#2A2A2E` | borders/dividers |
| `--foreground` | `#18181B` | `#FAFAF9` | main text |
| `--muted-foreground` | `#5C5650` | `#A8A29E` | secondary text |
| `--success` | `#15803D` | `#22C55E` | concluído, pago, caixa aberto |
| `--warning` | `#B45309` | `#F59E0B` | pendente, estoque baixo |
| `--destructive` | `#B91C1C` | `#EF4444` | faltou, atrasado, excluir |
| `--info` | `#1D4ED8` | `#60A5FA` | confirmado, informações |

Charts: gold (main series), charcoal/zinc (secondary), teal `#0F766E` (third). Use gold sparingly: one primary action per screen; everything else neutral. Ensure WCAG AA contrast everywhere.

**Typography:** "DM Serif Display" for marketing headlines and booking-page headings only; "Inter" for everything else (400/500/600/700). Scale: page title 24–28px, section title 18–20px, body 14–16px, small 12–13px. Use `tabular-nums` for prices, times and numbers.

**Shape & spacing:** card radius 14px, inputs/buttons 10px, badges/avatars fully rounded. 8px spacing grid, card padding 20–24px, subtle shadow only on raised/hovered elements.

**Icons (lucide, 18–20px, stroke 1.75; always the same icon for the same concept):** LayoutDashboard = Início, CalendarDays = Agenda, ListOrdered = Fila de chegada, Receipt = Comandas, Wallet = Caixa, Users = Clientes, Crown = Clube de assinatura, Stamp = Fidelidade, Star = Avaliações, Scissors = Serviços, Package = Produtos e estoque, Percent = Comissões, Landmark = Financeiro, MessageCircle = Comunicação, BarChart3 = Relatórios, UserCog = Equipe, Settings = Configurações.

**Status badges (identical everywhere, labels from the i18n map):**
- Agendamento: Agendado (slate), Confirmado (blue), Cliente chegou (violet), Em atendimento (gold), Concluído (green), Faltou (red), Cancelado (gray).
- Comanda: Aberta (gold), Fechada (green), Cancelada (gray).
- Assinatura: Ativa (green), Pendente (amber), Suspensa (red), Pausada (slate), Cancelada (gray).
- Cobrança/despesa: Pendente (amber), Paga (green), Atrasada (red), Cancelada (gray).
- Estoque: Normal, Baixo (amber), Esgotado (red).
- Cliente: Assinante (Crown icon, gold), Primeira visita, Para retorno, Sumido, Bloqueado.
- Each barber has a configurable calendar color.

**Layout:**
- **Staff app:** left sidebar (260px; collapsible to 72px icons on desktop; off-canvas drawer on mobile); topbar with page title/breadcrumb, global search (Ctrl/⌘+K command palette for clients, appointments, comandas, products and pages), "+ Novo" quick-create menu, **caixa status pill** ("Caixa aberto" green / "Caixa fechado" gray, clickable), notifications bell with unread count, user menu.
- **Booking page & client portal:** mobile-app feel, branded with the barbershop's logo, cover photo and accent color; bottom navigation on mobile in the portal (Início, Agendar, Histórico, Perfil).
- **Page pattern:** `PageHeader` (title, description, primary action, secondary actions) → filter bar → content. Tables become stacked cards on mobile. Long forms get a sticky bottom action bar on mobile. Touch targets ≥ 44px.

**States:** skeleton loaders shaped like the final content (no full-page spinners); empty states with a lucide icon in a soft gold circle + helpful title + one sentence + CTA (e.g., "Nenhum cliente cadastrado ainda" / "Cadastre seu primeiro cliente ou importe sua lista." / "Cadastrar cliente" · "Importar planilha"); "no results" state with "Limpar filtros"; error boundary page "Algo deu errado" with "Tentar novamente"; 404 "Página não encontrada" with a link to Início; offline toast "Você está sem conexão".

**Accessibility:** visible focus rings, labels on every input, aria-labels on icon buttons, keyboard navigation in dialogs and menus, `prefers-reduced-motion` respected.

---

## 4. Roles & permissions

Per-organization roles (table `memberships`, enum `app_role`): `admin`, `receptionist`, `barber`, `client`. Flag `is_owner` on the admin who created the barbershop. Platform super admins live in `platform_admins`. UI names: **Administrador**, **Recepção**, **Barbeiro**, **Cliente**.

| Area | Administrador | Recepção | Barbeiro | Cliente |
|---|---|---|---|---|
| Início | Full (operational + financial) | Operational day view | "Meu dia" (own agenda, next client, own numbers) | Portal home |
| Agenda | All barbers, full CRUD, blocks | All barbers, full CRUD, blocks | Own agenda: create/edit/move own appointments, update status, block own time (if allowed) | Book/confirm/reschedule/cancel own via booking page/portal |
| Fila de chegada | Full | Full | View; call next client for themself | — |
| Comandas | Full, cancel/reopen | Open, edit, receive payment, close | Open and add items to own comandas; receive payment only if allowed by setting | — |
| Caixa | Full | Open, sangria/suprimento, close | No access | — |
| Clientes | Full, export, import, merge, delete/anonymize | Create, view, edit; no export/delete | View list and Ficha, edit preferences/photos; phone/WhatsApp hidden unless allowed by setting | Own profile |
| Serviços / Produtos / Estoque | Full | View; register stock entries | View | View services on booking page |
| Clube de assinatura | Full (plans, subscribers, charges) | Sell, register payments | See client's club status | Own subscription |
| Fidelidade | Configure + view | Redeem | View client's card | Own card |
| Avaliações | All | View | Own reviews | Submit own |
| Comissões | Full, vales, payouts | No access | Own statement only | — |
| Financeiro | Full | No access | No access | — |
| Comunicação | Full | Send reminders/messages, use templates | Send templates to own clients (if phone visible) | — |
| Relatórios | All | Daily operations only | Own performance only | — |
| Equipe | Invite, edit, roles, hours, deactivate | View | View own profile, hours and time off | — |
| Configurações | All | Personal profile | Personal profile | Personal profile |

**Permission toggles** (Configurações › Equipe e permissões): "Barbeiros podem ver telefone e WhatsApp dos clientes" (default **off** — protects the client base), "Barbeiros podem receber pagamentos e fechar comandas" (default off), "Barbeiros podem bloquear horários na própria agenda" (default on), "Barbeiros podem ver o faturamento total da barbearia" (default off).

**Owner-only:** delete the barbershop, transfer ownership, manage the Navalha subscription.

Enforce permissions in three layers: (1) hide menu items and buttons via `usePermissions()`; (2) route guards that redirect with the toast "Você não tem permissão para acessar esta página."; (3) RLS and RPC checks in the database — the real enforcement.

**"Visualizar como"** (admin user menu): preview the app as Recepção, as a specific barber, or the client portal of a specific client, with a banner "Você está visualizando como Matheus Lima (Barbeiro) — Sair da visualização". It is read-only and uses the admin's own access.

---

## 5. Routes & navigation

**Public:** `/` (landing), `/entrar`, `/cadastro`, `/recuperar-senha`, `/redefinir-senha`, `/convite/:token`, `/b/:slug` (barbershop booking page), `/a/:token` (manage an appointment), `/avaliar/:token` (review), `/termos`, `/privacidade`.

**Staff app:** `/app` (Início), `/app/agenda`, `/app/fila`, `/app/fila/painel` (TV mode), `/app/comandas`, `/app/comandas/:id`, `/app/caixa`, `/app/clientes`, `/app/clientes/novo`, `/app/clientes/importar`, `/app/clientes/:id`, `/app/clube`, `/app/fidelidade`, `/app/avaliacoes`, `/app/servicos`, `/app/produtos`, `/app/estoque`, `/app/comissoes`, `/app/financeiro`, `/app/comunicacao`, `/app/relatorios`, `/app/equipe`, `/app/equipe/:id`, `/app/notificacoes`, `/app/configuracoes/*`, `/app/onboarding`.

**Client portal:** `/cliente`, `/cliente/agendar`, `/cliente/historico`, `/cliente/assinatura`, `/cliente/fidelidade`, `/cliente/perfil`.

**Platform:** `/plataforma` (super admin only).

After login, redirect by role: admin/receptionist/barber → `/app` (or `/app/onboarding` if onboarding is incomplete); client → `/cliente`. Unauthenticated access to a private route → `/entrar?redirect=…`.

**Admin sidebar (grouped):**
- **Operação:** Início, Agenda, Fila de chegada, Comandas (badge: open count), Caixa
- **Clientes:** Clientes, Clube de assinatura, Fidelidade, Avaliações
- **Catálogo:** Serviços, Produtos e estoque (badge: low-stock count)
- **Gestão:** Comissões, Financeiro, Comunicação, Relatórios
- **Barbearia:** Equipe, Configurações
- **Footer:** barbershop switcher (logo + name), trial/plan indicator, user card (avatar, name, role), "Sair".

**Recepção sidebar:** Início, Agenda, Fila de chegada, Comandas, Caixa, Clientes, Clube de assinatura, Fidelidade, Produtos e estoque, Comunicação.
**Barbeiro sidebar:** Meu dia, Minha agenda, Fila de chegada, Minhas comandas, Clientes, Minhas comissões, Minhas avaliações.

**"+ Novo" menu:** Agendamento, Encaixe na fila, Comanda, Venda de produto, Cliente, Despesa (only items the role is allowed to use).

---

## 6. Public pages

### 6.1 Landing page `/` (use this pt-BR copy; refine if needed, keep the tone direct and confident)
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

### 6.2 Auth pages
Split layout (form + charcoal brand panel with 3 benefits).
- `/cadastro`: nome completo, nome da barbearia, e-mail, WhatsApp, senha (min. 8 characters with letters and numbers, strength meter), confirmar senha, required checkbox "Li e aceito os Termos de uso e a Política de privacidade". After submit: "Enviamos um link de confirmação para o seu e-mail" with "Reenviar e-mail" (60s cooldown).
- `/entrar`: e-mail, senha (show/hide), "Esqueci minha senha". Translate auth errors: "E-mail ou senha incorretos.", "Confirme seu e-mail antes de entrar.", "Muitas tentativas. Aguarde alguns minutos e tente novamente."
- `/recuperar-senha`: always the neutral message "Se este e-mail estiver cadastrado, você receberá um link para redefinir sua senha."
- `/redefinir-senha`: new password + confirmation → success → login.
- `/convite/:token`: shows the barbershop logo/name and role ("Você foi convidado para a equipe da Barbearia X como Barbeiro"); create a password or log in; accept → membership created and staff record linked; expired/invalid states.
- Auth email templates in pt-BR (if the platform allows customization).

### 6.3 Booking page `/b/:slug` (the most important public screen — make it beautiful and fast)
**Header:** cover photo, logo, barbershop name, average rating (computed from real reviews only; hidden if fewer than 5 reviews), address with a Google Maps link, "Aberto agora / Fechado" status from opening hours, WhatsApp and Instagram buttons. Sections: Serviços (by category, with price and duration), Equipe (barber cards with photo, specialties and "Próximo horário: hoje 15:30"), Clube de assinatura (if enabled and public), Avaliações (public reviews only), Localização e horários.

**Booking wizard** (progress indicator; on mobile a sticky bottom summary such as "Corte + Barba · 1h10 · R$ 75,00 — Continuar"):
1. **Serviços:** multi-select; shows total duration and price ("a partir de" when applicable).
2. **Profissional:** "Sem preferência" first, then barbers who perform all selected services (photo, specialties, next available time). Per-barber price/duration overrides are reflected.
3. **Data e horário:** horizontal date strip (up to the max advance setting; closed days disabled), slots grouped Manhã / Tarde / Noite. Empty day: "Nenhum horário disponível neste dia" + "Ver próximo dia disponível" + "Entrar na lista de espera".
4. **Seus dados:** nome*, WhatsApp*, e-mail (optional), observação, LGPD consent checkbox, optional marketing consent. Returning clients are recognized by WhatsApp server-side (show only "Que bom te ver de novo, Carlos!" — never reveal any other data).
5. **Confirmação:** summary, cancellation policy text, "Confirmar agendamento".

**Success screen:** "Agendamento confirmado!" with details; "Adicionar à agenda" (.ics download); "Gerenciar agendamento" (link `/a/:token` + copy button + "Salve este link para confirmar, reagendar ou cancelar"); "Falar com a barbearia no WhatsApp"; optional "Criar minha conta" (email + password) to see history and loyalty.

**Rules:** honeypot field; rate limit per IP and per phone; max future appointments per phone (setting, default 2); clients blocked for no-shows see "Para agendar, fale com a barbearia pelo WhatsApp." The booking is created by the Edge Function `public-booking`, which re-validates availability inside a transaction; the database exclusion constraint (§10) makes double booking impossible — on conflict return "Esse horário acabou de ser reservado. Escolha outro, por favor." Unknown slug or disabled online booking → friendly page with the barbershop WhatsApp (if any).

### 6.4 Manage appointment `/a/:token`
Shows barbershop, services, barber, date/time, address. Buttons: "Confirmar presença", "Reagendar" (same slot picker, same rules), "Cancelar" (optional reason). After the cancellation deadline: "O prazo para cancelar ou reagendar online terminou. Fale com a barbearia." + WhatsApp. Completed appointments show "Avaliar atendimento". Tokens are long random strings, single-appointment scope, and expire 30 days after the appointment.

### 6.5 Review `/avaliar/:token`
1–5 stars, quick tags (Pontualidade, Atendimento, Resultado do corte, Ambiente, Limpeza), optional comment. One review per appointment. After a 4–5 star review, if the barbershop configured a Google review URL: "Que tal deixar sua avaliação no Google também? Ajuda muito a barbearia!" button.

### 6.6 `/termos` and `/privacidade`
Reasonable pt-BR template text for a SaaS under LGPD (the barbershop is the data controller; Navalha is the operator), with a visible note recommending review by a lawyer.

---

## 7. Onboarding

### 7.1 Owner wizard `/app/onboarding`
Full-screen wizard with a progress bar, "Voltar" / "Continuar", and "Pular por enquanto" on optional steps. Each step saves to the database (`organizations.onboarding_step`) so the user can leave and resume.
1. **Sua barbearia:** nome*, WhatsApp*, CEP with address autofill (ViaCEP; fails gracefully to manual entry), cidade/UF*, booking link (slug auto-generated from the name, editable, live availability check, showing `{window.location.origin}/b/{slug}`), logo (optional).
2. **Horário de funcionamento:** per weekday open/closed and intervals (default Ter–Sex 09:00–20:00, Sáb 08:00–18:00, Dom e Seg fechado — editable). Mode of operation: "Somente agendamento", "Somente ordem de chegada" or "Agendamento + fila de chegada".
3. **Serviços:** pre-filled, editable list (name, duration, price, on/off): Corte masculino (40 min, R$ 45,00), Corte degradê/navalhado (45 min, R$ 50,00), Barba (30 min, R$ 35,00), Corte + Barba (70 min, R$ 75,00), Pezinho/acabamento (15 min, R$ 15,00), Sobrancelha (10 min, R$ 15,00), Corte infantil (30 min, R$ 40,00), Pigmentação de barba (20 min, R$ 30,00), Hidratação (20 min, R$ 35,00), Platinado (120 min, R$ 160,00).
4. **Equipe:** "Eu também atendo como barbeiro" toggle (creates the owner's staff profile); add barbers (nome, e-mail optional for invite, comissão %, color). Working hours copied from the shop hours (editable later).
5. **Pagamentos:** accepted methods with typical card fees pre-filled (Pix 0%, Dinheiro 0%, Débito 1,99%, Crédito à vista 3,49% — editable), Pix key (type + key + beneficiary name + city).
6. **Tudo pronto!** Show the booking link with "Copiar link", QR code download ("Imprima e deixe no balcão"), and two cards: "Começar do zero" or "Explorar com dados de demonstração" (calls `seed-demo-data`). Then go to the dashboard.

Creating an account runs a single transactional RPC `create_organization(...)` that creates: organization, admin membership (owner), `organization_settings` with defaults, default service categories, payment methods, message templates, loyalty settings (disabled), and the Navalha trial subscription (14 days).

**"Primeiros passos" checklist card** on the dashboard (dismissible; each item auto-completes from real data and links to the right place): Cadastrar serviços e preços; Configurar horários da equipe; Compartilhar seu link de agendamento; Abrir o caixa; Registrar o primeiro atendimento; Configurar o clube de assinatura (opcional); Convidar a equipe.

### 7.2 Invited staff first access
Set password, profile photo; barbers confirm their working hours and services.

### 7.3 Client account (optional)
Created from the booking success screen or `/entrar`. Linked to the client record by verified e-mail or by WhatsApp + the appointment token. A client of several barbershops that use Navalha gets a barbershop switcher in the portal.

---

## 8. Modules

### 8.1 Início (dashboard)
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

### 8.2 Agenda
- **Day view (default):** one column per barber working that day (on mobile: barber selector chips + single column), rows by the slot interval, current-time line, closed hours shaded, breaks/time off hatched with label. **Week view** per barber. Prev/next, "Hoje", date picker, filters (barbeiro, status, serviço).
- **Appointment block:** client name, services, time range, status color, icons (Crown = assinante, Sparkles = primeira visita, Cake = aniversário, StickyNote = nota interna, AlertTriangle = 2+ faltas anteriores).
- **Click on an empty slot → quick create sheet:** client (search, or quick inline create with name + WhatsApp), services, barber, time (pre-filled), duration auto-calculated, price shown, notes; after saving, "Enviar confirmação no WhatsApp".
- **Click on an appointment → side sheet:** details, client mini-Ficha, and status-dependent actions: Confirmar, Cliente chegou, Iniciar atendimento, Abrir comanda / Ir para a comanda, Reagendar, Marcar falta (confirmation; increments no-show count; optional "Enviar mensagem de falta"), Cancelar (reason), WhatsApp (confirmation/reminder templates), Copiar link de gerenciamento, Histórico de alterações.
- **Drag-and-drop** on desktop to move or resize, with confirmation and conflict checking; on mobile use the "Reagendar" dialog.
- **Bloquear horário:** barber, period, reason (Almoço, Folga, Compromisso, Outro), optional weekly recurrence.
- **Encaixe:** "Encontrar encaixe" shows the nearest free gaps for the chosen services across barbers; durations can be shortened manually by admin/reception. Overlaps are never allowed.
- **Lista de espera:** client, date, period (manhã/tarde/noite), services, preferred barber. When a cancellation frees a matching slot, reception gets a notification listing waitlist candidates with "Avisar no WhatsApp".

### 8.3 Fila de chegada (walk-ins)
Available when the operation mode includes the queue. "Adicionar à fila": client (search, quick create or just a first name), services, preferred barber or "Qualquer barbeiro". The queue list shows order, waiting time so far and **estimated wait** (computed from barbers' current and upcoming appointments plus queue durations). Actions: Chamar (assigns a barber → creates an appointment starting now with status "Em atendimento"), Subir/Descer, Remover (reason: Desistiu). **TV mode** `/app/fila/painel`: full-screen, large typography, first names only + estimated time, auto-refresh via Realtime.

### 8.4 Comandas (orders / POS)
- **List:** "Abertas" (cards with client, barber, items, elapsed time, total) and "Histórico" (table with filters: período, barbeiro, cliente, status, forma de pagamento; totals footer).
- **Open a comanda** from an appointment (services and barber pre-filled), from the queue, for a walk-in, or as "Venda balcão" (products only, no client required).
- **Comanda screen** (two columns on desktop, stacked on mobile): client header with Assinante and fidelidade badges; items (type, name, barbeiro, quantidade, preço unitário, desconto, total); "Adicionar serviço" (catalog search + barber); "Adicionar produto" (search or barcode input, shows stock); **club coverage applied automatically** ("Coberto pelo Clube — 2 de 4 usos no ciclo") when the client has an active subscription covering that service; **loyalty redemption** ("Usar recompensa: corte grátis"); discount (R$ or %; reason required); tip (gorjeta) assigned to a barber; subtotal, descontos, gorjeta, total.
- **"Receber pagamento":** split across methods — Pix (shows the Pix QR code + copia e cola for the exact amount), Dinheiro (amount received → troco), Débito, Crédito (installments). The sum must equal the total (cash may exceed, generating change).
- **"Fechar comanda"** calls the transactional RPC `close_order` (§10/§11). Then show the receipt (print-friendly, 80mm-friendly) with "Enviar recibo no WhatsApp" and "Enviar link de avaliação".
- **Cancel / reopen** a closed comanda: admin only, reason required; reverses payments, commissions, stock, loyalty stamps and club usage.

### 8.5 Caixa
- **Abrir caixa:** opening amount (troco inicial).
- **Current session panel:** totals by payment method, number of comandas, tips, list of sangrias/suprimentos with reasons, expected cash in drawer.
- **Sangria** and **Suprimento** dialogs (amount + reason).
- **Fechar caixa:** enter the counted amount per method (at least cash); show differences (sobra/falta) in color; notes; confirmation; printable closing report.
- **History** of sessions with filters.
- Setting "Exigir caixa aberto para receber pagamentos" (default on): if closed, checkout shows "Abra o caixa para receber pagamentos" + "Abrir caixa". Notification if a session from a previous day is still open.

### 8.6 Clientes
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

### 8.7 Serviços
Categories (Cabelo, Barba, Combos, Química e coloração, Sobrancelha, Tratamentos, Infantil — editable). Service form: nome, categoria, descrição (shown on the booking page), duração (min), preço, "a partir de" flag, comissão % (empty = barber default), disponível para agendamento online, barbeiros que realizam (with optional price/duration override per barber — e.g., the master barber charges more), foto, ativo, ordem (up/down). A service in use cannot be deleted — offer "Desativar".

### 8.8 Produtos e estoque
- **Produtos:** nome, categoria (Cabelo, Barba, Bebidas, Acessórios, Outros), marca, código/EAN, foto, custo, preço de venda, margem (auto), estoque atual (read-only, computed from movements), estoque mínimo, comissão % na venda, "Uso interno" flag (consumables like lâminas), ativo.
- **Estoque:** movement history (Entrada/compra with supplier and unit cost, Ajuste with reason, Venda — automatic, Uso interno, Perda/avaria); "Entrada de mercadoria" form with multiple items; low-stock list with "Gerar lista de compras" (CSV/print); **Inventário** (enter counted quantities → automatic adjustments). Stock can never go negative without an explicit admin confirmation.

### 8.9 Clube de assinatura
- **Planos:** nome, descrição, preço mensal, serviços incluídos with quantity per cycle (or "Ilimitado"), intervalo mínimo entre usos (dias, e.g., 7), dias permitidos (optional, e.g., "Somente terça a quinta" for cheaper plans), barbeiros participantes, ativo, mostrar na página de agendamento.
- **Assinantes:** cliente, plano, status, início, próximo vencimento, usos no ciclo, valor; filters; actions: Nova assinatura (client + plan + start date + due day), Registrar pagamento, Pausar, Trocar plano, Cancelar (reason).
- **Cobranças:** generated per cycle by `generate_subscription_charges` (idempotent; also run by the maintenance job), each with a Pix QR/copia e cola and a WhatsApp reminder; statuses Pendente / Paga / Atrasada. After the tolerance days (default 5) the subscription becomes "Suspensa" and the benefits are blocked at checkout until payment.
- **Metrics ("Saúde do clube"):** assinantes ativos, MRR, churn, uso médio por assinante, receita do clube × valor dos serviços consumidos.
- The booking page shows public plans with "Quero assinar" → creates a `subscription_requests` record and notifies the reception (no fake online payment).

### 8.10 Fidelidade
Settings: ativar cartão fidelidade; selos necessários (default 10); what earns a stamp (any completed visit with a minimum amount, or specific services); reward (a free service or a discount in R$/%); stamp validity (months). Stamps are added automatically when a comanda is closed; rewards are redeemed in checkout. The page lists clients with stamps, those close to a reward ("Falta 1 selo"), and the redemption history. The client portal shows the digital card (circles with a Scissors icon that fill up).

### 8.11 Comissões
- **Defaults per barber:** % serviços (default 50%), % produtos (default 10%), valor por atendimento de assinante (default R$ 15,00, or % of the service list price — setting). Global settings: base de cálculo (valor bruto ou valor líquido das taxas de cartão), gorjeta 100% para o profissional (default on). Discounts reduce the commission base proportionally.
- **Page:** period selector (presets: Esta semana, Quinzena atual, Este mês, Mês passado) → table per barber: atendimentos, faturamento gerado, comissão de serviços, comissão de produtos, assinantes, gorjetas, vales, **a pagar**.
- **Statement per barber:** every entry (date, client, item, base, %, value).
- **Actions:** "Registrar vale" (barber, amount, date, note); "Fechar e pagar comissão" (period, pending entries minus pending vales = net amount; payment method; confirmation) → marks entries and vales as paid, creates a payout record and automatically an expense in the category "Comissões". Printable statement + "Enviar extrato no WhatsApp".
- A barber sees only their own statement in "Minhas comissões" (pending, paid history, vales).

### 8.12 Financeiro (admin only)
- **Visão geral:** month selector; simplified income statement — Receita bruta (serviços, produtos, clube), (−) Taxas de cartão, (−) Comissões, (−) Custo dos produtos vendidos, (−) Despesas, **= Lucro estimado** — with a 6-month chart and a revenue-by-payment-method donut.
- **Movimentações:** all revenue (closed comandas, paid club charges) and expenses, filters, CSV export.
- **Despesas:** CRUD — categoria (Aluguel, Energia, Água, Internet, Produtos/fornecedores, Comissões, Salários, Marketing, Impostos, Contador, Manutenção, Outros), fornecedor, valor, vencimento, pago em, recorrente mensal, receipt attachment.
- **Contas a pagar:** upcoming and overdue expenses with "Marcar como paga".
- **Formas de pagamento e taxas:** CRUD (Pix, Dinheiro, Débito, Crédito à vista, Crédito parcelado), fee %, fixed fee, settlement days, active.

### 8.13 Comunicação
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

### 8.14 Avaliações
List with filters (barbeiro, nota, período), average per barber, rating distribution chart, quick tags ranking. Low ratings (≤ 3) trigger an admin notification and allow an internal "Tratativa" note. Toggle "Exibir na página de agendamento" per review (admin decides).

### 8.15 Relatórios
Date range presets (Hoje, Esta semana, Este mês, Mês passado, Últimos 3 meses, Este ano, Personalizado), charts + table + "Exportar CSV" in each tab:
- **Faturamento:** by day/week/month, by barber, by service, by product, by payment method; ticket médio; comparison with the previous period.
- **Agenda:** occupancy by barber/day/hour (heatmap), online vs internal bookings, no-show and cancellation rates, average booking lead time.
- **Clientes:** new vs returning, return rate (came back within 45 days), average return interval, top clients by spend, acquisition sources.
- **Equipe:** per barber — atendimentos, faturamento, ticket médio, comissão, nota média, fidelização (% of clients who return to the same barber).
- **Produtos:** best sellers, margin, stock value, losses.
- **Clube:** MRR, assinantes, churn, uso.

### 8.16 Equipe
List: photo, nome, função, telefone, comissão, agendamento online on/off, status. Member page: dados, função (Administrador, Recepção, Barbeiro), serviços que realiza (with overrides), **jornada** (per weekday, multiple intervals for lunch; "Copiar horário da barbearia"), **folgas e férias** (date ranges), comissões, aceita agendamento online, bio/especialidades/foto (shown on the booking page), cor na agenda. **Invite:** Supabase Auth invite e-mail when the e-mail has no account; always also show a copyable invite link and "Enviar convite pelo WhatsApp". Staff without a login are allowed (e.g., demo barbers). **Deactivate:** a dialog handles future appointments (reassign to another barber or cancel them and open the WhatsApp queue to notify clients). Cannot remove the owner or the last admin.

### 8.17 Configurações (sub-navigation)
- **Meu perfil:** nome, foto, telefone, e-mail (with confirmation), alterar senha, tema (Claro/Escuro/Sistema).
- **Barbearia:** nome, razão social, CPF/CNPJ, telefone, WhatsApp, e-mail, Instagram, address (ViaCEP), descrição; opening hours (per weekday, multiple intervals); closed dates/holidays.
- **Identidade visual:** logo (square crop), cover photo, accent color with live preview of the booking page and client portal (if the chosen color has low contrast with white, automatically use dark text on it), "Restaurar padrão".
- **Agendamento online:** ativar/desativar; modo de operação (Agendamento / Fila / Ambos); intervalo entre horários (10/15/20/30 min, default 15); antecedência mínima (default 60 min) e máxima (default 30 dias); intervalo entre atendimentos (buffer, default 0 min); permitir escolher profissional; prazo para cancelar/reagendar online (default 2 h); máximo de agendamentos futuros por cliente (default 2); bloquear agendamento online após N faltas em 90 dias (default 3); mensagem personalizada na confirmação; link de avaliação do Google.
- **Pagamentos:** formas e taxas; chave Pix (tipo, chave, nome do recebedor, cidade); exigir caixa aberto; desconto máximo para Recepção/Barbeiro (%; above it only admin).
- **Comissões:** defaults and calculation base.
- **Clube de assinatura** and **Fidelidade:** links to their modules + tolerance days.
- **Equipe e permissões:** the toggles in §4.
- **Notificações:** per-event toggles per user.
- **Integrações:** cards (WhatsApp automático (API oficial), E-mail personalizado, Pagamentos online e cobrança recorrente (Asaas / Mercado Pago), Google Agenda, Inteligência artificial, Nota fiscal de serviço) with "Em breve" and "Quero ser avisado" (saves interest; becomes "Você será avisado ✓").
- **Assinatura Navalha:** current plan, trial days left, usage (profissionais ativos vs limit), plan comparison from `saasPlans.ts`, "Solicitar mudança de plano" (saves a request and notifies the platform admin).
- **Dados e privacidade:** export all data (CSV files in a zip), "Remover dados de demonstração" (deletes every row with `is_demo = true`, with confirmation), "Executar rotinas agora" (runs the maintenance job), delete the barbershop (owner only; type the barbershop name to confirm).

### 8.18 Portal do cliente `/cliente`
Branded with the barbershop identity; mobile-first.
- **Início:** next appointment (Confirmar / Reagendar / Cancelar, .ics); **"Agendar de novo"** (repeats the last services with the same barber, straight to the slot picker); loyalty card; subscription status, uses in the cycle and "Pagar com Pix" for an open charge; last photos of their own cuts.
- **Agendar:** the same wizard as the booking page, with data pre-filled.
- **Histórico:** past visits with services, barber, value, and "Avaliar" when pending.
- **Assinatura**, **Fidelidade**, **Perfil** (nome, WhatsApp, e-mail, data de nascimento, consentimento de marketing, senha, "Excluir minha conta" — LGPD).

### 8.19 Painel da plataforma `/plataforma` (super admin)
Organizations list (name, owner, city, Navalha plan, status, trial end, active professionals, appointments in 30 days, created at, last activity) with search/filters; detail page to change plan/status/trial end; lists of plan change requests and "Quero ser avisado" interests. Document in the README how to add the first platform admin via SQL.

---

## 9. Database schema (Postgres migrations)

Common columns: `id uuid primary key default gen_random_uuid()`, `created_at`, `updated_at` (trigger), `organization_id uuid not null` on tenant tables, `is_demo boolean default false` on seeded business tables. Index `organization_id` and every frequent filter/foreign key. Use enums for statuses.

- `profiles` (id = auth.users.id, full_name, avatar_url, phone, theme, last_organization_id) — created by trigger on signup.
- `organizations` (name, slug unique, legal_name, document, phone, whatsapp, email, instagram, description, cep, street, number, complement, district, city, state, logo_url, cover_url, accent_color, timezone default 'America/Sao_Paulo', onboarding_step, onboarding_completed_at, created_by, deleted_at).
- `organization_settings` (organization_id pk; operation_mode, online_booking_enabled, slot_interval_min, min_advance_min, max_advance_days, buffer_min, allow_choose_barber, cancel_deadline_hours, max_future_bookings_per_client, block_after_no_shows, confirmation_message, google_review_url, require_open_cash, max_discount_percent_staff, pix_key_type, pix_key, pix_beneficiary_name, pix_city, commission_base (gross | net_of_fees), tips_to_barber, subscription_commission_mode (fixed | percent), subscription_commission_value, club_tolerance_days, loyalty_enabled, loyalty_stamps_required, loyalty_min_amount_cents, loyalty_reward_type, loyalty_reward_service_id, loyalty_reward_value, loyalty_validity_months, default_return_days default 21, barbers_see_client_phone, barbers_can_checkout, barbers_can_block_time, barbers_see_total_revenue, last_maintenance_at).
- `opening_hours` (organization_id, weekday 0–6, start_time, end_time) and `closed_dates` (organization_id, date, reason).
- `memberships` (organization_id, user_id, role app_role, is_owner, status (active, invited, disabled), unique(organization_id, user_id)).
- `platform_admins` (user_id pk). `invitations` (organization_id, email, role, staff_member_id, token unique, expires_at, accepted_at, invited_by).
- `staff_members` (organization_id, user_id null, full_name, nickname, email, phone, role_title, photo_url, bio, specialties text[], calendar_color, commission_service_percent, commission_product_percent, subscription_commission_cents, accepts_online_booking, sort_order, is_active, deleted_at).
- `staff_working_hours` (staff_member_id, weekday, start_time, end_time). `staff_time_off` (organization_id, staff_member_id, starts_at, ends_at, reason, recurrence_rule null).
- `service_categories` (organization_id, name, sort_order). `services` (organization_id, category_id, name, description, duration_min, price_cents, price_from boolean, commission_percent null, online_booking, image_url, sort_order, is_active, deleted_at). `staff_services` (staff_member_id, service_id, price_cents null, duration_min null).
- `clients` (organization_id, user_id null, full_name, phone_whatsapp, email, birth_date, cpf, gender, source, preferred_staff_id, tags text[], notes, marketing_consent_at, privacy_consent_at, online_booking_blocked, no_show_count, last_visit_at, visits_count, total_spent_cents, avg_return_days, search_text (maintained by trigger with `unaccent` + lower — not a generated column), merged_into_id, deleted_at, is_demo; unique(organization_id, phone_whatsapp) where deleted_at is null).
- `client_preferences` (client_id pk, organization_id, hair jsonb, beard jsonb, sensitivities text, notes, updated_by). `client_photos` (organization_id, client_id, appointment_id null, storage_path, kind (before, after, reference), caption, created_by). `client_notes` (organization_id, client_id, author_id, type (note, whatsapp, status_change, system), content).
- `appointments` (organization_id, client_id, staff_member_id, starts_at, ends_at, status enum (scheduled, confirmed, arrived, in_progress, completed, no_show, cancelled), source enum (online, internal, walk_in, portal), notes, internal_notes, cancel_reason, cancelled_by (client | staff), confirmed_at, reminder_sent_at, manage_token unique, review_token unique, order_id null, created_by, is_demo). **Constraint:** `EXCLUDE USING gist (staff_member_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE (status NOT IN ('cancelled','no_show'))`.
- `appointment_services` (appointment_id, service_id, price_cents, duration_min, sort_order).
- `appointment_events` (appointment_id, organization_id, action, from_status, to_status, actor_id, actor_type (staff | client | system), metadata jsonb) — change history.
- `waitlist_entries` (organization_id, client_id, date, period (morning, afternoon, evening, any), service_ids uuid[], preferred_staff_id, status (waiting, notified, booked, removed), notes).
- `walk_in_queue` (organization_id, client_id null, display_name, service_ids uuid[], preferred_staff_id null, position, status (waiting, called, removed), called_staff_id, appointment_id, arrived_at, called_at).
- `orders` (organization_id, number (sequential per organization), client_id null, appointment_id null, status (open, closed, cancelled), subtotal_cents, discount_cents, discount_reason, tip_cents, tip_staff_id, total_cents, cash_session_id, opened_by, closed_by, closed_at, cancel_reason, notes, is_demo).
- `order_items` (organization_id, order_id, item_type (service, product), service_id, product_id, staff_member_id, quantity, unit_price_cents, discount_cents, total_cents, covered_by_subscription boolean, client_subscription_id null, loyalty_reward boolean, commission_percent, commission_cents).
- `order_payments` (organization_id, order_id, payment_method_id, amount_cents, fee_cents, installments, received_cents, change_cents).
- `payment_methods` (organization_id, kind (pix, cash, debit, credit, credit_installments, other), label, fee_percent, fixed_fee_cents, settlement_days, is_active).
- `cash_sessions` (organization_id, opened_at, opened_by, opening_amount_cents, closed_at, closed_by, expected jsonb, counted jsonb, difference_cents, notes, status (open, closed)). `cash_movements` (organization_id, cash_session_id, type (withdrawal, deposit), amount_cents, reason, created_by).
- `products` (organization_id, name, category, brand, barcode, image_url, cost_cents, price_cents, min_stock, commission_percent, internal_use, is_active, deleted_at). `stock_movements` (organization_id, product_id, type (purchase, sale, adjustment, internal_use, loss, sale_reversal), quantity (signed), unit_cost_cents, supplier, order_item_id null, reason, created_by). Current stock = view `product_stock` (sum of movements).
- `commission_entries` (organization_id, staff_member_id, order_item_id null, type (service, product, subscription, tip), base_cents, percent, amount_cents, status (pending, paid, reversed), payout_id null, occurred_at).
- `staff_advances` (organization_id, staff_member_id, amount_cents, date, note, payout_id null). `commission_payouts` (organization_id, staff_member_id, period_start, period_end, gross_cents, advances_cents, net_cents, payment_method, paid_at, paid_by, expense_id).
- `subscription_plans` (organization_id, name, description, price_cents, min_days_between_uses, allowed_weekdays int[] null, is_active, show_public). `subscription_plan_services` (plan_id, service_id, quantity_per_cycle null = ilimitado). `subscription_plan_staff` (plan_id, staff_member_id).
- `client_subscriptions` (organization_id, client_id, plan_id, status (active, past_due, suspended, paused, cancelled), price_cents, due_day, started_at, current_period_start, current_period_end, paused_until, cancelled_at, cancel_reason, provider default 'manual', provider_subscription_id, is_demo).
- `subscription_charges` (organization_id, client_subscription_id, period_start, period_end, due_date, amount_cents, status (pending, paid, cancelled), paid_at, payment_method_id, provider_payment_id, checkout_url, unique(client_subscription_id, period_start)). "Atrasada" is derived (pending and due_date < today) and exposed through a view.
- `subscription_usages` (organization_id, client_subscription_id, order_item_id, service_id, used_at). `subscription_requests` (organization_id, plan_id, name, phone_whatsapp, status, created_at).
- `loyalty_cards` (organization_id, client_id unique, stamps, rewards_available). `loyalty_transactions` (organization_id, client_id, order_id, type (earn, redeem, expire, reversal), stamps).
- `reviews` (organization_id, appointment_id unique, client_id, staff_member_id, rating 1–5, tags text[], comment, is_public, internal_note, created_at).
- `expenses` (organization_id, category, description, supplier, amount_cents, due_date, paid_at, status, is_recurring, attachment_path, is_demo).
- `message_templates` (organization_id, key, name, category, channel (whatsapp, email), body, is_default, is_active). `message_logs` (organization_id, channel, template_id, client_id, to_address, body, status (link_opened, queued, sent, delivered, failed), provider default 'wa_me', external_id, sent_by).
- `notifications` (organization_id, user_id, type, title, body, link, read_at).
- `audit_logs` (organization_id, actor_id, entity_type, entity_id, action, metadata jsonb).
- `integration_settings` (organization_id, provider, status (not_connected, waitlist, connected), config jsonb — non-secret only, connected_at; unique(organization_id, provider)).
- `saas_subscriptions` (organization_id unique, plan (trial, solo, barbearia, premium), status (trialing, active, past_due, cancelled), trial_ends_at, current_period_end, provider, provider_customer_id, provider_subscription_id). `plan_change_requests` (organization_id, requested_plan, requested_by, status, notes).

**Storage buckets:** `logos` and `covers` (public read), `staff-photos` (public read), `client-photos` (private), `attachments` (private: receipts, expense files), `imports` (private). Paths always start with `{organization_id}/…`; storage policies check membership and role (clients can read only their own photos).

---

## 10. Security, RLS & server logic

- **RLS on every table.** SECURITY DEFINER helper functions (`stable`, `set search_path = public`) to avoid recursive policies: `is_org_member(org)`, `has_org_role(org, roles app_role[])`, `current_staff_id(org)`, `current_client_ids()`, `is_platform_admin()`, `org_setting(org, key)`.
- **Policies (summary):**
  - admin: full CRUD within the organization;
  - receptionist: operational tables (appointments, queue, waitlist, clients, orders, payments, cash, club subscriptions/charges, loyalty, stock movements of type purchase) — no access to `commission_*`, `staff_advances`, `expenses`, financial reports, settings writes or memberships;
  - barber: read services/products/clients (phone and e-mail columns returned only through the RPC/view `clients_for_staff`, which masks them when `barbers_see_client_phone` is off); read/write own appointments, own open orders, client preferences/photos/notes; read own `commission_entries`, `staff_advances`, `commission_payouts`, own reviews; no access to cash or finances;
  - client: own client rows, appointments, orders (read), subscriptions, charges, loyalty, reviews, photos, notifications.
  - Nobody can ever read another organization's data.
- **Anonymous access only through:** `get_public_booking_page(slug)` (public barbershop info, services, staff, public plans, public reviews), `get_available_slots(slug, service_ids, staff_id null, date)` (returns times and staff ids only — no client data), and the Edge Functions below.
- **RPCs** (SECURITY DEFINER, explicit permission checks, transactional): `create_organization`, `get_available_slots`, `create_appointment` (internal), `reschedule_appointment`, `update_appointment_status`, `call_next_in_queue`, `open_order` (from appointment/queue/walk-in), `close_order`, `cancel_order`, `open_cash_session`, `register_cash_movement`, `close_cash_session`, `generate_subscription_charges(org, month)`, `register_subscription_payment`, `create_commission_payout`, `merge_clients`, `dashboard_metrics(org, from, to)`, `clients_return_radar(org)`, `accept_invitation(token)`.
- **Edge Functions** (validate JWT and role where applicable, zod-validate input, return pt-BR error messages):
  - `public-booking` (public; honeypot, rate limit by IP and phone; upserts the client by WhatsApp; creates the appointment and tokens; notifies staff);
  - `appointment-manage` (public by token: confirm, reschedule, cancel — enforces deadlines; notifies staff);
  - `submit-review` (public by token);
  - `send-invitation`, `seed-demo-data`, `clear-demo-data`, `export-data`;
  - `daily-maintenance` (idempotent: marks past "scheduled/confirmed" appointments without a comanda as pending review for staff, updates client stats and return radar, generates club charges and suspends overdue subscriptions, creates notifications — tomorrow's unconfirmed appointments, birthdays, low stock, open cash session from a previous day, trial ending). It is ready to be scheduled with pg_cron **and** is triggered lazily when an admin or receptionist opens the dashboard and `last_maintenance_at` is more than 12 hours old, so it works even without cron.
- **Audit log** for: deletions, appointment status changes, order cancellation/reopening, cash closing differences, payouts, role/permission changes, settings changes, data exports.
- Secrets for future integrations go to Supabase secrets and are used only inside Edge Functions.
- Uploads: images and PDFs only, max 5 MB, images compressed client-side before upload.

---

## 11. Business rules & calculations

- **Availability (`get_available_slots`):** for each eligible barber (active, accepts online booking, performs all selected services) and date: barber working intervals for that weekday ∩ barbershop opening hours − closed dates − time off/blocks − existing appointments (status not cancelled/no_show, plus buffer) − times earlier than now + minimum advance. Total duration = sum of service durations (using per-barber overrides). Candidate start times step by `slot_interval_min`. A slot is valid only if the whole duration fits. For "Sem preferência", return the union of times and assign the barber with the fewest appointments that day (tie → `sort_order`). Never offer dates beyond `max_advance_days`.
- **Appointment lifecycle:** scheduled → confirmed → arrived → in_progress → completed; or no_show / cancelled. Online cancellation/reschedule only until `cancel_deadline_hours` before start. Marking "Faltou" increments `no_show_count`; with ≥ `block_after_no_shows` no-shows in 90 days the client is blocked from online booking (admin can unblock).
- **Closing a comanda (`close_order`, one transaction):** validate cash session (if required) and permissions; recompute totals from items; validate payments sum (cash change allowed); compute card fees per payment method; allocate the order discount proportionally across items; create commission entries per item (service: base × barber/service %; product: base × product % or barber product %; subscription-covered service: fixed value or % of list price according to the setting; tip: 100% to the tip barber if enabled; base gross or net of proportional card fees according to the setting); create `stock_movements` of type sale; register club usage (respecting quantity per cycle, minimum days between uses and allowed weekdays); add loyalty stamps or redeem the reward; set the appointment to completed; update client stats (last_visit_at, visits_count, total_spent, avg_return_days); generate the review token.
- **Cash session:** expected per method = sum of payments of the session + suprimentos − sangrias (cash also includes the opening amount); difference = counted − expected.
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

## 12. Messages & validation (pt-BR examples)
- Required: "Campo obrigatório." · E-mail: "Informe um e-mail válido." · WhatsApp: "Informe um WhatsApp válido com DDD." · CPF: "CPF inválido." · Password: "A senha deve ter pelo menos 8 caracteres, com letras e números." · "As senhas não coincidem."
- Generic error: "Não foi possível concluir a ação. Tente novamente." · Conflict: "Esse horário não está mais disponível. Escolha outro."
- Success: "Alterações salvas.", "Agendamento criado para sex, 14/11 às 15:30 com Diego.", "Comanda #0142 fechada — R$ 95,00 recebidos.", "Caixa fechado com sobra de R$ 2,00.", "Comissão de Matheus paga: R$ 1.840,00."
- Confirmations: "Marcar falta para Carlos Souza? Isso conta para o bloqueio de agendamento online." · "Cancelar a comanda #0142? Pagamentos, comissões, estoque e selos serão estornados." · "Fechar o caixa com diferença de R$ 15,00 (falta)?" · "Excluir este serviço? Ele será desativado e deixará de aparecer na página de agendamento."
- Unsaved changes: "Você tem alterações não salvas. Deseja sair mesmo assim?"

---

## 13. Integrations — implement only what is needed now, prepare the rest

**Implement now:** Supabase Auth e-mails (pt-BR); invitation e-mails (Supabase invite) + shareable links; ViaCEP lookup; WhatsApp through `wa.me` deep links with message logging and the queue; in-app realtime notifications (Supabase Realtime on `notifications`, queue and agenda); **static Pix BR Code** (EMV "copia e cola" + QR) generated in `lib/pix/brcode.ts` from the barbershop's key, amount, beneficiary name (max 25 chars, uppercase, no accents), city (max 15 chars) and txid (max 25 alphanumeric chars, e.g., the comanda number), with CRC16-CCITT-FALSE (polynomial 0x1021, initial 0xFFFF) — include unit tests, and always also show the raw key with "Copiar chave Pix"; `.ics` calendar files; CSV/XLSX import and CSV export.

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

## 14. Demo data (`seed-demo-data` Edge Function)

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

## 15. Reusable components (`components/common`)
`PageHeader`, `DataTable` (server pagination, sorting, column visibility, row selection, mobile card mode), `FilterBar` + `useUrlFilters`, `SearchInput`, `EmptyState`, `ErrorState`, `ConfirmDialog` (supports typed confirmation), `StatCard` (value, delta, icon), `StatusBadge` (driven by the i18n maps), `MoneyInput` (BRL mask), `PhoneInput`, `CpfCnpjInput`, `CepInput` (ViaCEP), `DatePicker` / `DateRangePicker` (ptBR, Monday first), `TimeRangeEditor` (working hours), `AvatarUpload`, `PhotoGallery` (camera upload), `ClientPicker` (search + quick create), `ServicePicker`, `StaffPicker`, `SlotPicker` (shared by the booking page, portal and internal agenda), `AgendaGrid`, `QueueList`, `OrderItemsEditor`, `PaymentSplitter`, `PixPaymentCard`, `WhatsAppButton` (template + logging), `WhatsAppQueueModal`, `LoyaltyCard`, `CommandPalette`, `RoleGate`, `SkeletonTable` / `SkeletonCards`, `Timeline`, `ChartCard`, `SheetForm`, `PrintLayout`. Formatters in `lib/format.ts` (`formatCurrency`, `formatDate`, `formatTime`, `formatRelative` → "há 3 dias", `formatPhone`, `formatDuration` → "1h10"). Keep components small and typed, with short JSDoc comments.

---

## 16. Build order
Build in this order and fully finish each phase (working end-to-end, no placeholders) before starting the next. If you cannot complete everything in one pass, stop at the end of a completed phase and list exactly what remains.
1. Design system, layouts (public, staff app, booking/client), routing, i18n and formatters.
2. Database migrations, enums, constraints, RLS, helper functions, storage; auth pages; `create_organization`; onboarding wizard.
3. Equipe (staff, working hours, time off), services, opening hours, settings needed for availability.
4. Clientes (CRUD, Ficha, photos, import, merge).
5. Agenda (availability, appointments, statuses, blocks, waitlist, drag-and-drop) and Fila de chegada.
6. Public booking page `/b/:slug`, `/a/:token`, `/avaliar/:token`.
7. Comandas, payments, Pix, Caixa, Produtos e estoque.
8. Comissões, vales and payouts; Financeiro.
9. Clube de assinatura and Fidelidade.
10. Comunicação (templates, reminders, campaigns, queue), notifications (realtime), Avaliações.
11. Dashboards (admin, reception, barber) and Relatórios.
12. Portal do cliente, Configurações (all sections), Assinatura Navalha, Painel da plataforma.
13. Demo data seed/clear, landing page polish, final QA pass against §17.

---

## 17. Acceptance criteria (verify before finishing)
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
