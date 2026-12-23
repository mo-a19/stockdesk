import { DEFAULT_LEAD_DAYS, daysLeftText, lastsLong } from "@/lib/forecast";
import { formatDay } from "@/lib/orders";
import { formatQuantity } from "@/lib/stock";
import type { getReorderFacts } from "@/server/services/reorder";
import { Panel } from "./page";

const days = (count: number) => `${count} ${count === 1 ? "day" : "days"}`;

/** When a product runs out, and when to order how many. */
export function ReorderForecast({
  facts: { forecast, totalQuantity, onOrder, supplier },
  canOrder,
}: {
  facts: Awaited<ReturnType<typeof getReorderFacts>>;
  canOrder: boolean;
}) {
  if (!forecast) {
    return (
      <Panel className="mt-4" title="When to reorder">
        <p className="p-4 text-muted-foreground sm:px-5">
          There isn&apos;t enough history to tell yet. This needs two weeks in stock, and stock recorded as Sold or Used
          on two different days.
        </p>
      </Panel>
    );
  }
  const long = lastsLong(forecast);
  const facts = [
    ["Goes out", `${forecast.perWeek.toLocaleString("en-US", { maximumFractionDigits: 1 })} a week`],
    ["On order", onOrder > 0 ? formatQuantity(onOrder) : "Nothing"],
    ...(canOrder
      ? [
          [
            "Delivery takes",
            supplier?.leadTimeDays == null
              ? `${days(DEFAULT_LEAD_DAYS)} (our guess)`
              : `${days(supplier.leadTimeDays)} from ${supplier.name}`,
          ],
        ]
      : []),
  ];
  return (
    <Panel className="mt-4" title="When to reorder">
      <div className="grid gap-5 p-4 sm:p-5 lg:grid-cols-2 lg:gap-4">
        <div>
          <p className="text-xl font-semibold tracking-tight">
            {totalQuantity === 0
              ? "Out of stock now"
              : long
                ? "Lasts more than a year"
                : `Runs out around ${formatDay(forecast.runsOutOn)}`}
          </p>
          {totalQuantity > 0 && !long && (
            <p className="mt-1 text-muted-foreground">That is in {daysLeftText(forecast)}.</p>
          )}
          {canOrder && (!long || forecast.due) && (
            <p className={forecast.due ? "mt-3 font-semibold text-warning" : "mt-3 font-medium"}>
              {onOrder > 0 && `${formatQuantity(onOrder)} ${onOrder === 1 ? "is" : "are"} on order already. `}
              Order {formatQuantity(forecast.quantity)} {onOrder > 0 && "more "}
              {forecast.due ? "now" : `by ${formatDay(forecast.orderBy)}`}
            </p>
          )}
        </div>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="mt-0.5 font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <p className="border-t px-4 py-3 text-sm text-muted-foreground sm:px-5">
        An estimate from what was Sold or Used in the last 8 weeks, without the days it was out of stock.
        {canOrder && " The order allows for the delivery, a week of safety and about a month of sales."}
      </p>
    </Panel>
  );
}
