import { PageHeader } from "@/web/components/common/page-header";
import { requireAppContext } from "@/web/lib/session";
import { can } from "@/shared/permissions";
import { SettingsNav } from "@/web/features/settings/components/settings-nav";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireAppContext({ permission: "profile.edit" });
  const admin = can(ctx.role, "settings.organization");
  const items = [
    { href: "/app/configuracoes/perfil", label: "Meu perfil", show: true },
    { href: "/app/configuracoes/notificacoes", label: "Notificações", show: true },
    { href: "/app/configuracoes/barbearia", label: "Barbearia", show: admin },
    { href: "/app/configuracoes/identidade-visual", label: "Identidade visual", show: admin },
    { href: "/app/configuracoes/agendamento", label: "Agendamento online", show: admin },
    { href: "/app/configuracoes/pagamentos", label: "Pagamentos", show: admin },
    { href: "/app/configuracoes/comissoes", label: "Comissões", show: admin },
    { href: "/app/configuracoes/clube-fidelidade", label: "Clube e fidelidade", show: admin },
    { href: "/app/configuracoes/permissoes", label: "Equipe e permissões", show: can(ctx.role, "team.manage") },
    { href: "/app/configuracoes/integracoes", label: "Integrações", show: admin },
    { href: "/app/configuracoes/assinatura", label: "Assinatura Navalha", show: can(ctx.role, "settings.billing") },
    { href: "/app/configuracoes/dados", label: "Dados e privacidade", show: admin },
  ]
    .filter((i) => i.show)
    .map(({ href, label }) => ({ href, label }));

  return (
    <>
      <PageHeader title="Configurações" description={admin ? "Tudo sobre a sua barbearia, a equipe e a sua conta." : "Sua conta e seus avisos."} />
      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <SettingsNav items={items} />
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </>
  );
}
