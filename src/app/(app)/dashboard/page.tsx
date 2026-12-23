import { CircleCheck, ClipboardList, History, Package } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { HistoryList } from "@/components/app/history-list";
import { OrderList } from "@/components/app/orders";
import { EmptyState, PageHeader, Panel } from "@/components/app/page";
import { StockBadge, StockGauge } from "@/components/app/stock";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { formatQuantity } from "@/lib/stock";
import { getDashboard } from "@/server/services/history";
import { listOrders } from "@/server/services/orders";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const { ctx, workspace } = await requireSession();
  const { totals, low, categories, recent } = await getDashboard(await getDb(), ctx);
  const orders = await listOrders(await getDb(), ctx, { status: "open", pageSize: 5 });
  const canOrder = can(ctx.role, "orders.manage");

  if (totals.products === 0) {
    return (
      <>
        <PageHeader title="Dashboard" />
        <Panel>
          <EmptyState
            icon={Package}
            title="Start with your products"
            action={
              can(ctx.role, "products.manage") && (
                <>
                  <Button asChild>
                    <Link href="/products/new">Add product</Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link href="/products/import">Import a CSV file</Link>
                  </Button>
                </>
              )
            }
          >
            Once you have products with stock, this page shows what they are worth and what is running low.
          </EmptyState>
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Dashboard" />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Panel className="flex flex-col p-4 sm:p-6">
          <p className="text-muted-foreground">Stock value</p>
          <p className="mt-1 text-4xl font-semibold tracking-tight break-words">
            {formatMoney(totals.value, workspace.currency)}
          </p>
          <p className="mt-2 text-muted-foreground">
            {formatQuantity(totals.units)} units of {formatQuantity(totals.products)}{" "}
            {totals.products === 1 ? "product" : "products"}, at what you paid for them.
          </p>
          {categories.length > 0 && (
            <ul aria-label="Stock value by category" className="my-6 flex flex-col gap-3">
              {categories.map((category) => (
                <li key={category.name}>
                  <p className="flex justify-between gap-3">
                    <span className="min-w-0 truncate">{category.name || "No category"}</span>
                    <span>{formatMoney(category.value, workspace.currency)}</span>
                  </p>
                  <div aria-hidden="true" className="mt-1 h-1.5 rounded-[2px] bg-muted-foreground/20">
                    <div
                      className="h-full rounded-[2px] bg-primary"
                      style={{ width: `${Number((category.value * 100n) / categories[0].value)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
          <Button asChild variant="outline" className="mt-auto self-start">
            <Link href="/products?sort=value">See most valuable</Link>
          </Button>
        </Panel>

        <Panel
          className="overflow-hidden"
          title={totals.low > 0 ? `${totals.low} need reordering` : "Needs reordering"}
          action={
            totals.low > 0 && (
              <Button asChild variant="ghost" size="sm">
                <Link href="/low-stock">{canOrder ? "Order these" : "See all"}</Link>
              </Button>
            )
          }
        >
          {low.length === 0 ? (
            <EmptyState icon={CircleCheck} title="Nothing is running low">
              Products show up here when they reach their reorder level.
            </EmptyState>
          ) : (
            <ul className="divide-y">
              {low.map((product) => (
                <li key={product.id}>
                  <Link
                    href={`/products/${product.id}`}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-2.5 hover:bg-muted/50 sm:grid-cols-[minmax(0,1fr)_7rem_2.5rem_6rem] sm:px-5"
                  >
                    <span className="font-medium">{product.name}</span>
                    <StockGauge
                      quantity={product.totalQuantity}
                      reorderLevel={product.reorderLevel}
                      className="order-last col-span-2 sm:order-none sm:col-span-1"
                    />
                    <span className="hidden text-right font-semibold tabular-nums sm:block">
                      {formatQuantity(product.totalQuantity)}
                    </span>
                    <span className="flex items-center justify-end gap-2">
                      <span className="font-semibold tabular-nums sm:hidden">
                        {formatQuantity(product.totalQuantity)}
                      </span>
                      <StockBadge quantity={product.totalQuantity} reorderLevel={product.reorderLevel} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel
        className="mt-4 overflow-hidden"
        title={orders.total > 0 ? `${orders.total} open ${orders.total === 1 ? "order" : "orders"}` : "Open orders"}
        action={
          orders.total > 0 && (
            <Button asChild variant="ghost" size="sm">
              <Link href="/orders?status=open">See all</Link>
            </Button>
          )
        }
      >
        {orders.total === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title={canOrder ? "No open orders" : "Nothing is on its way"}
            action={
              canOrder && (
                <Button asChild variant="outline">
                  <Link href="/orders/new">New order</Link>
                </Button>
              )
            }
          >
            Orders stay here until everything has arrived.
          </EmptyState>
        ) : (
          <OrderList rows={orders.rows} currency={workspace.currency} />
        )}
      </Panel>

      <Panel
        className="mt-4 overflow-hidden"
        title="Recent activity"
        action={
          recent.length > 0 && (
            <Button asChild variant="ghost" size="sm">
              <Link href="/history">See all</Link>
            </Button>
          )
        }
      >
        {recent.length === 0 ? (
          <EmptyState icon={History} title="No stock changes yet">
            Open a product and use Adjust stock to add what you have now.
          </EmptyState>
        ) : (
          <HistoryList rows={recent} />
        )}
      </Panel>
    </>
  );
}
