// Dados padrão criados para toda barbearia nova.

export const DEFAULT_SERVICE_CATEGORIES = [
  "Cabelo",
  "Barba",
  "Combos",
  "Química e coloração",
  "Sobrancelha",
  "Tratamentos",
  "Infantil",
];

export const DEFAULT_PAYMENT_METHODS = [
  { kind: "pix", label: "Pix", feePercent: 0 },
  { kind: "cash", label: "Dinheiro", feePercent: 0 },
  { kind: "debit", label: "Débito", feePercent: 1.99 },
  { kind: "credit", label: "Crédito à vista", feePercent: 3.49 },
  { kind: "credit_installments", label: "Crédito parcelado", feePercent: 4.99 },
] as const;

// weekday: 0 = domingo … 6 = sábado
export const DEFAULT_OPENING_HOURS = [
  { weekday: 2, startTime: "09:00", endTime: "20:00" },
  { weekday: 3, startTime: "09:00", endTime: "20:00" },
  { weekday: 4, startTime: "09:00", endTime: "20:00" },
  { weekday: 5, startTime: "09:00", endTime: "20:00" },
  { weekday: 6, startTime: "08:00", endTime: "18:00" },
];

/** Sugestões do passo "Serviços" do onboarding. */
export const SUGGESTED_SERVICES = [
  { name: "Corte masculino", category: "Cabelo", durationMin: 40, priceCents: 4500, enabled: true },
  { name: "Corte degradê/navalhado", category: "Cabelo", durationMin: 45, priceCents: 5000, enabled: true },
  { name: "Barba", category: "Barba", durationMin: 30, priceCents: 3500, enabled: true },
  { name: "Corte + Barba", category: "Combos", durationMin: 70, priceCents: 7500, enabled: true },
  { name: "Pezinho/acabamento", category: "Cabelo", durationMin: 15, priceCents: 1500, enabled: true },
  { name: "Sobrancelha", category: "Sobrancelha", durationMin: 10, priceCents: 1500, enabled: true },
  { name: "Corte infantil", category: "Infantil", durationMin: 30, priceCents: 4000, enabled: true },
  { name: "Pigmentação de barba", category: "Barba", durationMin: 20, priceCents: 3000, enabled: true },
  { name: "Hidratação", category: "Tratamentos", durationMin: 20, priceCents: 3500, enabled: false },
  { name: "Platinado", category: "Química e coloração", durationMin: 120, priceCents: 16000, enabled: false },
];

export const STAFF_COLORS = [
  "#D4A64A",
  "#0F766E",
  "#1D4ED8",
  "#B91C1C",
  "#7C3AED",
  "#C2410C",
  "#15803D",
  "#DB2777",
];

export const DEFAULT_MESSAGE_TEMPLATES = [
  {
    key: "confirmation",
    name: "Confirmação de agendamento",
    category: "agendamento",
    body: "Fala, {{primeiro_nome}}! ✂️ Seu horário na {{barbearia}} está marcado: {{servicos}} com {{barbeiro}}, {{data}} às {{hora}}. Para confirmar, reagendar ou cancelar: {{link_gerenciar}}",
  },
  {
    key: "reminder_day_before",
    name: "Lembrete (véspera)",
    category: "agendamento",
    body: "Oi, {{primeiro_nome}}! Passando para lembrar do seu horário amanhã, {{data}} às {{hora}}, com {{barbeiro}}. Confirma pra gente? {{link_gerenciar}}",
  },
  {
    key: "reminder_same_day",
    name: "Lembrete (no dia)",
    category: "agendamento",
    body: "{{primeiro_nome}}, te esperamos hoje às {{hora}} na {{barbearia}}! Se precisar remarcar: {{link_gerenciar}}",
  },
  {
    key: "after_visit",
    name: "Pós-atendimento",
    category: "relacionamento",
    body: "Valeu pela visita, {{primeiro_nome}}! Como foi seu atendimento com {{barbeiro}}? Leva só 10 segundos: {{link_avaliacao}}",
  },
  {
    key: "time_to_return",
    name: "Hora de voltar",
    category: "retorno",
    body: "E aí, {{primeiro_nome}}! Já faz {{dias_desde_ultima_visita}} dias desde o seu último corte. Bora dar aquele tapa no visual? Agende aqui: {{link_agendamento}}",
  },
  {
    key: "missing_client",
    name: "Cliente sumido",
    category: "retorno",
    body: "{{primeiro_nome}}, sentimos sua falta aqui na {{barbearia}}! Que tal voltar esta semana? Seu horário está a um clique: {{link_agendamento}}",
  },
  {
    key: "no_show",
    name: "Falta",
    category: "agendamento",
    body: "Oi, {{primeiro_nome}}, sentimos sua falta no horário de hoje às {{hora}}. Aconteceu alguma coisa? Quando quiser remarcar: {{link_agendamento}}",
  },
  {
    key: "birthday",
    name: "Aniversário",
    category: "relacionamento",
    body: "Feliz aniversário, {{primeiro_nome}}! 🎉 A {{barbearia}} deseja um ano incrível. Passa aqui para ficar na régua no seu dia!",
  },
  {
    key: "club_charge",
    name: "Cobrança do clube",
    category: "clube",
    body: "Oi, {{primeiro_nome}}! A mensalidade do seu clube ({{valor}}) vence em {{vencimento}}. Chave Pix: {{chave_pix}}. Valeu!",
  },
  {
    key: "loyalty",
    name: "Fidelidade",
    category: "fidelidade",
    body: "{{primeiro_nome}}, você já tem {{selos}} selos no cartão fidelidade! Faltam só {{selos_faltando}} para ganhar sua recompensa. 💈",
  },
];
