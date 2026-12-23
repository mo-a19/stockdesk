import { Truck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ColumnsOverTime } from "@/components/app/charts";
import { EmptyState, Panel } from "@/components/app/page";
import { ChartTable, chartPoint, ReportHeader, reportPeriod, ShareBar } from "@/components/app/reports";
import { getDb } from "@/db";
import { formatMoney } from "@/lib/money";
import { formatDay } from "@/lib/orders";
import { readParams, type SearchParams } from "@/lib/params";
import { getSpending } from "@/server/services/reports";
import { requirePageAccess } from "@/server/session";

export const metadata: Metadata = { title: "Spending report" };

export default async function SpendingPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx, workspace } = await requirePageAccess("reports.view");
  const params = await readParams(searchParams);
  const period = reportPeriod(params);
  const { suppliers, buckets, total } = await getSpending(await getDb(), ctx, period);
  const money = (amount: bigint) => formatMoney(amount, workspace.currency);
  const points = buckets.map((bucket) =>
    chartPoint(bucket.from, `${formatDay(bucket.from)} to ${formatDay(bucket.to)}`, bucket.total, workspace.currency),
  );
  const title = period === "52w" ? "Received every 4 weeks" : "Received per week";

  return (
    <>
      <ReportHeader current="spending" params={params} />
      {suppliers.length === 0 ? (
        <Panel>
          <EmptyState icon={Truck} title="No deliveries in this period">
            Spending counts what you received, including shipping and duty. Try a longer period.
          </EmptyState>
        </Panel>
      ) : (
        <div className="flex flex-col gap-4">
          <Panel title={title}>
            <ColumnsOverTime data={points} name={title} />
            <ChartTable points={points} head={["Dates", "Spent"]} />
          </Panel>
          <Panel title="By supplier">
            <ul className="divide-y">
              {suppliers.map((row) => (
                <li
                  key={row.supplierId}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1.5 px-4 py-3 sm:px-5 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_8rem]"
                >
                  <span>
                    <Link href={`/suppliers/${row.supplierId}`} className="font-medium hover:underline">
                      {row.name}
                    </Link>
                    <span className="block text-sm text-muted-foreground">
                      {row.deliveries} {row.deliveries === 1 ? "delivery" : "deliveries"}. Goods {money(row.goods)}
                      {row.shipping > 0n && `, shipping ${money(row.shipping)}`}
                      {row.duty > 0n && `, duty ${money(row.duty)}`}
                    </span>
                  </span>
                  <span className="order-last col-span-2 md:order-none md:col-span-1">
                    <ShareBar part={Number(row.total)} whole={Number(suppliers[0].total)} />
                  </span>
                  <span className="text-right font-medium tabular-nums">{money(row.total)}</span>
                </li>
              ))}
            </ul>
            <p className="flex justify-between border-t px-4 py-3 sm:px-5">
              Total <span className="font-semibold tabular-nums">{money(total)}</span>
            </p>
          </Panel>
          <p className="text-sm text-muted-foreground">
            Counts what you received, not what is still on order. Dates use UTC time.
          </p>
        </div>
      )}
    </>
  );
}
