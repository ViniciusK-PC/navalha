export const EXPENSE_CATEGORIES = [
  "rent",
  "energy",
  "water",
  "internet",
  "products",
  "commissions",
  "salaries",
  "marketing",
  "taxes",
  "accounting",
  "maintenance",
  "other",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const expenseCategoryLabels: Record<ExpenseCategory, string> = {
  rent: "Aluguel",
  energy: "Energia",
  water: "Água",
  internet: "Internet",
  products: "Produtos / fornecedores",
  commissions: "Comissões",
  salaries: "Salários",
  marketing: "Marketing",
  taxes: "Impostos",
  accounting: "Contador",
  maintenance: "Manutenção",
  other: "Outros",
};
