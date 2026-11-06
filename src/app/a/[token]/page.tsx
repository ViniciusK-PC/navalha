import type { Metadata } from "next";
import { LinkIcon } from "lucide-react";
import { accentStyle } from "@/shared/color";
import { apiServer } from "@/web/api/server";
import { ManageAppointment } from "@/web/features/booking/components/manage-appointment";

export const metadata: Metadata = { title: "Meu agendamento" };
export const dynamic = "force-dynamic";

export default async function ManagePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const page = await apiServer.booking.getManagePage(token);

  if (!page) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-4 text-center">
        <LinkIcon className="size-8 text-muted-foreground" />
        <h1 className="text-2xl font-semibold">Link inválido ou expirado</h1>
        <p className="text-sm text-muted-foreground">Fale com a barbearia para conferir seu horário.</p>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-background" style={accentStyle(page.accentColor)}>
      <div className="mx-auto max-w-md px-4 py-10">
        <ManageAppointment data={page.data} />
        <p className="mt-6 text-center text-sm text-muted-foreground">
          {page.clientHasAccount ? (
            <a href="/cliente" className="font-medium text-accent-text hover:underline">
              Abrir minha área de cliente
            </a>
          ) : (
            <>
              Agende de novo com um toque:{" "}
              <a href={`/cliente/criar-conta?t=${encodeURIComponent(token)}`} className="font-medium text-accent-text hover:underline">
                criar minha conta
              </a>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
