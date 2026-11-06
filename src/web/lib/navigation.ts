import { can, type Permission, type Role } from "@/shared/permissions";

// O ícone é um nome (texto) porque a lista vai do servidor para o navegador;
// o componente SidebarNav converte o nome no ícone.
export type NavIcon =
  | "home"
  | "scissors"
  | "team"
  | "calendar"
  | "queue"
  | "receipt"
  | "wallet"
  | "users"
  | "package"
  | "bell"
  | "crown"
  | "stamp"
  | "star"
  | "percent"
  | "finance"
  | "message"
  | "chart"
  | "settings";
export type NavItem = { label: string; href: string; icon: NavIcon; permission: Permission | Permission[]; labelFor?: Partial<Record<Role, string>> };
export type NavGroup = { label: string; items: NavItem[] };

// Só entram aqui módulos que já existem. `permission` em lista = basta ter uma delas.
const groups: NavGroup[] = [
  {
    label: "Operação",
    items: [
      { label: "Início", href: "/app", icon: "home", permission: "dashboard.view", labelFor: { barber: "Meu dia" } },
      { label: "Agenda", href: "/app/agenda", icon: "calendar", permission: "agenda.view" },
      { label: "Fila de chegada", href: "/app/fila", icon: "queue", permission: "queue.view" },
      { label: "Comandas", href: "/app/comandas", icon: "receipt", permission: "orders.view" },
      { label: "Caixa", href: "/app/caixa", icon: "wallet", permission: "cash.manage" },
    ],
  },
  {
    label: "Clientes",
    items: [
      { label: "Clientes", href: "/app/clientes", icon: "users", permission: "clients.view" },
      { label: "Clube de assinatura", href: "/app/clube", icon: "crown", permission: "club.view" },
      { label: "Fidelidade", href: "/app/fidelidade", icon: "stamp", permission: "loyalty.view" },
      { label: "Comunicação", href: "/app/comunicacao", icon: "message", permission: "communication.send" },
      { label: "Avaliações", href: "/app/avaliacoes", icon: "star", permission: ["reviews.view", "reviews.own"], labelFor: { barber: "Minhas avaliações" } },
    ],
  },
  {
    label: "Catálogo",
    items: [
      { label: "Serviços", href: "/app/servicos", icon: "scissors", permission: "services.view" },
      { label: "Produtos e estoque", href: "/app/produtos", icon: "package", permission: "products.view" },
    ],
  },
  {
    label: "Gestão",
    items: [
      { label: "Comissões", href: "/app/comissoes", icon: "percent", permission: "commissions.own", labelFor: { barber: "Minhas comissões" } },
      { label: "Financeiro", href: "/app/financeiro", icon: "finance", permission: "finance.view" },
      { label: "Relatórios", href: "/app/relatorios", icon: "chart", permission: ["reports.view", "reports.operational", "reports.own"] },
    ],
  },
  {
    label: "Barbearia",
    items: [
      { label: "Equipe", href: "/app/equipe", icon: "team", permission: "team.view" },
      { label: "Configurações", href: "/app/configuracoes", icon: "settings", permission: "profile.edit" },
    ],
  },
];

const quickActions: { label: string; href: string; permission: Permission }[] = [
  { label: "Agendamento", href: "/app/agenda?novo=1", permission: "agenda.manage_own" },
  { label: "Encaixe na fila", href: "/app/fila?novo=1", permission: "queue.manage" },
  { label: "Comanda", href: "/app/comandas?criar=1", permission: "orders.manage" },
  { label: "Venda de produto", href: "/app/comandas?nova=1", permission: "orders.manage" },
  { label: "Cliente", href: "/app/clientes?novo=1", permission: "clients.create" },
  { label: "Despesa", href: "/app/financeiro?despesa=1", permission: "finance.view" },
];

export function canAny(role: Role, permission: Permission | Permission[]): boolean {
  return Array.isArray(permission) ? permission.some((p) => can(role, p)) : can(role, permission);
}

export function quickActionsFor(role: Role) {
  return quickActions.filter((a) => can(role, a.permission)).map(({ label, href }) => ({ label, href }));
}

export function navigationFor(role: Role): NavGroup[] {
  return groups
    .map((g) => ({
      ...g,
      items: g.items.filter((i) => canAny(role, i.permission)).map((i) => ({ ...i, label: i.labelFor?.[role] ?? i.label })),
    }))
    .filter((g) => g.items.length > 0);
}
