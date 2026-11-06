import { SearchX } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/web/components/common/logo";
import { Button } from "@/web/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 text-center">
      <Logo />
      <div className="flex size-16 items-center justify-center rounded-full bg-primary-soft text-accent-text">
        <SearchX className="size-7" aria-hidden />
      </div>
      <div>
        <h1 className="text-2xl font-semibold">Página não encontrada</h1>
        <p className="mt-2 text-sm text-muted-foreground">O endereço pode estar errado ou a página foi removida.</p>
      </div>
      <Button asChild>
        <Link href="/">Voltar ao início</Link>
      </Button>
    </div>
  );
}
