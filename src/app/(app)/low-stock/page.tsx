import { CircleCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { LowStockForm } from "@/components/app/low-stock-form";
import { EmptyState, PageHeader, Panel } from "@/components/app/page";
import { StockBadge, StockGauge } from "@/components/app/stock";
import { Badge } from "@/components/ui/badge";
import { getDb } from "@/db";
import { lastsLong } from "@/lib/forecast";
import { formatDay } from "@/lib/orders";
import { can } from "@/lib/permissions";
import { formatQuantity } from "@/lib/stock";
import { listActiveLocations } from "@/server/services/locations";
import { listLowStock, type LowStockProduct } from "@/server/services/reorder";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Low stock" };

export default async function LowStockPage() {
  const { ctx } = await requireSession();
  const db = await getDb();
  const products = await listLowStock(db, ctx);
  const low = products.filter((product) => product.low).length;
  const soon = products.length - low;
  const canOrder = can(ctx.role, "orders.manage");
  const toOrder = products.filter((product) => product.suggested > 0);
  const covered = products.filter((product) => product.suggested <= 0);
  const homeless = canOrder ? toOrder.filter((product) => !product.supplier) : [];
  const suppliers = new Map<string, { name: string; products: LowStockProduct[] }>();
  for (const product of toOrder) {
    if (!product.supplier) continue;
    const { id, name } = product.supplier;
    const group = suppliers.get(id) ?? { name, products: [] };
    group.products.push(product);
    suppliers.set(id, group);
  }
  const groups = [...suppliers].sort(([, a], [, b]) => a.name.localeCompare(b.name));

  return (
    <>
      <PageHeader
        title="Low stock"
        description={
          products.length === 0
            ? "Products that reach their reorder level or run out soon."
            : [
                low > 0 && `${low} ${low === 1 ? "product is" : "products are"} at the reorder level or below.`,
                soon > 0 &&
                  `${soon}${low > 0 ? " more" : ""} could run out before a new delivery arrives.`,
              ]
                .filter(Boolean)
                .join(" ")
        }
      />
      {products.length === 0 && (
        <Panel>
          <EmptyState icon={CircleCheck} title="Nothing is running low">
            Products show up here at their reorder level, or when they would run out before a new delivery arrives.
          </EmptyState>
        </Panel>
      )}
      {canOrder && groups.length > 0 && (
        <LowStockForm
          count={groups.length}
          products={toOrder.length - homeless.length}
          locations={await listActiveLocations(db, ctx)}
        />
      )}
      <div className="flex flex-col gap-4">
        {groups.map(([id, group]) => (
          <Panel key={id} title={group.name}>
            <LowList products={group.products} showSuggestion />
          </Panel>
        ))}
        {homeless.length > 0 && (
          <Panel title="No supplier yet">
            <p className="border-b px-4 py-3 text-muted-foreground sm:px-5">
              Open a{" "}
              <Link href="/suppliers" className="font-medium text-primary underline underline-offset-4">
                supplier
              </Link>{" "}
              and add these under Products supplied. Then they can be ordered from here.
            </p>
            <LowList products={homeless} showSuggestion />
          </Panel>
        )}
        {!canOrder && toOrder.length > 0 && (
          <Panel title="Not on order">
            <LowList products={toOrder} />
          </Panel>
        )}
        {covered.length > 0 && (
          <Panel title="Already on order">
            <LowList products={covered} />
          </Panel>
        )}
      </div>
    </>
  );
}

function LowList({ products, showSuggestion }: { products: LowStockProduct[]; showSuggestion?: boolean }) {
  return (
    <ul className="divide-y">
      {products.map((product) => (
        <li key={product.id}>
          <Link
            href={`/products/${product.id}`}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 px-4 py-3 hover:bg-muted/50 sm:px-5 md:grid-cols-[minmax(0,1fr)_11rem_6.5rem_7rem]"
          >
            <span className="min-w-0">
              <span className="block font-medium">{product.name}</span>
              <span className="block font-mono text-xs text-muted-foreground">{product.sku}</span>
              {product.forecast && product.totalQuantity > 0 && !lastsLong(product.forecast) && (
                <span className="mt-1 block text-sm">
                  Runs out around {formatDay(product.forecast.runsOutOn)}
                </span>
              )}
            </span>
            <span className="order-last col-span-2 md:order-none md:col-span-1">
              <span className="mb-1.5 block text-sm tabular-nums">
                {formatQuantity(product.totalQuantity)} left
                {product.reorderLevel > 0 && (
                  <span className="text-muted-foreground">, reorder at {formatQuantity(product.reorderLevel)}</span>
                )}
              </span>
              <StockGauge quantity={product.totalQuantity} reorderLevel={product.reorderLevel} />
            </span>
            <span className="hidden md:block">
              {product.low ? (
                <StockBadge quantity={product.totalQuantity} reorderLevel={product.reorderLevel} />
              ) : (
                <Badge className="bg-warning-soft text-warning">Runs out soon</Badge>
              )}
            </span>
            <span className="text-right">
              {showSuggestion && <span className="block font-semibold">Order {formatQuantity(product.suggested)}</span>}
              {product.onOrder > 0 && (
                <span className="block text-sm text-muted-foreground">{formatQuantity(product.onOrder)} on order</span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
