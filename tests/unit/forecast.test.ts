import { describe, expect, it } from "vitest";
import { dailyDemand, type DayOfStock, daysLeftText, forecast } from "@/lib/forecast";
import { dayFromNow } from "@/lib/orders";

const now = new Date("2026-06-30T15:00:00Z");
const ago = (days: number) => dayFromNow(-days, now);
const sale = (days: number, out: number): DayOfStock => ({ day: ago(days), out, change: -out });

describe("dailyDemand", () => {
  it("spreads sales over the last 8 weeks", () => {
    const days = [sale(0, 14), sale(20, 14), sale(55, 28), sale(56, 1000)];
    expect(dailyDemand({ stock: 10, since: ago(200), days }, now)).toBe(1);
  });

  it("counts a new product from its first day", () => {
    expect(dailyDemand({ stock: 10, since: ago(19), days: [sale(1, 10), sale(8, 10)] }, now)).toBe(1);
  });

  it("leaves out days without stock", () => {
    // Sold out 28 days ago and refilled today, so only 28 days before that and today count.
    const days = [{ day: ago(0), out: 0, change: 50 }, sale(28, 29), sale(40, 29)];
    expect(dailyDemand({ stock: 50, since: ago(200), days }, now)).toBe(2);
  });

  it("gives no answer without enough history", () => {
    expect(dailyDemand({ stock: 5, since: ago(12), days: [sale(1, 3), sale(2, 3)] }, now)).toBeNull();
    expect(dailyDemand({ stock: 5, since: ago(100), days: [sale(1, 30)] }, now)).toBeNull();
    expect(dailyDemand({ stock: 5, since: ago(100), days: [] }, now)).toBeNull();
    // Sold out for almost all of the time.
    const days = [sale(50, 3), sale(51, 3)];
    expect(dailyDemand({ stock: 0, since: ago(100), days }, now)).toBeNull();
  });
});

describe("forecast", () => {
  const base = { perDay: 2, stock: 100, onOrder: 0, leadTimeDays: 10, reorderQuantity: 0 };

  it("says when to order, in time for the delivery and a week of safety", () => {
    expect(forecast(base, now)).toEqual({
      perWeek: 14,
      daysLeft: 50,
      runsOutOn: "2026-08-19",
      orderBy: "2026-08-02",
      due: false,
      quantity: 60,
    });
  });

  it("orders more when it is already late", () => {
    // 17 days at 2 a day is 34, and 18 are left. The month after that needs 60.
    expect(forecast({ ...base, stock: 18 }, now)).toMatchObject({ daysLeft: 9, orderBy: ago(0), due: true, quantity: 76 });
    expect(forecast({ ...base, stock: 0 }, now)).toMatchObject({ daysLeft: 0, runsOutOn: ago(0), due: true, quantity: 94 });
  });

  it("counts what is on its way for the order, not for the day it runs out", () => {
    expect(forecast({ ...base, stock: 18, onOrder: 76 }, now)).toMatchObject({ daysLeft: 9, due: false, quantity: 60 });
  });

  it("is never due again right after ordering what it says", () => {
    for (const perDay of [0.02, 0.3, 1, 7.77]) {
      for (const stock of [0, 1, 40]) {
        const first = forecast({ ...base, perDay, stock }, now);
        expect(forecast({ ...base, perDay, stock, onOrder: first.quantity }, now).due).toBe(false);
      }
    }
  });

  it("uses the reorder quantity as a minimum, and two weeks without a lead time", () => {
    expect(forecast({ ...base, stock: 18, reorderQuantity: 200 }, now).quantity).toBe(200);
    expect(forecast({ ...base, leadTimeDays: null }, now).orderBy).toBe("2026-07-29");
  });

  it("puts the days in words", () => {
    expect([0, 1, 9, 366].map((daysLeft) => daysLeftText({ daysLeft }))).toEqual([
      "less than a day",
      "about 1 day",
      "about 9 days",
      "more than a year",
    ]);
  });
});
