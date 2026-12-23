import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/app/page";
import { ReceiveForm } from "@/components/app/receive-form";
import { getDb } from "@/db";
import { canMoveTo, orderName } from "@/lib/orders";
import { orNotFound } from "@/server/page";
import { getOrder } from "@/server/services/orders";
import { requirePageAccess } from "@/server/session";

export const metadata: Metadata = { title: "Receive delivery" };

export default async function ReceivePage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx, workspace } = await requirePageAccess("orders.receive");
  const { id } = await params;
  const db = await getDb();
  const { order, supplier, location, items } = await orNotFound(id, () => getOrder(db, ctx, id));
  if (!canMoveTo(order.status, "received")) redirect(`/orders/${id}`);
  const lines = items
    .filter((item) => item.receivedQuantity < item.quantity)
    .map((item) => ({
      id: item.id,
      name: item.name,
      sku: item.sku,
      left: item.quantity - item.receivedQuantity,
      unitCostMinor: item.unitCostMinor,
    }));
  return (
    <>
      <PageHeader
        title="Receive delivery"
        description={`From ${supplier.name}. It goes into stock at ${location.name}.`}
        back={{ href: `/orders/${id}`, label: orderName(order.number) }}
      />
      <ReceiveForm orderId={id} version={order.version} currency={workspace.currency} lines={lines} />
    </>
  );
}
