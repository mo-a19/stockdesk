import { Plus, SearchX, Truck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Filters, SearchFilter, SelectFilter } from "@/components/app/filters";
import { EmptyState, PageHeader, Panel } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { readParams, type SearchParams } from "@/lib/params";
import { listSuppliers } from "@/server/services/suppliers";
import { requirePageAccess } from "@/server/session";

export const metadata: Metadata = { title: "Suppliers" };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default async function SuppliersPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx } = await requirePageAccess("suppliers.manage");
  const params = await readParams(searchParams);
  const filters = { q: params.text("q"), status: params.oneOf("status", ["archived"]) };
  const rows = await listSuppliers(await getDb(), ctx, filters);
  const filtered = Boolean(filters.q || filters.status);
  return (
    <>
      <PageHeader
        title="Suppliers"
        description="The companies you buy from."
        actions={
          <Button asChild>
            <Link href="/suppliers/new">
              <Plus aria-hidden="true" /> Add supplier
            </Link>
          </Button>
        }
      />
      <Filters>
        <SearchFilter label="Search suppliers" placeholder="Search by name or email" value={filters.q} />
        <SelectFilter
          name="status"
          label="Status"
          value={filters.status}
          options={[
            { value: "", label: "Active" },
            { value: "archived", label: "Archived" },
          ]}
        />
      </Filters>
      <Panel className="overflow-hidden">
        {rows.length === 0 ? (
          filtered ? (
            <EmptyState
              icon={SearchX}
              title="No suppliers match"
              action={
                <Button asChild variant="outline">
                  <Link href="/suppliers">Clear filters</Link>
                </Button>
              }
            >
              Try a different word, or remove a filter.
            </EmptyState>
          ) : (
            <EmptyState
              icon={Truck}
              title="No suppliers yet"
              action={
                <Button asChild>
                  <Link href="/suppliers/new">Add supplier</Link>
                </Button>
              }
            >
              Add a company you buy from. Then you can send it purchase orders.
            </EmptyState>
          )
        ) : (
          <ul className="divide-y">
            {rows.map((supplier) => (
              <li
                key={supplier.id}
                className="relative grid gap-x-6 gap-y-1 px-4 py-3.5 hover:bg-muted/50 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-5 lg:grid-cols-[minmax(0,1fr)_7rem_8rem_9rem]"
              >
                <div className="min-w-0">
                  <Link
                    href={`/suppliers/${supplier.id}`}
                    className="font-medium after:absolute after:inset-0 hover:underline"
                  >
                    {supplier.name}
                  </Link>
                  <p className="truncate text-sm text-muted-foreground">
                    {supplier.email || supplier.phone || "No contact details"}
                  </p>
                </div>
                <p className="flex flex-wrap items-center gap-x-4 text-sm text-muted-foreground lg:contents">
                  <span>{plural(supplier.productCount, "product")}</span>
                  <span>
                    {supplier.leadTimeDays === null ? "No lead time" : plural(supplier.leadTimeDays, "day")}
                    {supplier.leadTimeDays !== null && " lead time"}
                  </span>
                  <span className={supplier.openOrders ? "font-medium text-foreground lg:text-right" : "lg:text-right"}>
                    {plural(supplier.openOrders, "open order")}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
