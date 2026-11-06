import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { can } from "@/shared/permissions";
import { QueueView } from "@/web/features/queue/components/queue-view";

export const metadata: Metadata = { title: "Fila de chegada" };

export default async function QueuePage() {
  const ctx = await requireAppContext({ permission: "queue.view" });
  const { entries, staff, services: svc } = await apiServer.queue.getQueuePage();
  return (
    <Suspense>
      <QueueView
        entries={entries}
        staff={staff}
        services={svc}
        canManage={can(ctx.role, "queue.manage")}
        ownStaffId={ctx.role === "barber" ? (ctx.staffMember?.id ?? null) : null}
        enabled={ctx.settings.operationMode !== "appointments"}
      />
    </Suspense>
  );
}
