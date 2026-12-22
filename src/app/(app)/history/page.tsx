import { History, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Filters, SelectFilter } from "@/components/app/filters";
import { HistoryList } from "@/components/app/history-list";
import { EmptyState, PageHeader, Panel } from "@/components/app/page";
import { Pagination } from "@/components/app/pagination";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { movementTypeEnum } from "@/db/schema";
import { readParams, type SearchParams } from "@/lib/params";
import { formatQuantity, movementLabels } from "@/lib/stock";
import { orNotFound } from "@/server/page";
import { listMovements } from "@/server/services/history";
import { listLocations } from "@/server/services/locations";
import { getProduct } from "@/server/services/products";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Stock history" };

export default async function HistoryPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx } = await requireSession();
  const params = await readParams(searchParams);
  const db = await getDb();
  const productId = params.id("product");
  const locationId = params.id("location");
  const type = params.oneOf("type", movementTypeEnum.enumValues);
  const product = productId ? await orNotFound(productId, () => getProduct(db, ctx, productId)) : null;
  const locations = await listLocations(db, ctx);
  const { rows, total, page, pages } = await listMovements(db, ctx, {
    productId,
    locationId,
    type,
    page: params.page(),
  });
  const filtered = Boolean(product || locationId || type);

  return (
    <>
      <PageHeader
        title="Stock history"
        description={
          product ? (
            <>
              Showing {product.name}.{" "}
              <Link
                href={params.link("/history", { product: undefined, page: undefined })}
                className="font-medium text-primary underline underline-offset-4"
              >
                Show all products
              </Link>
            </>
          ) : (
            `${formatQuantity(total)} ${total === 1 ? "change" : "changes"}${filtered ? " match your filters" : ""}`
          )
        }
      />
      <Filters>
        {productId && <input type="hidden" name="product" value={productId} />}
        <SelectFilter
          name="location"
          label="Location"
          value={locationId}
          options={[{ value: "", label: "All locations" }, ...locations.map((l) => ({ value: l.id, label: l.name }))]}
        />
        <SelectFilter
          name="type"
          label="Kind of change"
          value={type}
          options={[
            { value: "", label: "All changes" },
            ...movementTypeEnum.enumValues.map((value) => ({ value, label: movementLabels[value] })),
          ]}
        />
      </Filters>
      <Panel className="overflow-hidden">
        {rows.length > 0 ? (
          <HistoryList rows={rows} />
        ) : filtered ? (
          <EmptyState
            icon={SearchX}
            title="No changes match"
            action={
              <Button asChild variant="outline">
                <Link href="/history">Clear filters</Link>
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={History}
            title="No stock changes yet"
            action={
              <Button asChild>
                <Link href="/products">Go to products</Link>
              </Button>
            }
          >
            Open a product and use Adjust stock. Every change is recorded here.
          </EmptyState>
        )}
        <Pagination page={page} pages={pages} href={(n) => params.link("/history", { page: String(n) })} />
      </Panel>
    </>
  );
}
