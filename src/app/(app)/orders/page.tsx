import { ClipboardList, Plus, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Filters, SearchFilter, SelectFilter } from "@/components/app/filters";
import { OrderList } from "@/components/app/orders";
import { EmptyState, PageHeader, Panel } from "@/components/app/page";
import { Pagination } from "@/components/app/pagination";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { orderStatusLabels } from "@/lib/orders";
import { readParams, type SearchParams } from "@/lib/params";
import { can } from "@/lib/permissions";
import { listOrders } from "@/server/services/orders";
import { listSuppliers } from "@/server/services/suppliers";
import { requirePageAccess } from "@/server/session";

export const metadata: Metadata = { title: "Purchase orders" };

export default async function OrdersPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx, workspace } = await requirePageAccess("orders.receive");
  const canManage = can(ctx.role, "orders.manage");
  const params = await readParams(searchParams);
  const filters = {
    q: params.text("q"),
    status: params.oneOf("status", [
      "open",
      "draft",
      "approved",
      "sent",
      "partly_received",
      "received",
      "cancelled",
    ] as const),
    supplierId: params.id("supplier"),
  };
  const db = await getDb();
  const { rows, total, page, pages } = await listOrders(db, ctx, { ...filters, page: params.page() });
  const suppliers = canManage ? await listSuppliers(db, ctx) : [];
  const statuses = canManage
    ? (["draft", "approved", "sent", "partly_received", "received", "cancelled"] as const)
    : (["sent", "partly_received", "received"] as const);
  const filtered = Boolean(filters.q || filters.status || filters.supplierId);

  return (
    <>
      <PageHeader
        title="Purchase orders"
        description={`${total} ${total === 1 ? "order" : "orders"}`}
        actions={
          canManage && (
            <Button asChild>
              <Link href="/orders/new">
                <Plus aria-hidden="true" /> New order
              </Link>
            </Button>
          )
        }
      />
      <Filters>
        <SearchFilter label="Search orders" placeholder="Search by number or supplier" value={filters.q} />
        <SelectFilter
          name="status"
          label="Status"
          value={filters.status}
          options={[
            { value: "", label: "Any status" },
            { value: "open", label: "All open" },
            ...statuses.map((status) => ({ value: status, label: orderStatusLabels[status] })),
          ]}
        />
        {canManage && (
          <SelectFilter
            name="supplier"
            label="Supplier"
            value={filters.supplierId}
            options={[{ value: "", label: "All suppliers" }, ...suppliers.map((s) => ({ value: s.id, label: s.name }))]}
          />
        )}
      </Filters>
      <Panel className="overflow-hidden">
        {rows.length > 0 ? (
          <OrderList rows={rows} currency={workspace.currency} />
        ) : filtered ? (
          <EmptyState
            icon={SearchX}
            title="No orders match"
            action={
              <Button asChild variant="outline">
                <Link href="/orders">Clear filters</Link>
              </Button>
            }
          >
            Try a different word, or remove a filter.
          </EmptyState>
        ) : (
          <EmptyState
            icon={ClipboardList}
            title={canManage ? "No orders yet" : "Nothing to receive"}
            action={
              canManage && (
                <Button asChild>
                  <Link href="/orders/new">New order</Link>
                </Button>
              )
            }
          >
            {canManage
              ? "Create an order to buy stock from a supplier."
              : "Orders show up here once they are sent to the supplier."}
          </EmptyState>
        )}
        <Pagination page={page} pages={pages} href={(n) => params.link("/orders", { page: String(n) })} />
      </Panel>
    </>
  );
}
