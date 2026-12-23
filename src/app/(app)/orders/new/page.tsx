import { Truck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { OrderForm, type OrderFormValues } from "@/components/app/order-form";
import { EmptyState, PageHeader, Panel } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { orderName } from "@/lib/orders";
import { readParams, type SearchParams } from "@/lib/params";
import { orNotFound } from "@/server/page";
import { listActiveLocations } from "@/server/services/locations";
import { getOrder, getOrderChoices } from "@/server/services/orders";
import { listProductChoices } from "@/server/services/suppliers";
import { requirePageAccess } from "@/server/session";

export const metadata: Metadata = { title: "New order" };

export default async function NewOrderPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx, workspace } = await requirePageAccess("orders.manage");
  const params = await readParams(searchParams);
  const db = await getDb();
  const { suppliers, prices } = await getOrderChoices(db, ctx);
  const products = await listProductChoices(db, ctx);
  const locations = await listActiveLocations(db, ctx);
  const copyId = params.id("copy");
  const copied = copyId ? await orNotFound(copyId, () => getOrder(db, ctx, copyId)) : null;

  const wanted = copied?.order.supplierId ?? params.id("supplier");
  const place = copied?.order.locationId;
  const initial: OrderFormValues = {
    supplierId: suppliers.some((row) => row.id === wanted) ? (wanted ?? "") : "",
    locationId: locations.some((row) => row.id === place) ? (place ?? "") : locations.length === 1 ? locations[0].id : "",
    expectedOn: "",
    notes: copied?.order.notes ?? "",
    // Archived products can't be ordered, so they are left out of a copy.
    items: copied?.items.filter((item) => products.some((product) => product.id === item.productId)) ?? [],
  };

  return (
    <>
      <PageHeader
        title={copied ? `Copy of ${orderName(copied.order.number)}` : "New order"}
        description="It starts as a draft. Nothing is ordered until you approve it and send it."
        back={{ href: "/orders", label: "Purchase orders" }}
      />
      {suppliers.length === 0 ? (
        <Panel>
          <EmptyState
            icon={Truck}
            title="Add a supplier first"
            action={
              <Button asChild>
                <Link href="/suppliers/new">Add supplier</Link>
              </Button>
            }
          >
            Every order goes to a supplier, and you don&apos;t have any yet.
          </EmptyState>
        </Panel>
      ) : (
        <OrderForm {...{ suppliers, prices, products, locations, initial }} currency={workspace.currency} />
      )}
    </>
  );
}
