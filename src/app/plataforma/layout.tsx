import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/web/components/common/logo";
import { notFound, redirect } from "next/navigation";
import { apiServer } from "@/web/api/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { default: "Plataforma", template: "%s · Plataforma" }, robots: { index: false } };

export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  const access = await apiServer.platform.getPlatformAccess();
  if (!access.loggedIn) redirect("/entrar?redirect=/plataforma");
  if (!access.allowed) notFound();
  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/plataforma" className="flex items-center gap-2">
            <Logo />
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">Plataforma</span>
          </Link>
          <span className="text-sm text-muted-foreground">{access.email}</span>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
