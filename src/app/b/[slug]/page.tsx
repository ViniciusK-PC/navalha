import { Scissors } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { Button } from "@/web/components/ui/button";
import { accentStyle } from "@/shared/color";
import { BookingPage } from "@/web/features/booking/components/booking-page";
import { apiServer } from "@/web/api/server";

const getPage = cache((slug: string) => apiServer.booking.getPublicPage(slug));

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPage(slug);
  if (!page) return { title: "Barbearia não encontrada" };
  return {
    title: `${page.organization.name} — Agende seu horário`,
    description: page.organization.description ?? `Agende online na ${page.organization.name}.`,
  };
}

export default async function PublicBookingRoute({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = await getPage(slug);

  if (!page) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
        <Scissors className="size-10 text-muted-foreground" />
        <h1 className="text-2xl font-semibold">Barbearia não encontrada</h1>
        <p className="text-sm text-muted-foreground">Confira o link com a barbearia.</p>
        <Button asChild variant="outline">
          <Link href="/">Ir para o Navalha</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-background" style={accentStyle(page.organization.accentColor)}>
      <BookingPage page={page} />
      <footer className="pb-28 pt-4 text-center text-xs text-muted-foreground">
        Agendamento por{" "}
        <Link href="/" className="font-medium hover:underline">
          Navalha
        </Link>
      </footer>
    </div>
  );
}
