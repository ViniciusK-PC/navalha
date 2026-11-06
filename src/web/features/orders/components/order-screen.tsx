"use client";

import {
  ArrowLeft,
  Award,
  Crown,
  Gift,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  Receipt,
  Star,
  Trash2,
  Wallet,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Field } from "@/web/components/common/field";
import { MoneyInput } from "@/web/components/common/masked-inputs";
import { StatusBadge } from "@/web/components/common/status-badge";
import { Button } from "@/web/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/web/components/ui/card";
import { Checkbox } from "@/web/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/web/components/ui/dialog";
import { Input } from "@/web/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/web/components/ui/select";
import { Textarea } from "@/web/components/ui/textarea";
import { centsToInput, formatCurrency, formatDateTime, parseCurrencyToCents } from "@/shared/format";
import { whatsappLink } from "@/shared/whatsapp";
import { ClientPicker } from "@/web/features/clients/components/client-picker";
import type { OrderDetail } from "@/api/modules/orders/queries";
import { PaymentDialog } from "@/web/features/orders/components/payment-dialog";
import { api } from "@/web/api/browser";

type Item = OrderDetail["items"][number];

export function OrderScreen({
  detail,
  canCheckout,
  isAdmin,
  isBarber,
  ownStaffId,
}: {
  detail: OrderDetail;
  canCheckout: boolean;
  isAdmin: boolean;
  isBarber: boolean;
  ownStaffId: string | null;
}) {
  const { order } = detail;
  const open = order.status === "open";
  const [pending, start] = useTransition();
  const [serviceId, setServiceId] = useState("");
  const [serviceStaff, setServiceStaff] = useState(ownStaffId ?? detail.barbers[0]?.id ?? "");
  const [productId, setProductId] = useState("");
  const [productQty, setProductQty] = useState("1");
  const [editing, setEditing] = useState<Item | null>(null);
  const [paying, setPaying] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [discount, setDiscount] = useState(centsToInput(order.discountCents));
  const [discountReason, setDiscountReason] = useState(order.discountReason ?? "");
  const [tip, setTip] = useState(centsToInput(order.tipCents));
  const [tipStaff, setTipStaff] = useState(order.tipStaffId ?? detail.items.find((i) => i.staffMemberId)?.staffMemberId ?? detail.barbers[0]?.id ?? "");

  useEffect(() => {
    setDiscount(centsToInput(order.discountCents));
    setTip(centsToInput(order.tipCents));
  }, [order.discountCents, order.tipCents]);

  function run(p: Promise<{ ok: boolean; message?: string; error?: string }>, success?: string) {
    start(async () => {
      const r = await p;
      if (r.ok) {
        if (success ?? r.message) toast.success(success ?? r.message);
      } else toast.error(r.error);
    });
  }

  const statusTone = order.status === "open" ? "gold" : order.status === "closed" ? "success" : "neutral";
  const statusLabel = order.status === "open" ? "Aberta" : order.status === "closed" ? "Fechada" : "Cancelada";
  const receiptText = [
    `Recibo ${detail.organizationName} · Comanda #${order.number}`,
    ...detail.items.map((i) => `${i.quantity}x ${i.description} — ${i.coveredBySubscription ? "Clube" : formatCurrency(i.totalCents)}`),
    order.discountCents ? `Desconto: -${formatCurrency(order.discountCents)}` : "",
    order.tipCents ? `Gorjeta: ${formatCurrency(order.tipCents)}` : "",
    `Total: ${formatCurrency(order.totalCents)}`,
    detail.reviewUrl ? `\nAvalie seu atendimento: ${detail.reviewUrl}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <div className="grid gap-6">
      <Link href="/app/comandas" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Comandas
      </Link>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">Comanda #{order.number}</h1>
            <StatusBadge tone={statusTone}>{statusLabel}</StatusBadge>
          </div>
          <p className="text-sm text-muted-foreground">
            Aberta em {formatDateTime(order.createdAt)}
            {detail.openedByName && ` por ${detail.openedByName}`}
            {order.closedAt && ` · fechada em ${formatDateTime(order.closedAt)}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {order.status === "closed" && (
            <>
              <Button asChild variant="outline">
                <Link href={`/app/comandas/${order.id}/recibo`} target="_blank">
                  <Printer className="size-4" /> Imprimir recibo
                </Link>
              </Button>
              {detail.client?.phone && (
                <Button asChild variant="outline">
                  <a href={whatsappLink(detail.client.phone, receiptText)} target="_blank" rel="noopener noreferrer">
                    <MessageCircle className="size-4" /> Enviar recibo no WhatsApp
                  </a>
                </Button>
              )}
              {detail.client?.phone && detail.reviewUrl && (
                <Button asChild variant="outline">
                  <a
                    href={whatsappLink(detail.client.phone, `Valeu pela visita, ${detail.client.fullName.split(" ")[0]}! Como foi seu atendimento? ${detail.reviewUrl}`)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Star className="size-4" /> Pedir avaliação
                  </a>
                </Button>
              )}
            </>
          )}
          {(open || (order.status === "closed" && isAdmin)) && (
            <Button variant="outline" className="text-destructive" onClick={() => setCancelling(true)}>
              <XCircle className="size-4" /> Cancelar comanda
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="grid content-start gap-4">
          <Card>
            <CardContent className="grid gap-3 p-4">
              {detail.client ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/app/clientes/${detail.client.id}`} className="font-medium hover:underline">
                    {detail.client.fullName}
                  </Link>
                  {detail.subscription && (
                    <StatusBadge tone={detail.subscription.status === "active" ? "gold" : "danger"}>
                      <Crown className="size-3" /> {detail.subscription.planName}
                      {detail.subscription.status !== "active" && " (pendente)"}
                    </StatusBadge>
                  )}
                  {detail.loyalty && (
                    <StatusBadge tone="violet">
                      <Award className="size-3" /> {detail.loyalty.stamps}/{detail.loyalty.required} selos
                      {detail.loyalty.rewards > 0 && ` · ${detail.loyalty.rewards} recompensa(s)`}
                    </StatusBadge>
                  )}
                </div>
              ) : open && !order.appointmentId ? (
                <Field label="Cliente (opcional)">
                  <ClientPicker
                    value={null}
                    onChange={(c) =>
                      c &&
                      run(
                        api.orders.updateOrderAdjustments({
                          orderId: order.id,
                          discountCents: order.discountCents,
                          discountReason: order.discountReason ?? "",
                          tipCents: order.tipCents,
                          tipStaffId: order.tipStaffId,
                          clientId: c.id,
                        }),
                        "Cliente adicionado à comanda.",
                      )
                    }
                  />
                </Field>
              ) : (
                <p className="text-sm text-muted-foreground">Venda balcão (sem cliente).</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Itens</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              {detail.items.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum item ainda. Adicione serviços e produtos abaixo.</p>
              ) : (
                <ul className="divide-y rounded-[10px] border">
                  {detail.items.map((it) => (
                    <li key={it.id} className="flex items-center gap-3 p-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">
                          {it.quantity > 1 && `${it.quantity}x `}
                          {it.description}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {it.itemType === "service" ? "Serviço" : "Produto"}
                          {it.staffName && ` · ${it.staffName}`}
                          {it.discountCents > 0 && ` · desconto ${formatCurrency(it.discountCents)}`}
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {it.coveredBySubscription && (
                            <StatusBadge tone="gold">
                              <Crown className="size-3" /> Coberto pelo clube
                            </StatusBadge>
                          )}
                          {it.loyaltyReward && (
                            <StatusBadge tone="violet">
                              <Gift className="size-3" /> Recompensa fidelidade
                            </StatusBadge>
                          )}
                        </div>
                      </div>
                      <span className="font-semibold tabular-nums">{formatCurrency(it.totalCents)}</span>
                      {open && (
                        <div className="flex">
                          <Button variant="ghost" size="icon-sm" aria-label={`Editar ${it.description}`} onClick={() => setEditing(it)}>
                            <Pencil className="size-4" />
                          </Button>
                          <Button variant="ghost" size="icon-sm" aria-label={`Remover ${it.description}`} disabled={pending} onClick={() => run(api.orders.removeItem(it.id))}>
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {open && (
                <div className="grid gap-3 border-t pt-3">
                  <div className="grid gap-2 sm:grid-cols-[1fr_180px_auto]">
                    <Select value={serviceId} onValueChange={setServiceId}>
                      <SelectTrigger className="w-full" aria-label="Serviço">
                        <SelectValue placeholder="Adicionar serviço" />
                      </SelectTrigger>
                      <SelectContent>
                        {detail.services.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.name} · {formatCurrency(s.priceCents)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {!isBarber && (
                      <Select value={serviceStaff} onValueChange={setServiceStaff}>
                        <SelectTrigger className="w-full" aria-label="Barbeiro do serviço">
                          <SelectValue placeholder="Barbeiro" />
                        </SelectTrigger>
                        <SelectContent>
                          {detail.barbers.map((b) => (
                            <SelectItem key={b.id} value={b.id}>
                              {b.nickname || b.fullName}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                    <Button
                      variant="outline"
                      disabled={!serviceId || pending}
                      onClick={() =>
                        start(async () => {
                          const r = await api.orders.addServiceItem({ orderId: order.id, serviceId, staffMemberId: serviceStaff || null });
                          if (r.ok) {
                            toast.success(r.data.covered ? "Serviço adicionado — coberto pelo clube." : "Serviço adicionado.");
                            setServiceId("");
                          } else toast.error(r.error);
                        })
                      }
                    >
                      <Plus className="size-4" /> Serviço
                    </Button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-[1fr_80px_auto]">
                    <Select value={productId} onValueChange={setProductId}>
                      <SelectTrigger className="w-full" aria-label="Produto">
                        <SelectValue placeholder="Adicionar produto" />
                      </SelectTrigger>
                      <SelectContent>
                        {detail.products.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name} · {formatCurrency(p.priceCents)} · {p.stock} em estoque
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Input type="number" min={1} value={productQty} onChange={(e) => setProductQty(e.target.value)} aria-label="Quantidade" />
                    <Button
                      variant="outline"
                      disabled={!productId || pending}
                      onClick={() =>
                        start(async () => {
                          const r = await api.orders.addProductItem({ orderId: order.id, productId, quantity: Number(productQty) || 1, staffMemberId: serviceStaff || null });
                          if (r.ok) {
                            toast.success("Produto adicionado.");
                            setProductId("");
                            setProductQty("1");
                          } else toast.error(r.error);
                        })
                      }
                    >
                      <Plus className="size-4" /> Produto
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid content-start gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Receipt className="size-4" /> Resumo
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              <Row label="Subtotal" value={formatCurrency(order.subtotalCents)} />
              {open ? (
                <div className="grid gap-2 rounded-[10px] border p-3">
                  <Field label="Desconto">
                    <MoneyInput value={discount} onChange={setDiscount} />
                  </Field>
                  {parseCurrencyToCents(discount) > 0 && (
                    <Input placeholder="Motivo do desconto" value={discountReason} onChange={(e) => setDiscountReason(e.target.value)} aria-label="Motivo do desconto" />
                  )}
                  <Field label="Gorjeta">
                    <MoneyInput value={tip} onChange={setTip} />
                  </Field>
                  {parseCurrencyToCents(tip) > 0 && (
                    <Select value={tipStaff} onValueChange={setTipStaff}>
                      <SelectTrigger className="w-full" aria-label="Gorjeta para">
                        <SelectValue placeholder="Gorjeta para" />
                      </SelectTrigger>
                      <SelectContent>
                        {detail.barbers.map((b) => (
                          <SelectItem key={b.id} value={b.id}>
                            {b.nickname || b.fullName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pending}
                    onClick={() =>
                      run(
                        api.orders.updateOrderAdjustments({
                          orderId: order.id,
                          discountCents: parseCurrencyToCents(discount),
                          discountReason,
                          tipCents: parseCurrencyToCents(tip),
                          tipStaffId: parseCurrencyToCents(tip) > 0 ? tipStaff || null : null,
                        }),
                      )
                    }
                  >
                    Aplicar desconto e gorjeta
                  </Button>
                </div>
              ) : (
                <>
                  {order.discountCents > 0 && <Row label={`Desconto${order.discountReason ? ` (${order.discountReason})` : ""}`} value={`-${formatCurrency(order.discountCents)}`} />}
                  {order.tipCents > 0 && <Row label="Gorjeta" value={formatCurrency(order.tipCents)} />}
                </>
              )}
              <div className="flex items-center justify-between border-t pt-3">
                <span className="font-medium">Total</span>
                <span className="text-2xl font-semibold tabular-nums">{formatCurrency(order.totalCents)}</span>
              </div>
              {detail.payments.length > 0 && (
                <ul className="grid gap-1 border-t pt-3 text-sm">
                  {detail.payments.map((p) => (
                    <li key={p.id} className="flex justify-between tabular-nums">
                      <span>
                        {p.label}
                        {p.installments > 1 && ` (${p.installments}x)`}
                        {p.changeCents > 0 && ` · troco ${formatCurrency(p.changeCents)}`}
                      </span>
                      <span>{formatCurrency(p.amountCents)}</span>
                    </li>
                  ))}
                </ul>
              )}
              {order.status === "cancelled" && order.cancelReason && (
                <p className="rounded-[10px] bg-muted p-3 text-sm">Cancelada: {order.cancelReason}</p>
              )}
              {open &&
                (canCheckout ? (
                  detail.requireOpenCash && !detail.cashOpen ? (
                    <div className="grid gap-2 rounded-[10px] bg-warning-soft p-3 text-sm text-warning">
                      Abra o caixa para receber pagamentos.
                      <Button asChild size="sm" variant="outline">
                        <Link href="/app/caixa">
                          <Wallet className="size-4" /> Abrir caixa
                        </Link>
                      </Button>
                    </div>
                  ) : (
                    <Button size="lg" onClick={() => setPaying(true)} disabled={detail.items.length === 0 && order.tipCents === 0}>
                      <Wallet className="size-4" /> Receber pagamento
                    </Button>
                  )
                ) : (
                  <p className="text-sm text-muted-foreground">A recepção recebe o pagamento e fecha esta comanda.</p>
                ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {editing && <EditItemDialog item={editing} detail={detail} isAdmin={isAdmin} isBarber={isBarber} onClose={() => setEditing(null)} />}
      {paying && <PaymentDialog open={paying} onOpenChange={setPaying} detail={detail} isAdmin={isAdmin} />}

      <Dialog open={cancelling} onOpenChange={setCancelling}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancelar a comanda #{order.number}?</DialogTitle>
            <DialogDescription>
              {order.status === "closed"
                ? "Pagamentos, comissões, estoque, selos e uso do clube serão estornados."
                : "A comanda aberta será descartada."}
            </DialogDescription>
          </DialogHeader>
          <Textarea rows={2} placeholder="Motivo" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} aria-label="Motivo do cancelamento" />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCancelling(false)}>
              Voltar
            </Button>
            <Button
              variant="destructive"
              disabled={!cancelReason.trim() || pending}
              onClick={() => {
                run(api.orders.cancelOrder(order.id, cancelReason));
                setCancelling(false);
              }}
            >
              Cancelar comanda
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm tabular-nums">
      <span className="text-muted-foreground">{label}</span>
      <span>{value}</span>
    </div>
  );
}

function EditItemDialog({
  item,
  detail,
  isAdmin,
  isBarber,
  onClose,
}: {
  item: Item;
  detail: OrderDetail;
  isAdmin: boolean;
  isBarber: boolean;
  onClose: () => void;
}) {
  const [qty, setQty] = useState(String(item.quantity));
  const [price, setPrice] = useState(centsToInput(item.unitPriceCents));
  const [discount, setDiscount] = useState(centsToInput(item.discountCents));
  const [staffId, setStaffId] = useState(item.staffMemberId ?? "");
  const [covered, setCovered] = useState(item.coveredBySubscription);
  const [reward, setReward] = useState(item.loyaltyReward);
  const [pending, start] = useTransition();

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{item.description}</DialogTitle>
          <DialogDescription>Quantidade, desconto e quem atendeu.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-3 gap-3">
            <Field label="Qtd.">
              <Input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} disabled={item.itemType === "service"} />
            </Field>
            <Field label="Preço unitário">
              <MoneyInput value={price} onChange={setPrice} disabled={!isAdmin} />
            </Field>
            <Field label="Desconto">
              <MoneyInput value={discount} onChange={setDiscount} disabled={covered || reward} />
            </Field>
          </div>
          {!isBarber && (
            <Field label={item.itemType === "service" ? "Barbeiro" : "Vendido por"}>
              <Select value={staffId || "__none"} onValueChange={(v) => setStaffId(v === "__none" ? "" : v)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none">Ninguém (sem comissão)</SelectItem>
                  {detail.barbers.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.nickname || b.fullName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
          {item.itemType === "service" && detail.subscription && (
            <label className="flex items-center gap-3 text-sm">
              <Checkbox checked={covered} onCheckedChange={(v) => setCovered(v === true)} />
              Coberto pelo clube ({detail.subscription.planName})
            </label>
          )}
          {item.itemType === "service" && detail.loyalty && detail.loyalty.rewards > 0 && (
            <label className="flex items-center gap-3 text-sm">
              <Checkbox checked={reward} onCheckedChange={(v) => setReward(v === true)} />
              Usar recompensa do cartão fidelidade (grátis)
            </label>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await api.orders.updateItem({
                  itemId: item.id,
                  quantity: Number(qty) || 1,
                  unitPriceCents: parseCurrencyToCents(price),
                  discountCents: parseCurrencyToCents(discount),
                  staffMemberId: staffId || null,
                  coveredBySubscription: covered,
                  loyaltyReward: reward,
                });
                if (r.ok) {
                  toast.success("Item atualizado.");
                  onClose();
                } else toast.error(r.error);
              })
            }
          >
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
