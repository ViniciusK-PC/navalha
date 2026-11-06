import { redirect } from "next/navigation";

// Atalho: abre a lista de clientes com o formulário de cadastro aberto.
export default function NewClientPage() {
  redirect("/app/clientes?novo=1");
}
