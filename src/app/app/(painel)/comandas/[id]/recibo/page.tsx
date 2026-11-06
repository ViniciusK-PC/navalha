import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PrintButton } from "@/web/components/common/print-button";
import { requireAppContext } from "@/web/lib/session";
import { formatCurrency, formatDateTime } from "@/shared/format";
import { apiServer } from "@/web/api/server";

export const metadata: Metadata = { title: "Recibo" };

// Recibo pensado para impressora térmica (80 mm) e também para A4.
export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireAppContext({ permission: "orders.view" });
  const d = await apiServer.orders.getReceiptPage(id);
  if (!d) notFound();
  const org = ctx.organization;

  return (
    <div className="mx-auto max-w-[80mm] bg-white p-4 font-mono text-[12px] leading-snug text-black print:p-0">
      <div className="mb-3 flex justify-end print:hidden">
        <PrintButton />
      </div>
      <p className="text-center text-sm font-bold">{org.name}</p>
      {org.document && <p className="text-center">CPF/CNPJ {org.document}</p>}
      {org.street && (
        <p className="text-center">
          {org.street}
          {org.number && `, ${org.number}`} {org.city && `· ${org.city}`}
        </p>
      )}
      <p className="my-2 border-y border-dashed border-black py-1 text-center">
        Comanda #{d.order.number} · {formatDateTime(d.order.closedAt!)}
      </p>
      {d.client && <p>Cliente: {d.client.fullName}</p>}
      <table className="my-2 w-full">
        <tbody>
          {d.items.map((i) => (
            <tr key={i.id}>
              <td>
                {i.quantity}x {i.description}
                {i.staffName && <div className="text-[10px]">({i.staffName})</div>}
              </td>
              <td className="text-right align-top">{i.coveredBySubscription ? "Clube" : i.loyaltyReward ? "Fidelidade" : formatCurrency(i.totalCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="border-t border-dashed border-black pt-1">
        <p className="flex justify-between">
          <span>Subtotal</span>
          <span>{formatCurrency(d.order.subtotalCents)}</span>
        </p>
        {d.order.discountCents > 0 && (
          <p className="flex justify-between">
            <span>Desconto</span>
            <span>-{formatCurrency(d.order.discountCents)}</span>
          </p>
        )}
        {d.order.tipCents > 0 && (
          <p className="flex justify-between">
            <span>Gorjeta</span>
            <span>{formatCurrency(d.order.tipCents)}</span>
          </p>
        )}
        <p className="flex justify-between text-sm font-bold">
          <span>TOTAL</span>
          <span>{formatCurrency(d.order.totalCents)}</span>
        </p>
        {d.payments.map((p) => (
          <p key={p.id} className="flex justify-between">
            <span>
              {p.label}
              {p.installments > 1 && ` ${p.installments}x`}
            </span>
            <span>{formatCurrency(p.amountCents)}</span>
          </p>
        ))}
        {d.payments.some((p) => p.changeCents > 0) && (
          <p className="flex justify-between">
            <span>Troco</span>
            <span>{formatCurrency(d.payments.reduce((n, p) => n + p.changeCents, 0))}</span>
          </p>
        )}
      </div>
      <p className="mt-3 text-center">Obrigado pela preferência!</p>
      <p className="text-center text-[10px]">Documento sem valor fiscal</p>
    </div>
  );
}
