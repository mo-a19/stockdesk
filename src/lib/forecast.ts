import { dayFromNow } from "./orders";

/** Sales of the last 8 weeks decide the speed. */
export const FORECAST_DAYS = 56;
/** With fewer days in stock, or sales on only one day, a forecast would be a guess. */
const MIN_DAYS_IN_STOCK = 14;
const MIN_DAYS_WITH_SALES = 2;
/** Used when the supplier has no lead time, or there is no supplier yet. */
export const DEFAULT_LEAD_DAYS = 14;
/** Deliveries come late and sales go up, so order a week earlier than needed. */
const SAFETY_DAYS = 7;
/** An order should last a month after it arrives. */
const COVER_DAYS = 30;

/** What happened to a product on one day, in all locations together. */
export type DayOfStock = { day: string; out: number; change: number };

/**
 * How many go out per day, or null when there isn't enough history.
 * Days without stock are left out, because nothing could be sold then.
 */
export function dailyDemand(
  { stock, since, days }: { stock: number; since: string; days: DayOfStock[] },
  now = new Date(),
): number | null {
  const byDay = new Map(days.map((row) => [row.day, row]));
  let atEndOfDay = stock;
  let total = 0;
  let inStock = 0;
  let withSales = 0;
  // Walks back from today, so the stock of every day follows from the stock now.
  for (let i = 0; i < FORECAST_DAYS; i++) {
    const day = dayFromNow(-i, now);
    if (day < since) break;
    const { out, change } = byDay.get(day) ?? { out: 0, change: 0 };
    if (atEndOfDay > 0 || out > 0) inStock++;
    if (out > 0) withSales++;
    total += out;
    atEndOfDay -= change;
  }
  return inStock < MIN_DAYS_IN_STOCK || withSales < MIN_DAYS_WITH_SALES ? null : total / inStock;
}

export type Forecast = {
  perWeek: number;
  /** Whole days until the stock that is here now is gone. */
  daysLeft: number;
  runsOutOn: string;
  /** The last good day to order. Today when it is already late. */
  orderBy: string;
  /** True when it should be ordered now. */
  due: boolean;
  quantity: number;
};

/** When a product runs out, when to order it and how many. Stock on its way counts for the order. */
export function forecast(
  {
    perDay,
    stock,
    onOrder,
    leadTimeDays,
    reorderQuantity,
  }: { perDay: number; stock: number; onOrder: number; leadTimeDays: number | null; reorderQuantity: number },
  now = new Date(),
): Forecast {
  const waitDays = (leadTimeDays ?? DEFAULT_LEAD_DAYS) + SAFETY_DAYS;
  const available = stock + onOrder;
  const daysLeft = Math.floor(stock / perDay);
  const daysToOrder = Math.max(0, Math.floor(available / perDay) - waitDays);
  const short = Math.max(0, perDay * waitDays - available);
  return {
    perWeek: perDay * 7,
    daysLeft,
    runsOutOn: dayFromNow(daysLeft, now),
    orderBy: dayFromNow(daysToOrder, now),
    due: daysToOrder === 0,
    quantity: Math.max(reorderQuantity, Math.ceil(short + perDay * COVER_DAYS)),
  };
}

/** Past a year the exact day means nothing. */
export const lastsLong = (row: Pick<Forecast, "daysLeft">) => row.daysLeft > 365;

export function daysLeftText({ daysLeft }: Pick<Forecast, "daysLeft">): string {
  if (lastsLong({ daysLeft })) return "more than a year";
  if (daysLeft < 1) return "less than a day";
  return `about ${daysLeft} ${daysLeft === 1 ? "day" : "days"}`;
}
