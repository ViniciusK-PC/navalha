import type { Metadata } from "next";
import { AutoRefresh } from "@/web/components/common/auto-refresh";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";

export const metadata: Metadata = { title: "Fila — modo TV" };

// Tela cheia para a TV da barbearia: só primeiros nomes e tempo estimado.
export default async function QueueTvPage() {
  const ctx = await requireAppContext({ permission: "queue.view" });
  const entries = await apiServer.queue.getQueueTvPage();
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-sidebar p-8 text-white sm:p-12">
      <AutoRefresh seconds={15} />
      <div className="mb-10 flex items-end justify-between gap-6">
        <h1 className="font-display text-5xl">{ctx.organization.name}</h1>
        <p className="text-2xl text-sidebar-muted">Fila de atendimento</p>
      </div>
      {entries.length === 0 ? (
        <p className="m-auto font-display text-5xl text-sidebar-muted">Sem espera no momento ✂️</p>
      ) : (
        <ol className="grid gap-4">
          {entries.slice(0, 8).map((e, i) => (
            <li key={e.id} className="flex items-center gap-6 rounded-[18px] bg-sidebar-accent px-8 py-5">
              <span className="flex size-16 items-center justify-center rounded-full bg-primary text-3xl font-bold text-primary-foreground tabular-nums">
                {i + 1}
              </span>
              <span className="flex-1 text-4xl font-semibold">{e.displayName.split(" ")[0]}</span>
              <span className="text-3xl tabular-nums text-sidebar-primary">
                {e.estimatedWaitMin === 0 ? "Agora" : `~${e.estimatedWaitMin} min`}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
