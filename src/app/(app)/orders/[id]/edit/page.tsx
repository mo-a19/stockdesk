import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OrderForm } from "@/components/app/order-form";
import { PageHeader } from "@/components/app/page";
import { getDb } from "@/db";
import { orderName } from "@/lib/orders";
import { orNotFound } from "@/server/page";
import { listActiveLocations } from "@/server/services/locations";
import { getOrder, getOrderChoices } from "@/server/services/orders";
import { listProductChoices } from "@/server/services/suppliers";
import { requirePageAccess } from "@/server/session";

export const metadata: Metadata = { title: "Edit order" };

export default async function EditOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx, workspace } = await requirePageAccess("orders.manage");
  const { id } = await params;
  const db = await getDb();
  const { order, items } = await orNotFound(id, () => getOrder(db, ctx, id));
  if (order.status !== "draft") redirect(`/orders/${id}`);
  const { suppliers, prices } = await getOrderChoices(db, ctx);
  const products = await listProductChoices(db, ctx);
  const locations = await listActiveLocations(db, ctx);
  const { supplierId, locationId, notes, version } = order;
  return (
    <>
      <PageHeader title={`Edit ${orderName(order.number)}`} back={{ href: `/orders/${id}`, label: orderName(order.number) }} />
      <OrderForm
        {...{ suppliers, prices, products, locations }}
        currency={workspace.currency}
        initial={{ supplierId, locationId, notes, items, expectedOn: order.expectedOn ?? "" }}
        editing={{ orderId: id, version }}
      />
    </>
  );
}
