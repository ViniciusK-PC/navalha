import { Scissors } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { accentStyle } from "@/shared/color";
import { requirePortalContext } from "@/web/lib/session";
import { PortalBottomNav, PortalTopNav } from "@/web/features/portal/components/portal-nav";
import { ViewAsBanner } from "@/web/features/view-as/components/view-as-banner";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { default: "Minha área", template: "%s · Minha área" } };

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requirePortalContext();
  const org = ctx.organization;
  return (
    <div className="min-h-dvh bg-background" style={accentStyle(org.accentColor)}>
      {ctx.preview && <ViewAsBanner name={ctx.client.fullName} roleLabel="Cliente" />}
      <header className="sticky top-0 z-30 border-b bg-card/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-2.5">
          <Link href="/cliente" className="flex min-w-0 items-center gap-2">
            <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-muted">
              {org.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={org.logoUrl} alt="" className="size-full object-cover" />
              ) : (
                <Scissors className="size-4 text-muted-foreground" />
              )}
            </span>
            <span className="truncate font-semibold">{org.name}</span>
          </Link>
          <PortalTopNav organizations={ctx.organizations} currentId={org.id} />
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 pb-28 pt-5 md:pb-10">{children}</main>
      <PortalBottomNav />
    </div>
  );
}
