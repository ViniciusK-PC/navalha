// Permissões por papel. A interface usa para esconder itens; o servidor usa para bloquear.

export type Role = "admin" | "receptionist" | "barber" | "client";

export type Permission =
  | "dashboard.view"
  | "team.view"
  | "team.manage"
  | "services.view"
  | "services.manage"
  | "settings.organization"
  | "settings.billing"
  | "profile.edit"
  | "clients.view"
  | "clients.create"
  | "clients.edit"
  | "clients.preferences"
  | "clients.export"
  | "clients.delete"
  | "agenda.view"
  | "agenda.manage_all"
  | "agenda.manage_own"
  | "queue.view"
  | "queue.manage"
  | "orders.view"
  | "orders.manage"
  | "orders.checkout"
  | "orders.cancel"
  | "cash.manage"
  | "products.view"
  | "products.manage"
  | "stock.entry"
  | "club.view"
  | "club.sell"
  | "club.manage"
  | "loyalty.view"
  | "loyalty.manage"
  | "commissions.own"
  | "commissions.manage"
  | "finance.view"
  | "communication.send"
  | "communication.manage"
  | "reviews.view"
  | "reviews.own"
  | "reports.view"
  | "reports.operational"
  | "reports.own";

const matrix: Record<Role, Permission[]> = {
  admin: [
    "dashboard.view",
    "team.view",
    "team.manage",
    "services.view",
    "services.manage",
    "settings.organization",
    "settings.billing",
    "profile.edit",
    "clients.view",
    "clients.create",
    "clients.edit",
    "clients.preferences",
    "clients.export",
    "clients.delete",
    "agenda.view",
    "agenda.manage_all",
    "agenda.manage_own",
    "queue.view",
    "queue.manage",
    "orders.view",
    "orders.manage",
    "orders.checkout",
    "orders.cancel",
    "cash.manage",
    "products.view",
    "products.manage",
    "stock.entry",
    "club.view",
    "club.sell",
    "club.manage",
    "loyalty.view",
    "loyalty.manage",
    "commissions.own",
    "commissions.manage",
    "finance.view",
    "communication.send",
    "communication.manage",
    "reviews.view",
    "reviews.own",
    "reports.view",
    "reports.operational",
    "reports.own",
  ],
  receptionist: [
    "dashboard.view",
    "team.view",
    "services.view",
    "profile.edit",
    "clients.view",
    "clients.create",
    "clients.edit",
    "clients.preferences",
    "agenda.view",
    "agenda.manage_all",
    "agenda.manage_own",
    "queue.view",
    "queue.manage",
    "orders.view",
    "orders.manage",
    "orders.checkout",
    "cash.manage",
    "products.view",
    "stock.entry",
    "club.view",
    "club.sell",
    "loyalty.view",
    "communication.send",
    "reviews.view",
    "reports.operational",
  ],
  barber: [
    "dashboard.view",
    "services.view",
    "profile.edit",
    "clients.view",
    "clients.create",
    "clients.preferences",
    "agenda.view",
    "agenda.manage_own",
    "queue.view",
    "orders.view",
    "orders.manage",
    "products.view",
    "club.view",
    "loyalty.view",
    "commissions.own",
    "communication.send",
    "reviews.own",
    "reports.own",
  ],
  client: ["profile.edit"],
};

export function can(role: Role, permission: Permission): boolean {
  return matrix[role].includes(permission);
}

export function isStaffRole(role: Role): boolean {
  return role !== "client";
}

/** Regras que dependem das configurações da barbearia (Configurações › Equipe e permissões). */
export type PermissionSettings = {
  barbersSeeClientPhone: boolean;
  barbersCanCheckout: boolean;
  barbersCanBlockTime: boolean;
  barbersSeeTotalRevenue: boolean;
};

export function canSeeClientContact(role: Role, settings: PermissionSettings): boolean {
  return role === "admin" || role === "receptionist" || (role === "barber" && settings.barbersSeeClientPhone);
}

export function canCheckout(role: Role, settings: PermissionSettings): boolean {
  return can(role, "orders.checkout") || (role === "barber" && settings.barbersCanCheckout);
}

export function canBlockOwnTime(role: Role, settings: PermissionSettings): boolean {
  return role !== "barber" || settings.barbersCanBlockTime;
}
