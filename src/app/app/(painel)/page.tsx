import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingLinkCard } from "@/web/components/common/booking-link-card";
import { UrlToasts } from "@/web/components/common/url-toasts";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { formatLongDate, greeting } from "@/shared/format";
import { GettingStarted } from "@/web/features/dashboard/getting-started";
import { AdminHome, BarberHome, DeskHome } from "@/web/features/dashboard/components/homes";
import { DemoDataCard } from "@/web/features/demo/components/demo-data-card";

export const metadata: Metadata = { title: "Início" };

const toastMessages = {
  "erro=permissao": { type: "error" as const, text: "Você não tem permissão para acessar esta página." },
  "bem-vindo=1": { type: "success" as const, text: "Tudo pronto! Bem-vindo ao Navalha." },
};

export default async function HomePage() {
  const ctx = await requireAppContext({ permission: "dashboard.view" });
  const orgId = ctx.organization.id;
  const checklist = ctx.role === "admin" ? await apiServer.dashboard.getGettingStarted() : [];
  const firstSteps = checklist.some((c) => !c.done);

  return (
    <div className="grid gap-6">
      <Suspense>
        <UrlToasts messages={toastMessages} />
      </Suspense>

      <div>
        <p className="text-sm capitalize text-muted-foreground">{formatLongDate()}</p>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">
          {greeting()}, {ctx.user.fullName.split(" ")[0]}
        </h1>
      </div>

      {ctx.role === "admin" && <GettingStarted items={checklist} orgId={orgId} />}
      {ctx.role === "admin" && firstSteps && <DemoDataCard compact />}
      {ctx.role !== "barber" && <BookingLinkCard slug={ctx.organization.slug} />}

      {ctx.role === "admin" && <AdminHome ctx={ctx} data={await apiServer.dashboard.getAdminHome()} />}
      {ctx.role === "receptionist" && <DeskHome ctx={ctx} data={await apiServer.dashboard.getDeskHome()} />}
      {ctx.role === "barber" && <BarberHome ctx={ctx} data={await apiServer.dashboard.getBarberHome()} />}
    </div>
  );
}
