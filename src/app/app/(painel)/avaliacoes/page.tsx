import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PeriodPicker } from "@/web/components/common/period-picker";
import { requireAppContext } from "@/web/lib/session";
import { apiServer } from "@/web/api/server";
import { can } from "@/shared/permissions";
import { periodFromParams } from "@/shared/periods";
import { ReviewsView } from "@/web/features/reviews/components/reviews-view";

export const metadata: Metadata = { title: "Avaliações" };

export default async function ReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ de?: string; ate?: string; periodo?: string; barbeiro?: string; nota?: string }>;
}) {
  const ctx = await requireAppContext();
  const all = can(ctx.role, "reviews.view");
  if (!all && !can(ctx.role, "reviews.own")) redirect("/app?erro=permissao");
  const sp = await searchParams;
  const period = periodFromParams(sp, "3-meses");
  const rating = Number(sp.nota);
  const data = await apiServer.reviews.getReviewsPage({
    ...period,
    staffId: sp.barbeiro,
    rating: rating >= 1 && rating <= 5 ? rating : undefined,
  });

  return (
    <Suspense>
      <ReviewsView
        items={data.list.map((r) => ({ ...r.review, clientName: r.clientName, staffName: r.staffName }))}
        total={data.total}
        average={data.average}
        distribution={data.distribution}
        perStaff={data.perStaff}
        tags={data.tags}
        staff={data.staff}
        canPublish={can(ctx.role, "settings.organization")}
        canNote={all}
        ownOnly={!all}
        periodPicker={<PeriodPicker from={period.from} to={period.to} presets={["mes", "mes-passado", "3-meses", "ano"]} />}
      />
    </Suspense>
  );
}
