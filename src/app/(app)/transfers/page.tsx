import { ArrowLeftRight, ArrowRight, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { LocalTime } from "@/components/app/local-time";
import { EmptyState, PageHeader, Panel } from "@/components/app/page";
import { Pagination } from "@/components/app/pagination";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { readParams, type SearchParams } from "@/lib/params";
import { can } from "@/lib/permissions";
import { formatQuantity } from "@/lib/stock";
import { listTransfers } from "@/server/services/history";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Transfers" };

export default async function TransfersPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx } = await requireSession();
  const params = await readParams(searchParams);
  const { rows, page, pages } = await listTransfers(await getDb(), ctx, params.page());
  const newTransfer = can(ctx.role, "stock.transfer") && (
    <Button asChild>
      <Link href="/transfers/new">
        <Plus aria-hidden="true" /> New transfer
      </Link>
    </Button>
  );

  return (
    <>
      <PageHeader title="Transfers" description="Stock moved from one location to another." actions={newTransfer} />
      <Panel className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState icon={ArrowLeftRight} title="No transfers yet" action={newTransfer}>
            Move stock between your locations, and keep a record of it.
          </EmptyState>
        ) : (
          <ul className="divide-y">
            {rows.map((transfer) => {
              const units = transfer.items.reduce((sum, item) => sum + item.quantity, 0);
              return (
                <li key={transfer.id}>
                  <details className="group">
                    <summary className="flex list-none flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-3 outline-none hover:bg-muted/50 focus-visible:bg-accent sm:px-5 [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-x-2 font-medium">
                          {transfer.from}
                          <ArrowRight className="size-4 text-muted-foreground" aria-label="to" />
                          {transfer.to}
                        </span>
                        <span className="text-sm text-muted-foreground">
                          <LocalTime value={transfer.createdAt} /> by {transfer.userName}
                          {transfer.note && `. ${transfer.note}`}
                        </span>
                      </span>
                      <span className="text-sm">
                        <strong className="tabular-nums">{formatQuantity(units)}</strong>{" "}
                        {units === 1 ? "unit" : "units"}, {transfer.items.length}{" "}
                        {transfer.items.length === 1 ? "product" : "products"}
                        <span className="ml-3 font-medium text-primary underline underline-offset-4">
                          <span className="group-open:hidden">Show</span>
                          <span className="hidden group-open:inline">Hide</span>
                        </span>
                      </span>
                    </summary>
                    <ul className="grid gap-x-8 border-t bg-muted/40 px-4 py-2 sm:grid-cols-2 sm:px-5">
                      {transfer.items.map((item) => (
                        <li key={item.productId} className="flex justify-between gap-4 py-1 text-sm">
                          <Link href={`/products/${item.productId}`} className="min-w-0 hover:underline">
                            {item.name}
                          </Link>
                          <span className="font-medium tabular-nums">{formatQuantity(item.quantity)}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
        <Pagination page={page} pages={pages} href={(n) => params.link("/transfers", { page: String(n) })} />
      </Panel>
    </>
  );
}
