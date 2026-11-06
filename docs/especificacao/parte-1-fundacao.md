# NAVALHA — Build Specification · PART 1 of 3: Foundation

You are going to build **Navalha**, a multi-tenant SaaS for barbershops in Brazil. The specification is delivered in **3 parts**, one message each:
- **Part 1 (this message) — Foundation:** rules, product, design system, roles, routes, the complete database schema, security, authentication, onboarding, team and services.
- **Part 2 — Operation:** clients, agenda, walk-in queue, public booking page, comandas, payments with Pix, cash register, products and stock.
- **Part 3 — Management & launch:** subscription club, loyalty, commissions, finances, communication, reviews, dashboards, reports, settings, client portal, platform panel, landing page and demo data.

Implement **only Part 1 now**, completely and working end-to-end. Everything defined here (rules, design system, roles, schema, security, components) applies to all three parts. Where a detail is not specified, make the decision a senior product designer specialized in barbershop software would make.

---

## Non-negotiable rules

1. **Language.** This prompt is written in English, but **100% of the user-facing product must be in Brazilian Portuguese (pt-BR)**: page titles, menus, buttons, labels, placeholders, tooltips, toasts, validation and error messages, empty states, emails, notifications, help texts, legal pages, the 404 page, date pickers, charts, receipts and **all demo data**. No English may ever appear to end users (including library defaults such as "No results", "Loading…", "Submit", "Next"). Code, file names, database identifiers and enum values stay in English and are mapped to pt-BR labels in `src/lib/i18n/pt-BR.ts`. Set `<html lang="pt-BR">`, pt-BR meta title/description and Open Graph tags.
2. **Brazilian formats everywhere:** dates `dd/MM/yyyy`, 24h times (`14:30`), currency `R$ 1.234,56` via `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`, week starts on Monday, timezone `America/Sao_Paulo`, phones `(11) 98765-4321`, CPF `000.000.000-00`, CNPJ `00.000.000/0000-00`, CEP `00000-000`. Use `date-fns` with the `ptBR` locale.
3. **Everything must work.** No button without an action, no placeholder pages, no lorem ipsum, no hard-coded business data inside components — all app data comes from the database. (Only the marketing landing page may use illustrative sample content, and it must live in `src/config/marketing.ts`.) Features planned for later are either hidden or use the **"Quero ser avisado"** pattern (detailed in Part 3, Configurações › Integrações), which really saves the user's interest in the database.
4. **Every list** has search, filters, sorting, pagination, a loading skeleton, an empty state and an error state with "Tentar novamente". **Every form** uses zod + react-hook-form with inline errors, a disabled/loading submit button, success and error toasts, and an unsaved-changes guard. **Every destructive or important action** opens a confirmation dialog that explains the consequence.
5. **Security first:** Row Level Security on every table; roles are never stored on the profile table and never trusted from the client; no service-role key in the frontend; business rules enforced in the database (RPCs/constraints), not only in the UI.
6. **Mobile-first and responsive:** flawless at 360px, tablet and desktop. Barbers use the app on their phones between clients, the reception uses a tablet or desktop, and clients book from their phones.
7. **No fabricated social proof:** do not invent testimonials, customer logos, ratings or statistics on the marketing site.
8. **Navigation follows what exists:** sidebar items, "+ Novo" entries, "Visualizar como" targets and checklist items for modules delivered in Parts 2 and 3 stay hidden until those modules are implemented — never link to a page that does not exist yet.


### Glossary (use these pt-BR terms consistently across the whole product)
Barbearia (tenant), Barbeiro / Profissional, Recepção, Cliente, Serviço, Agendamento, Agenda, Encaixe, Fila de chegada, Lista de espera, Comanda, Caixa, Sangria, Suprimento, Comissão, Vale (cash advance to a barber), Gorjeta, Clube de assinatura / Assinante, Cartão fidelidade / Selo, Ficha do cliente, Avaliação, Falta (no-show), Produto, Estoque, Despesa.

---

## Product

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

## Tech stack & architecture

- React + TypeScript + Vite, Tailwind CSS, shadcn/ui, lucide-react icons, React Router, TanStack Query, react-hook-form + zod, date-fns (ptBR), Recharts, sonner (toasts), cmdk (command palette), @dnd-kit (agenda drag-and-drop), `qrcode` (Pix and booking-link QR codes), papaparse + SheetJS/xlsx (imports), JSZip (data export).
- Backend: **Lovable Cloud (Supabase)** — Postgres, Auth (email + password), Storage, Realtime, Edge Functions, RLS. Enable the extensions `unaccent` and `btree_gist`.
- **Multi-tenant:** every business table has `organization_id`. A user can belong to several barbershops (organization switcher; also used for multiple units).
- Folder structure:
```
src/
  components/ui/          shadcn primitives
  components/common/      shared building blocks (see Reusable components)
  components/layout/      AppShell, Sidebar, Topbar, ClientShell, PublicLayout, BookingLayout
  features/<module>/      components, hooks (queries/mutations), schemas (zod), types
  lib/                    supabase client, format.ts, validators (cpf, cnpj, phone), permissions.ts, i18n/pt-BR.ts, pix/brcode.ts
  services/               messaging/, payments/, email/, ai/ — provider interfaces (detailed in Part 3)
  config/                 saasPlans.ts, features.ts, marketing.ts
  pages/                  route components (thin; compose features)
supabase/migrations, supabase/functions
```
- All data access goes through typed hooks in `features/*/hooks` (no Supabase queries inside page JSX). Query keys are organized per module; mutations invalidate the right keys; use optimistic updates for agenda status changes.
- Money is stored as integer cents (`*_cents`). Timestamps as `timestamptz`. Soft delete (`deleted_at`) for clients, staff, services, products.
- PWA manifest and icons for the staff app and the client portal ("Adicionar à tela inicial").

---

## Design system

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

## Roles & permissions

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

## Routes & navigation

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

## Authentication

Split layout (form + charcoal brand panel with 3 benefits).
- `/cadastro`: nome completo, nome da barbearia, e-mail, WhatsApp, senha (min. 8 characters with letters and numbers, strength meter), confirmar senha, required checkbox "Li e aceito os Termos de uso e a Política de privacidade". After submit: "Enviamos um link de confirmação para o seu e-mail" with "Reenviar e-mail" (60s cooldown).
- `/entrar`: e-mail, senha (show/hide), "Esqueci minha senha". Translate auth errors: "E-mail ou senha incorretos.", "Confirme seu e-mail antes de entrar.", "Muitas tentativas. Aguarde alguns minutos e tente novamente."
- `/recuperar-senha`: always the neutral message "Se este e-mail estiver cadastrado, você receberá um link para redefinir sua senha."
- `/redefinir-senha`: new password + confirmation → success → login.
- `/convite/:token`: shows the barbershop logo/name and role ("Você foi convidado para a equipe da Barbearia X como Barbeiro"); create a password or log in; accept → membership created and staff record linked; expired/invalid states.
- Auth email templates in pt-BR (if the platform allows customization).

---

## Onboarding

### Owner wizard `/app/onboarding`
Full-screen wizard with a progress bar, "Voltar" / "Continuar", and "Pular por enquanto" on optional steps. Each step saves to the database (`organizations.onboarding_step`) so the user can leave and resume.
1. **Sua barbearia:** nome*, WhatsApp*, CEP with address autofill (ViaCEP; fails gracefully to manual entry), cidade/UF*, booking link (slug auto-generated from the name, editable, live availability check, showing `{window.location.origin}/b/{slug}`), logo (optional).
2. **Horário de funcionamento:** per weekday open/closed and intervals (default Ter–Sex 09:00–20:00, Sáb 08:00–18:00, Dom e Seg fechado — editable). Mode of operation: "Somente agendamento", "Somente ordem de chegada" or "Agendamento + fila de chegada".
3. **Serviços:** pre-filled, editable list (name, duration, price, on/off): Corte masculino (40 min, R$ 45,00), Corte degradê/navalhado (45 min, R$ 50,00), Barba (30 min, R$ 35,00), Corte + Barba (70 min, R$ 75,00), Pezinho/acabamento (15 min, R$ 15,00), Sobrancelha (10 min, R$ 15,00), Corte infantil (30 min, R$ 40,00), Pigmentação de barba (20 min, R$ 30,00), Hidratação (20 min, R$ 35,00), Platinado (120 min, R$ 160,00).
4. **Equipe:** "Eu também atendo como barbeiro" toggle (creates the owner's staff profile); add barbers (nome, e-mail optional for invite, comissão %, color). Working hours copied from the shop hours (editable later).
5. **Pagamentos:** accepted methods with typical card fees pre-filled (Pix 0%, Dinheiro 0%, Débito 1,99%, Crédito à vista 3,49% — editable), Pix key (type + key + beneficiary name + city).
6. **Tudo pronto!** Show the booking link with "Copiar link", QR code download ("Imprima e deixe no balcão"), and two cards: "Começar do zero" or "Explorar com dados de demonstração" (calls `seed-demo-data`). Then go to the dashboard.

Creating an account runs a single transactional RPC `create_organization(...)` that creates: organization, admin membership (owner), `organization_settings` with defaults, default service categories, payment methods, message templates, loyalty settings (disabled), and the Navalha trial subscription (14 days).

**"Primeiros passos" checklist card** on the dashboard (dismissible; each item auto-completes from real data and links to the right place): Cadastrar serviços e preços; Configurar horários da equipe; Compartilhar seu link de agendamento; Abrir o caixa; Registrar o primeiro atendimento; Configurar o clube de assinatura (opcional); Convidar a equipe.

### Invited staff first access
Set password, profile photo; barbers confirm their working hours and services.

### Client account (optional)
Created from the booking success screen or `/entrar`. Linked to the client record by verified e-mail or by WhatsApp + the appointment token. A client of several barbershops that use Navalha gets a barbershop switcher in the portal.

**Part 1 scope notes:** in step 6, show the booking link + QR code only once Part 2 builds the booking page, and the "Explorar com dados de demonstração" card only once Part 3 builds the demo data — until then step 6 offers "Ir para o painel". The "Primeiros passos" checklist shows only items whose module already exists.

---

## Team and services

### Equipe
List: photo, nome, função, telefone, comissão, agendamento online on/off, status. Member page: dados, função (Administrador, Recepção, Barbeiro), serviços que realiza (with overrides), **jornada** (per weekday, multiple intervals for lunch; "Copiar horário da barbearia"), **folgas e férias** (date ranges), comissões, aceita agendamento online, bio/especialidades/foto (shown on the booking page), cor na agenda. **Invite:** Supabase Auth invite e-mail when the e-mail has no account; always also show a copyable invite link and "Enviar convite pelo WhatsApp". Staff without a login are allowed (e.g., demo barbers). **Deactivate:** a dialog handles future appointments (reassign to another barber or cancel them and open the WhatsApp queue to notify clients). Cannot remove the owner or the last admin.

### Serviços
Categories (Cabelo, Barba, Combos, Química e coloração, Sobrancelha, Tratamentos, Infantil — editable). Service form: nome, categoria, descrição (shown on the booking page), duração (min), preço, "a partir de" flag, comissão % (empty = barber default), disponível para agendamento online, barbeiros que realizam (with optional price/duration override per barber — e.g., the master barber charges more), foto, ativo, ordem (up/down). A service in use cannot be deleted — offer "Desativar".

---

## Database schema (Postgres migrations)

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

## Security, RLS & server logic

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

**Implementation timing:** create now all helper functions, RLS policies, storage buckets and policies, `create_organization`, `accept_invitation` and the Edge Function `send-invitation`. The other RPCs and Edge Functions listed above are implemented together with their modules in Parts 2 and 3 — but design the schema and policies for them now, so later parts need no structural rewrites.

---

## Messages & validation (pt-BR examples)
- Required: "Campo obrigatório." · E-mail: "Informe um e-mail válido." · WhatsApp: "Informe um WhatsApp válido com DDD." · CPF: "CPF inválido." · Password: "A senha deve ter pelo menos 8 caracteres, com letras e números." · "As senhas não coincidem."
- Generic error: "Não foi possível concluir a ação. Tente novamente." · Conflict: "Esse horário não está mais disponível. Escolha outro."
- Success: "Alterações salvas.", "Agendamento criado para sex, 14/11 às 15:30 com Diego.", "Comanda #0142 fechada — R$ 95,00 recebidos.", "Caixa fechado com sobra de R$ 2,00.", "Comissão de Matheus paga: R$ 1.840,00."
- Confirmations: "Marcar falta para Carlos Souza? Isso conta para o bloqueio de agendamento online." · "Cancelar a comanda #0142? Pagamentos, comissões, estoque e selos serão estornados." · "Fechar o caixa com diferença de R$ 15,00 (falta)?" · "Excluir este serviço? Ele será desativado e deixará de aparecer na página de agendamento."
- Unsaved changes: "Você tem alterações não salvas. Deseja sair mesmo assim?"

---

## Reusable components (`components/common`)
`PageHeader`, `DataTable` (server pagination, sorting, column visibility, row selection, mobile card mode), `FilterBar` + `useUrlFilters`, `SearchInput`, `EmptyState`, `ErrorState`, `ConfirmDialog` (supports typed confirmation), `StatCard` (value, delta, icon), `StatusBadge` (driven by the i18n maps), `MoneyInput` (BRL mask), `PhoneInput`, `CpfCnpjInput`, `CepInput` (ViaCEP), `DatePicker` / `DateRangePicker` (ptBR, Monday first), `TimeRangeEditor` (working hours), `AvatarUpload`, `PhotoGallery` (camera upload), `ClientPicker` (search + quick create), `ServicePicker`, `StaffPicker`, `SlotPicker` (shared by the booking page, portal and internal agenda), `AgendaGrid`, `QueueList`, `OrderItemsEditor`, `PaymentSplitter`, `PixPaymentCard`, `WhatsAppButton` (template + logging), `WhatsAppQueueModal`, `LoyaltyCard`, `CommandPalette`, `RoleGate`, `SkeletonTable` / `SkeletonCards`, `Timeline`, `ChartCard`, `SheetForm`, `PrintLayout`. Formatters in `lib/format.ts` (`formatCurrency`, `formatDate`, `formatTime`, `formatRelative` → "há 3 dias", `formatPhone`, `formatDuration` → "1h10"). Keep components small and typed, with short JSDoc comments.

---

## Build order for Part 1
1. Design system (tokens, fonts, light/dark themes), layouts (public, staff app, booking/client shells), routing with role guards, the i18n map and formatters, and the reusable components Part 1 needs.
2. Complete database: migrations for **every** table above (all modules), enums, constraints (including the exclusion constraint), indexes, triggers, views, RLS policies, helper functions and storage buckets/policies.
3. Auth pages, `create_organization`, invitations (`send-invitation`, `accept_invitation`), onboarding wizard, Equipe (staff, working hours, time off, services performed, invites) and Serviços (categories and services).
4. `/app` Início in its Part 1 form: greeting, "Primeiros passos" checklist (only items whose module exists) and shortcuts to the built pages; "Meu perfil" (nome, foto, telefone, senha, tema) from the user menu. The full dashboards come in Part 3.

## Acceptance criteria for Part 1
- Every screen is in pt-BR, uses Brazilian formats, works at 360px, 768px and 1440px, in light and dark themes.
- Sign-up → e-mail confirmation → onboarding (resumable) → Início works; `create_organization` creates the barbershop, settings, service categories, payment methods, message templates and the trial subscription.
- Staff invitation by e-mail and by copyable link / WhatsApp works; accepting it creates the membership with the right role.
- Equipe: working hours with multiple intervals, time off, services performed with price/duration overrides, deactivation rules. Serviços: CRUD, categories, "Desativar" instead of delete when in use.
- Route guards and RLS work: a barber or receptionist cannot open admin-only pages; data from barbershop A is never visible to barbershop B (verify with RLS).
- No visible link to modules of Parts 2 and 3; no button without an action.

When Part 1 is complete, reply with a short summary of what was built. Part 2 will follow in the next message.
