import type { Metadata } from "next";
import { CheckCircle2, LinkIcon } from "lucide-react";
import { accentStyle } from "@/shared/color";
import { apiServer } from "@/web/api/server";
import { ReviewForm } from "@/web/features/booking/components/review-form";

export const metadata: Metadata = { title: "Avaliar atendimento" };
export const dynamic = "force-dynamic";

export default async function ReviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const page = await apiServer.booking.getReviewPage(token);

  if (!page) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-4 text-center">
        <LinkIcon className="size-8 text-muted-foreground" />
        <h1 className="text-2xl font-semibold">Link de avaliação inválido</h1>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-background" style={accentStyle(page.accentColor)}>
      <div className="mx-auto max-w-md px-4 py-12">
        <h1 className="mb-6 text-center font-display text-3xl">{page.organizationName}</h1>
        {page.alreadyReviewed ? (
          <div className="grid gap-3 text-center">
            <CheckCircle2 className="mx-auto size-12 text-success" />
            <p>Este atendimento já foi avaliado. Obrigado!</p>
          </div>
        ) : (
          <ReviewForm token={token} staffName={page.staffName} googleReviewUrl={page.googleReviewUrl} />
        )}
      </div>
    </div>
  );
}
