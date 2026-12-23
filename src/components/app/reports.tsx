import { cn } from "cn";
import { Download } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { formatMoney, moneyInput } from "@/lib/money";
import type { readParams } from "@/lib/params";
import { type Period, periodKeys, periods } from "@/lib/reports";
import type { ChartPoint } from "./charts";
import { Filters, SelectFilter } from "./filters";
import { PageHeader } from "./page";

type Params = Awaited<ReturnType<typeof readParams>>;

const reports = [
  { key: "stock", href: "/reports", label: "Stock value" },
  { key: "spending", href: "/reports/spending", label: "Spending" },
  { key: "movers", href: "/reports/movers", label: "Fast and slow" },
] as const;

export const reportPeriod = (params: Params): Period => params.oneOf("period", periodKeys) ?? "13w";

/** The title, tabs, period and CSV button that every report shares. */
export function ReportHeader({ current, params }: { current: (typeof reports)[number]["key"]; params: Params }) {
  const period = reportPeriod(params);
  return (
    <>
      <PageHeader
        title="Reports"
        actions={
          <Button asChild variant="outline">
            <a href={`/reports/export?report=${current}&period=${period}`} download>
              <Download aria-hidden="true" /> Export CSV
            </a>
          </Button>
        }
      />
      <nav aria-label="Reports" className="mb-4 flex gap-5 overflow-x-auto border-b sm:gap-7">
        {reports.map((report) => (
          <Link
            key={report.key}
            href={`${report.href}?period=${period}`}
            aria-current={report.key === current ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 border-transparent py-2.5 font-medium whitespace-nowrap text-muted-foreground hover:text-foreground",
              report.key === current && "border-primary text-foreground",
            )}
          >
            {report.label}
          </Link>
        ))}
      </nav>
      <Filters>
        <SelectFilter
          name="period"
          label="Period"
          value={period}
          options={periodKeys.map((key) => ({ value: key, label: periods[key].label }))}
        />
      </Filters>
    </>
  );
}

export const chartPoint = (key: string, label: string, amount: bigint, currency: string): ChartPoint => ({
  key,
  label,
  value: Number(moneyInput(amount, currency)),
  text: formatMoney(amount, currency),
});

/** The numbers behind a chart, for people who can't or don't want to read the picture. */
export function ChartTable({ points, head }: { points: ChartPoint[]; head: [string, string] }) {
  return (
    <details className="border-t px-4 py-3 sm:px-5">
      <summary className="w-fit rounded text-sm font-medium">Show as table</summary>
      <div className="mt-3 max-h-72 overflow-y-auto" tabIndex={0} role="region" aria-label={head[1]}>
        <table className="w-full max-w-md">
          <thead>
            <tr className="text-left text-sm text-muted-foreground">
              <th className="py-1 font-medium">{head[0]}</th>
              <th className="py-1 text-right font-medium">{head[1]}</th>
            </tr>
          </thead>
          <tbody>
            {points.toReversed().map((point) => (
              <tr key={point.key} className="border-t">
                <td className="py-1.5">{point.label}</td>
                <td className="py-1.5 text-right tabular-nums">{point.text}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** A thin bar that compares amounts in a list. The number next to it says the same. */
export function ShareBar({ part, whole }: { part: number; whole: number }) {
  return (
    <span aria-hidden="true" className="block h-1.5 rounded-[2px] bg-muted-foreground/20">
      <span
        className="block h-full rounded-[2px] bg-[var(--chart-1)]"
        style={{ width: `${whole > 0 ? (part / whole) * 100 : 0}%` }}
      />
    </span>
  );
}
