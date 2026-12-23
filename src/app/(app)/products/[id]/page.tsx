import { Archive, ArchiveRestore, History, Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AdjustDialog } from "@/components/app/adjust-dialog";
import { ConfirmButton } from "@/components/app/confirm-button";
import { HistoryList } from "@/components/app/history-list";
import { EmptyState, PageHeader, Panel } from "@/components/app/page";
import { ReorderForecast } from "@/components/app/reorder-forecast";
import { ProductThumb } from "@/components/app/product-thumb";
import { StockBadge, StockGauge } from "@/components/app/stock";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { formatAverageCost, formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { formatQuantity } from "@/lib/stock";
import { archiveProduct } from "@/server/actions/products";
import { orNotFound } from "@/server/page";
import { listMovements } from "@/server/services/history";
import { getProduct, getStockByLocation } from "@/server/services/products";
import { getReorderFacts } from "@/server/services/reorder";
import { listProductSuppliers } from "@/server/services/suppliers";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Product" };

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx, workspace } = await requireSession();
  const { id } = await params;
  const db = await getDb();
  const product = await orNotFound(id, () => getProduct(db, ctx, id));
  const locations = await getStockByLocation(db, ctx, id);
  const history = await listMovements(db, ctx, { productId: id, pageSize: 10 });

  const reorder = product.archivedAt ? null : await getReorderFacts(db, ctx, product);
  const suppliers = can(ctx.role, "suppliers.manage") ? await listProductSuppliers(db, ctx, id) : [];

  const { currency } = workspace;
  const archived = product.archivedAt !== null;
  const inStock = product.totalQuantity > 0;
  const facts = [
    ["Selling price", formatMoney(product.priceMinor, currency)],
    [
      "Average cost",
      inStock ? formatAverageCost(product.stockValueMinor, product.totalQuantity, currency) : "No stock yet",
    ],
    ["Usual cost", formatMoney(product.costMinor, currency)],
    ["Stock value", formatMoney(product.stockValueMinor, currency)],
    ["Reorder level", product.reorderLevel ? formatQuantity(product.reorderLevel) : "No warning"],
    ["Reorder quantity", product.reorderQuantity ? formatQuantity(product.reorderQuantity) : "Not set"],
  ];

  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-4">
            <ProductThumb name={product.name} src={product.imageUrl} className="size-14 rounded-lg" />
            <span className="min-w-0">{product.name}</span>
          </span>
        }
        back={{ href: "/products", label: "Products" }}
        actions={
          <>
            {can(ctx.role, "products.manage") && (
              <>
                {archived ? (
                  <ConfirmButton
                    action={archiveProduct.bind(null, id, false)}
                    title="Restore this product?"
                    description="It will show up in your product list again."
                    confirmLabel="Restore product"
                    success="Product restored"
                  >
                    <ArchiveRestore aria-hidden="true" /> Restore
                  </ConfirmButton>
                ) : (
                  <ConfirmButton
                    action={archiveProduct.bind(null, id, true)}
                    title="Archive this product?"
                    description="It will be hidden from your product list. Its history is kept, and you can restore it later."
                    confirmLabel="Archive product"
                    success="Product archived"
                  >
                    <Archive aria-hidden="true" /> Archive
                  </ConfirmButton>
                )}
                <Button asChild variant="outline">
                  <Link href={`/products/${id}/edit`}>
                    <Pencil aria-hidden="true" /> Edit
                  </Link>
                </Button>
              </>
            )}
            {!archived && <AdjustDialog product={{ id, name: product.name }} locations={locations} />}
          </>
        }
      />
      {archived && (
        <p className="mb-4 rounded-lg bg-muted px-4 py-2.5">
          This product is archived. Restore it to change its stock.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel>
          <div className="p-4 sm:p-5">
            <div className="flex items-end justify-between gap-4">
              <p>
                <span className="text-4xl font-semibold tracking-tight">
                  {formatQuantity(product.totalQuantity)}
                </span>{" "}
                <span className="text-muted-foreground">in stock</span>
              </p>
              <StockBadge quantity={product.totalQuantity} reorderLevel={product.reorderLevel} />
            </div>
            <StockGauge quantity={product.totalQuantity} reorderLevel={product.reorderLevel} className="mt-4 h-3" />
            {product.reorderLevel > 0 && (
              <p className="mt-3 text-sm text-muted-foreground">
                The mark shows your reorder level of {formatQuantity(product.reorderLevel)}.
              </p>
            )}
          </div>
          <ul className="divide-y border-t">
            {locations.map((location) => (
              <li key={location.id} className="flex items-center justify-between gap-4 px-4 py-2.5 sm:px-5">
                <Link href={`/locations/${location.id}`} className="min-w-0 hover:underline">
                  {location.name}
                </Link>
                <span className={location.quantity ? "font-medium tabular-nums" : "text-muted-foreground"}>
                  {formatQuantity(location.quantity)}
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-5 p-4 sm:p-5">
            <div>
              <dt className="text-sm text-muted-foreground">SKU</dt>
              <dd className="mt-0.5 font-mono break-all">{product.sku}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Category</dt>
              <dd className="mt-0.5">{product.category || "None"}</dd>
            </div>
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          {product.description && (
            <p className="border-t p-4 whitespace-pre-line text-muted-foreground sm:px-5">{product.description}</p>
          )}
        </Panel>
      </div>

      {reorder && <ReorderForecast facts={reorder} canOrder={can(ctx.role, "orders.manage")} />}

      {suppliers.length > 0 && (
        <Panel className="mt-4" title="Suppliers">
          <ul className="divide-y">
            {suppliers.map((supplier) => (
              <li key={supplier.supplierId} className="flex items-center justify-between gap-4 px-4 py-2.5 sm:px-5">
                <span className="min-w-0">
                  <Link href={`/suppliers/${supplier.supplierId}`} className="font-medium hover:underline">
                    {supplier.name}
                  </Link>
                  {supplier.preferred && <span className="text-sm text-muted-foreground"> (reorder here)</span>}
                </span>
                <span className="font-medium tabular-nums">{formatMoney(supplier.costMinor, currency)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel
        className="mt-4 overflow-hidden"
        title="Stock history"
        action={
          history.total > history.rows.length && (
            <Button asChild variant="ghost" size="sm">
              <Link href={`/history?product=${id}`}>See all {formatQuantity(history.total)}</Link>
            </Button>
          )
        }
      >
        {history.rows.length === 0 ? (
          <EmptyState icon={History} title="No changes yet">
            Use Adjust stock to add what you have now.
          </EmptyState>
        ) : (
          <HistoryList rows={history.rows} hideProduct />
        )}
      </Panel>
    </>
  );
}
