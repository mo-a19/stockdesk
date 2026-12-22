import { Download, FileUp, Package, Plus, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Filters, SearchFilter, SelectFilter } from "@/components/app/filters";
import { EmptyState, PageHeader, Panel } from "@/components/app/page";
import { Pagination } from "@/components/app/pagination";
import { ProductThumb } from "@/components/app/product-thumb";
import { StockBadge, StockGauge } from "@/components/app/stock";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getDb } from "@/db";
import { formatAverageCost, formatMoney } from "@/lib/money";
import { readParams, type SearchParams } from "@/lib/params";
import { can } from "@/lib/permissions";
import { formatQuantity } from "@/lib/stock";
import { listCategories, listProducts } from "@/server/services/products";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Products" };

export default async function ProductsPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx, workspace } = await requireSession();
  const params = await readParams(searchParams);
  const db = await getDb();
  const filters = {
    q: params.text("q"),
    category: params.text("category"),
    stock: params.oneOf("stock", ["low", "out"]),
    status: params.oneOf("status", ["archived"]),
    sort: params.oneOf("sort", ["name", "sku", "stock", "value"]),
  };
  const { rows, total, page, pages } = await listProducts(db, ctx, { ...filters, page: params.page() });
  const categories = await listCategories(db, ctx);
  const canManage = can(ctx.role, "products.manage");
  const filtered = Boolean(filters.q || filters.category || filters.stock || filters.status);
  const money = (value: bigint) => formatMoney(value, workspace.currency);

  return (
    <>
      <PageHeader
        title="Products"
        description={`${formatQuantity(total)} ${total === 1 ? "product" : "products"}${filtered ? " match your filters" : ""}`}
        actions={
          <>
            <Button asChild variant="outline">
              {/* A file download, so it can't be a client-side link. */}
              <a href={params.link("/products/export", { page: undefined })} download>
                <Download aria-hidden="true" /> Export
              </a>
            </Button>
            {canManage && (
              <>
                <Button asChild variant="outline">
                  <Link href="/products/import">
                    <FileUp aria-hidden="true" /> Import
                  </Link>
                </Button>
                <Button asChild>
                  <Link href="/products/new">
                    <Plus aria-hidden="true" /> Add product
                  </Link>
                </Button>
              </>
            )}
          </>
        }
      />
      <Filters>
        <SearchFilter label="Search products" placeholder="Search by name or SKU" value={filters.q} />
        <SelectFilter
          name="category"
          label="Category"
          value={filters.category}
          options={[{ value: "", label: "All categories" }, ...categories.map((c) => ({ value: c, label: c }))]}
        />
        <SelectFilter
          name="stock"
          label="Stock level"
          value={filters.stock}
          options={[
            { value: "", label: "Any stock level" },
            { value: "low", label: "Needs reorder" },
            { value: "out", label: "Out of stock" },
          ]}
        />
        <SelectFilter
          name="status"
          label="Status"
          value={filters.status}
          options={[
            { value: "", label: "Active" },
            { value: "archived", label: "Archived" },
          ]}
        />
        <SelectFilter
          name="sort"
          label="Sort by"
          value={filters.sort}
          options={[
            { value: "", label: "Sort by name" },
            { value: "sku", label: "Sort by SKU" },
            { value: "stock", label: "Lowest stock first" },
            { value: "value", label: "Highest value first" },
          ]}
        />
      </Filters>

      <Panel className="overflow-hidden">
        {rows.length === 0 ? (
          filtered ? (
            <EmptyState
              icon={SearchX}
              title="No products match"
              action={
                <Button asChild variant="outline">
                  <Link href="/products">Clear filters</Link>
                </Button>
              }
            >
              Try a different word, or remove a filter.
            </EmptyState>
          ) : (
            <EmptyState
              icon={Package}
              title="No products yet"
              action={
                canManage && (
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
              Add your first product, or import a list from a spreadsheet.
            </EmptyState>
          )
        ) : (
          <>
            <Table className="hidden lg:table">
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Product</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead className="text-right">Average cost</TableHead>
                  <TableHead className="text-right">Stock value</TableHead>
                  <TableHead className="w-56 pr-5 pl-6">Stock</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((product) => (
                  <TableRow key={product.id} className="relative">
                    <TableCell className="pl-5 whitespace-normal">
                      <div className="flex items-center gap-3">
                        <ProductThumb name={product.name} src={product.imageUrl} />
                        <div className="min-w-0">
                          <Link
                            href={`/products/${product.id}`}
                            className="font-medium after:absolute after:inset-0 hover:underline"
                          >
                            {product.name}
                          </Link>
                          <p className="font-mono text-xs text-muted-foreground">{product.sku}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{product.category || "None"}</TableCell>
                    <TableCell className="text-right tabular-nums">{money(product.priceMinor)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {product.totalQuantity > 0
                        ? formatAverageCost(product.stockValueMinor, product.totalQuantity, workspace.currency)
                        : money(product.costMinor)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{money(product.stockValueMinor)}</TableCell>
                    <TableCell className="pr-5 pl-6">
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="font-semibold tabular-nums">{formatQuantity(product.totalQuantity)}</span>
                        <StockBadge quantity={product.totalQuantity} reorderLevel={product.reorderLevel} />
                      </div>
                      <StockGauge quantity={product.totalQuantity} reorderLevel={product.reorderLevel} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <ul className="divide-y lg:hidden">
              {rows.map((product) => (
                <li key={product.id}>
                  <Link href={`/products/${product.id}`} className="flex gap-3 px-4 py-3 hover:bg-muted/50">
                    <ProductThumb name={product.name} src={product.imageUrl} className="size-11" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-medium">{product.name}</p>
                        <p className="font-semibold tabular-nums">{formatQuantity(product.totalQuantity)}</p>
                      </div>
                      <div className="mt-0.5 mb-2 flex items-center justify-between gap-3">
                        <p className="font-mono text-xs text-muted-foreground">{product.sku}</p>
                        <StockBadge quantity={product.totalQuantity} reorderLevel={product.reorderLevel} />
                      </div>
                      <StockGauge quantity={product.totalQuantity} reorderLevel={product.reorderLevel} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
        <Pagination page={page} pages={pages} href={(n) => params.link("/products", { page: String(n) })} />
      </Panel>
    </>
  );
}
