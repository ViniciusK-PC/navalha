// Rótulos em pt-BR para todos os identificadores internos (enums, papéis, status).

export const roleLabels = {
  admin: "Administrador",
  receptionist: "Recepção",
  barber: "Barbeiro",
  client: "Cliente",
} as const;

export const weekdayLabels = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
] as const;

export const weekdayShortLabels = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;

// Ordem de exibição com a semana começando na segunda-feira.
export const weekdaysMondayFirst = [1, 2, 3, 4, 5, 6, 0] as const;

export const operationModeLabels = {
  appointments: "Somente agendamento",
  walk_in: "Somente ordem de chegada",
  both: "Agendamento + fila de chegada",
} as const;

export const timeOffReasonLabels = {
  lunch: "Almoço",
  day_off: "Folga",
  vacation: "Férias",
  appointment: "Compromisso",
  other: "Outro",
} as const;

export const paymentMethodKindLabels = {
  pix: "Pix",
  cash: "Dinheiro",
  debit: "Débito",
  credit: "Crédito à vista",
  credit_installments: "Crédito parcelado",
  other: "Outro",
} as const;

export const pixKeyTypeLabels = {
  cpf: "CPF",
  cnpj: "CNPJ",
  email: "E-mail",
  phone: "Telefone",
  random: "Chave aleatória",
} as const;

export const membershipStatusLabels = {
  active: "Ativo",
  invited: "Convidado",
  disabled: "Desativado",
} as const;

export const saasPlanLabels = {
  trial: "Teste grátis",
  solo: "Solo",
  barbearia: "Barbearia",
  premium: "Premium",
} as const;

export const saasStatusLabels = {
  trialing: "Em teste",
  active: "Ativa",
  past_due: "Pagamento pendente",
  cancelled: "Cancelada",
} as const;

export const themeLabels = {
  light: "Claro",
  dark: "Escuro",
  system: "Sistema",
} as const;

export const messages = {
  required: "Campo obrigatório.",
  invalidEmail: "Informe um e-mail válido.",
  invalidWhatsapp: "Informe um WhatsApp válido com DDD.",
  invalidCpf: "CPF inválido.",
  invalidCnpj: "CNPJ inválido.",
  invalidCep: "CEP inválido.",
  weakPassword: "A senha deve ter pelo menos 8 caracteres, com letras e números.",
  passwordMismatch: "As senhas não coincidem.",
  generic: "Não foi possível concluir a ação. Tente novamente.",
  offline: "Sem conexão com o servidor. Verifique sua internet e tente novamente.",
  forbidden: "Você não tem permissão para acessar esta página.",
  saved: "Alterações salvas.",
  unsavedChanges: "Você tem alterações não salvas. Deseja sair mesmo assim?",
} as const;

/** Tipos de aviso que cada pessoa pode ligar/desligar em Configurações › Notificações. */
export const notificationTypeLabels = {
  online_booking: "Novo agendamento online",
  client_cancelled: "Cliente cancelou um horário",
  client_rescheduled: "Cliente remarcou um horário",
  waitlist_joined: "Cliente entrou na lista de espera",
  waitlist_slot: "Vaga liberada para a lista de espera",
  low_review: "Avaliação baixa (3 estrelas ou menos)",
  subscription_request: "Pedido de assinatura do clube",
  unconfirmed_tomorrow: "Agendamentos de amanhã sem confirmação",
  birthdays: "Aniversariantes do dia",
  low_stock: "Estoque baixo",
  cash_difference: "Diferença no fechamento do caixa",
  cash_left_open: "Caixa de outro dia ainda aberto",
  trial_ending: "Fim do teste grátis",
} as const;
