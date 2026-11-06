import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/web/components/common/page-header";
import { requireAppContext } from "@/web/lib/session";
import { ImportClients } from "@/web/features/clients/components/import-clients";

export const metadata: Metadata = { title: "Importar clientes" };

export default async function ImportClientsPage() {
  const ctx = await requireAppContext({ permission: "clients.create" });
  if (ctx.role === "barber") redirect("/app/clientes?erro=permissao");
  return (
    <>
      <Link href="/app/clientes" className="mb-4 flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Clientes
      </Link>
      <PageHeader title="Importar clientes" description="Traga sua lista de clientes de uma planilha em poucos cliques." />
      <ImportClients />
    </>
  );
}
