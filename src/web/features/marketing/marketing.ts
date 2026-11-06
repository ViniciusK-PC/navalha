// Conteúdo da página de apresentação (textos e exemplos ilustrativos).

export const PROBLEMS = [
  { title: "Responder agendamento no meio do corte", text: "A máquina numa mão, o celular na outra e o cliente da cadeira esperando." },
  { title: "Cliente que marca e não aparece", text: "Horário vazio é dinheiro que não volta. Sem lembrete, a falta vira rotina." },
  { title: "Comissão e vale calculados na mão no fim do mês", text: "Caderno, calculadora e discussão. Todo mês a mesma conversa." },
  { title: "Caixa que nunca bate", text: "Pix, cartão, dinheiro e fiado misturados. No fim do dia ninguém sabe quanto entrou." },
  { title: "Cliente que some e vai para a barbearia da esquina", text: "Ninguém percebe que ele parou de vir até ser tarde demais." },
];

export const FEATURES = [
  { icon: "calendar", title: "Agendamento online 24h", text: "Seu link no Instagram e no WhatsApp: o cliente escolhe serviço, barbeiro e horário sozinho." },
  { icon: "columns", title: "Agenda por barbeiro", text: "Colunas por profissional, encaixes, bloqueios, arrastar para remarcar e lista de espera." },
  { icon: "message", title: "Confirmação e lembretes no WhatsApp", text: "Mensagens prontas com um toque: confirmação, véspera, pós-atendimento e retorno." },
  { icon: "queue", title: "Fila de chegada", text: "Para quem atende por ordem de chegada, com painel para a TV da barbearia." },
  { icon: "receipt", title: "Comanda e caixa", text: "Serviços e produtos na comanda, pagamento dividido, Pix com QR Code e fechamento conferido." },
  { icon: "percent", title: "Comissões e vales automáticos", text: "Cada comanda fechada já calcula a comissão. Vales descontados no pagamento." },
  { icon: "crown", title: "Clube de assinatura", text: "Mensalidade com cortes inclusos: receita previsível todo mês e cobrança organizada." },
  { icon: "stamp", title: "Cartão fidelidade digital", text: "A cada visita, um selo. Completou o cartão, ganhou o corte. Sem papelzinho perdido." },
  { icon: "package", title: "Estoque de produtos", text: "Pomadas, óleos e bebidas com alerta de estoque baixo e margem de lucro." },
  { icon: "camera", title: "Ficha do cliente com fotos do corte", text: "Máquina, degradê, produto preferido e as fotos de antes e depois." },
  { icon: "chart", title: "Relatórios e avaliações", text: "Faturamento, ocupação, faltas, retorno de clientes e a nota de cada barbeiro." },
] as const;

export const STEPS = [
  { title: "Cadastre seus serviços e sua equipe", text: "Em 10 minutos: serviços, preços, horários e barbeiros." },
  { title: "Compartilhe seu link no Instagram e no WhatsApp", text: "Coloque na bio e no status. Os clientes agendam sozinhos." },
  { title: "Atenda, receba e acompanhe tudo pelo celular", text: "Agenda, comanda, caixa e comissões funcionando no celular e no computador." },
];

export const AUDIENCES = [
  { title: "Barbeiro autônomo", text: "Agenda cheia sem ficar preso ao celular." },
  { title: "Barbearia de bairro", text: "Equipe, caixa e comissões organizados." },
  { title: "Barbearia premium", text: "Experiência impecável do agendamento ao pós-atendimento." },
  { title: "Redes com várias unidades", text: "Cada unidade com sua equipe e seus números." },
];

/** Exemplo ilustrativo da mini demonstração de agendamento. */
export const DEMO_BOOKING = {
  shop: "Barbearia Exemplo",
  services: [
    { name: "Corte masculino", duration: "40 min", price: "R$ 45,00" },
    { name: "Corte + Barba", duration: "1h10", price: "R$ 75,00" },
    { name: "Barba", duration: "30 min", price: "R$ 35,00" },
  ],
  barbers: ["Diego", "Matheus", "Sem preferência"],
  times: ["09:00", "09:40", "10:20", "11:00", "14:00", "14:40", "15:20", "17:00", "18:40"],
};

export const FAQ = [
  { q: "Preciso de cartão de crédito para testar?", a: "Não. Você testa tudo por 14 dias sem cadastrar cartão. Se gostar, escolhe um plano." },
  {
    q: "Meus clientes precisam baixar algum aplicativo?",
    a: "Não. A página de agendamento e o portal do cliente funcionam no navegador do celular, e dá para adicionar à tela inicial como se fosse um aplicativo.",
  },
  {
    q: "Como os clientes recebem a confirmação e os lembretes?",
    a: "Pelo WhatsApp. O Navalha prepara a mensagem com nome, horário e link para confirmar, remarcar ou cancelar — você só toca em enviar.",
  },
  { q: "Funciona para barbearia que atende por ordem de chegada?", a: "Sim. Você pode usar só agendamento, só fila de chegada ou os dois juntos, com painel da fila para a TV." },
  { q: "Consigo importar meus clientes?", a: "Sim. Envie uma planilha (Excel ou CSV) e o Navalha mostra os erros antes de importar." },
  {
    q: "Como funciona o clube de assinatura?",
    a: "Você cria planos (ex.: cortes ilimitados por R$ 89,90/mês). O sistema gera as mensalidades, avisa quem está em atraso e controla o uso de cada assinante.",
  },
  {
    q: "Os meus dados e os dos meus clientes estão seguros?",
    a: "Sim. Cada barbearia só enxerga os próprios dados, as senhas são criptografadas e seguimos a LGPD: o cliente pode pedir para apagar a conta a qualquer momento.",
  },
  { q: "Posso cancelar quando quiser?", a: "Pode. Sem multa e sem fidelidade. Você ainda pode exportar todos os seus dados em planilhas." },
];

/** Depoimentos reais entram aqui. A seção só aparece quando houver algum. */
export const TESTIMONIALS: { name: string; shop: string; city: string; text: string }[] = [];
