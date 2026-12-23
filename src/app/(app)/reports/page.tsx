import { ChartNoAxesCombined } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { LineOverTime } from "@/components/app/charts";
import { EmptyState, Panel } from "@/components/app/page";
import { ChartTable, chartPoint, ReportHeader, reportPeriod, ShareBar } from "@/components/app/reports";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { formatMoney } from "@/lib/money";
import { formatDay } from "@/lib/orders";
import { readParams, type SearchParams } from "@/lib/params";
import { formatQuantity } from "@/lib/stock";
import { getStockValueByCategory, getStockValueHistory } from "@/server/services/reports";
import { requirePageAccess } from "@/server/session";

export const metadata: Metadata = { title: "Stock value report" };

export default async function StockValuePage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx, workspace } = await requirePageAccess("reports.view");
  const params = await readParams(searchParams);
  const db = await getDb();
  const history = await getStockValueHistory(db, ctx, reportPeriod(params));
  const categories = await getStockValueByCategory(db, ctx);
  const money = (amount: bigint) => formatMoney(amount, workspace.currency);
  const total = categories.reduce((sum, row) => sum + row.value, 0n);
  const points = history.map((row) => chartPoint(row.day, formatDay(row.day), row.value, workspace.currency));
  const share = (value: bigint) => Number((value * 1000n) / (total || 1n)) / 10;

  return (
    <>
      <ReportHeader current="stock" params={params} />
      {categories.length === 0 ? (
        <Panel>
          <EmptyState
            icon={ChartNoAxesCombined}
            title="Nothing to report yet"
            action={
              <Button asChild>
                <Link href="/products/new">Add product</Link>
              </Button>
            }
          >
            Add products and stock to see what they are worth.
          </EmptyState>
        </Panel>
      ) : (
        <div className="flex flex-col gap-4">
          <Panel title="Stock value at the end of each day">
            <LineOverTime data={points} name="Stock value at the end of each day" />
            <ChartTable points={points} head={["Day", "Stock value"]} />
          </Panel>
          <Panel title="By category, today">
            <ul className="divide-y">
              {categories.map((row) => (
                <li
                  key={row.category}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1.5 px-4 py-3 sm:px-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_4rem_8rem]"
                >
                  <span>
                    <span className="block font-medium">{row.category || "No category"}</span>
                    <span className="block text-sm text-muted-foreground">
                      {formatQuantity(row.units)} units of {row.products} {row.products === 1 ? "product" : "products"}
                    </span>
                  </span>
                  <span className="order-last col-span-2 md:order-none md:col-span-1">
                    <ShareBar part={share(row.value)} whole={share(categories[0].value)} />
                  </span>
                  <span className="hidden text-right text-muted-foreground tabular-nums md:block">
                    {share(row.value)}%
                  </span>
                  <span className="text-right font-medium tabular-nums">{money(row.value)}</span>
                </li>
              ))}
            </ul>
            <p className="flex justify-between border-t px-4 py-3 sm:px-5">
              Total <span className="font-semibold tabular-nums">{money(total)}</span>
            </p>
          </Panel>
        </div>
      )}
    </>
  );
}
