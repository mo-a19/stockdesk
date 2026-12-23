import { ChartNoAxesCombined } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, Panel } from "@/components/app/page";
import { ReportHeader, reportPeriod, ShareBar } from "@/components/app/reports";
import { getDb } from "@/db";
import { formatMoney } from "@/lib/money";
import { formatDay } from "@/lib/orders";
import { readParams, type SearchParams } from "@/lib/params";
import { slowest, weeksLeft } from "@/lib/reports";
import { formatQuantity } from "@/lib/stock";
import { getMovers, type Mover } from "@/server/services/reports";
import { requirePageAccess } from "@/server/session";

export const metadata: Metadata = { title: "Fast and slow movers" };

const SHOWN = 10;

function lasts(product: Mover): string {
  if (product.stock === 0) return "out of stock now";
  const weeks = weeksLeft(product.stock, product.perWeek);
  if (weeks === null) return "";
  if (weeks < 1) return "less than a week of stock left";
  const rounded = Math.round(weeks);
  return weeks > 104 ? "more than 2 years of stock left" : `about ${rounded} ${rounded === 1 ? "week" : "weeks"} of stock left`;
}

export default async function MoversPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx, workspace } = await requirePageAccess("reports.view");
  const params = await readParams(searchParams);
  const movers = await getMovers(await getDb(), ctx, reportPeriod(params));
  const fast = movers.filter((row) => row.units > 0).slice(0, SHOWN);
  const slow = slowest(movers, SHOWN);

  return (
    <>
      <ReportHeader current="movers" params={params} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title="Fast movers">
          {fast.length === 0 ? (
            <EmptyState icon={ChartNoAxesCombined} title="Nothing went out in this period">
              Record stock as Sold or Used with Adjust stock on a product.
            </EmptyState>
          ) : (
            <ol className="divide-y">
              {fast.map((row) => (
                <li key={row.id} className="px-4 py-3 sm:px-5">
                  <p className="flex justify-between gap-4">
                    <Link href={`/products/${row.id}`} className="font-medium hover:underline">
                      {row.name}
                    </Link>
                    <span className="shrink-0 font-semibold tabular-nums">{formatQuantity(row.units)} out</span>
                  </p>
                  <p className="mt-0.5 mb-2 text-sm text-muted-foreground">
                    {row.perWeek.toLocaleString("en-US", { maximumFractionDigits: 1 })} a week, {lasts(row)}
                  </p>
                  <ShareBar part={row.units} whole={fast[0].units} />
                </li>
              ))}
            </ol>
          )}
        </Panel>
        <Panel title="Slow movers">
          {slow.length === 0 ? (
            <EmptyState icon={ChartNoAxesCombined} title="No stock on the shelves">
              Products with stock that hardly moves show up here.
            </EmptyState>
          ) : (
            <ol className="divide-y">
              {slow.map((row) => (
                <li key={row.id} className="px-4 py-3 sm:px-5">
                  <p className="flex justify-between gap-4">
                    <Link href={`/products/${row.id}`} className="font-medium hover:underline">
                      {row.name}
                    </Link>
                    <span className="shrink-0 font-semibold tabular-nums">{formatQuantity(row.units)} out</span>
                  </p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {formatQuantity(row.stock)} in stock, worth {formatMoney(row.value, workspace.currency)}.{" "}
                    {row.lastDay ? `Last went out ${formatDay(row.lastDay)}` : "Nothing went out"}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
      <p className="mt-4 text-sm text-muted-foreground">
        Counts stock recorded as Sold or Used. Damaged, lost and moved stock is left out.
      </p>
    </>
  );
}
