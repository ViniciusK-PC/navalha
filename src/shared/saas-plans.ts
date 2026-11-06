// Planos do Navalha (usados na página inicial e em Configurações › Assinatura Navalha).

export type SaasPlanKey = "solo" | "barbearia" | "premium";

export const SAAS_PLANS: {
  key: SaasPlanKey;
  name: string;
  monthlyCents: number;
  staffLimit: number | null;
  description: string;
  highlights: string[];
  featured?: boolean;
}[] = [
  {
    key: "solo",
    name: "Solo",
    monthlyCents: 4990,
    staffLimit: 1,
    description: "Para o barbeiro que atende sozinho.",
    highlights: ["1 profissional", "Agendamento online 24h", "Comanda, caixa e clientes", "Clube e fidelidade"],
  },
  {
    key: "barbearia",
    name: "Barbearia",
    monthlyCents: 9990,
    staffLimit: 6,
    description: "Para a barbearia com equipe.",
    highlights: ["Até 6 profissionais", "Comissões e vales automáticos", "Relatórios completos", "Tudo do plano Solo"],
    featured: true,
  },
  {
    key: "premium",
    name: "Premium",
    monthlyCents: 17990,
    staffLimit: null,
    description: "Para quem quer crescer sem limites.",
    highlights: ["Profissionais ilimitados", "Várias unidades", "Suporte prioritário", "Tudo do plano Barbearia"],
  },
];

/** Plano anual = 10 mensalidades (2 meses grátis). */
export const annualCents = (monthlyCents: number) => monthlyCents * 10;
