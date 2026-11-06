import Link from "next/link";
import { Logo } from "@/web/components/common/logo";

export function LegalPage({
  title,
  updatedAt,
  sections,
}: {
  title: string;
  updatedAt: string;
  sections: { heading: string; paragraphs: string[] }[];
}) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Link href="/" aria-label="Navalha — início">
        <Logo />
      </Link>
      <h1 className="mt-8 text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">Última atualização: {updatedAt}</p>
      <div className="mt-6 rounded-[10px] border border-warning/30 bg-warning-soft p-4 text-sm">
        Modelo de referência. Antes de vender o Navalha, revise este texto com um advogado.
      </div>
      <div className="mt-8 grid gap-8">
        {sections.map((s) => (
          <section key={s.heading}>
            <h2 className="text-lg font-semibold">{s.heading}</h2>
            {s.paragraphs.map((p) => (
              <p key={p.slice(0, 40)} className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
                {p}
              </p>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
