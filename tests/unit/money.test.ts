import { describe, expect, it } from "vitest";
import { divideRounded, formatAverageCost, formatMoney, moneyInput, parseMoney } from "@/lib/money";
import { valueOfChange } from "@/server/services/stock";

describe("money", () => {
  it("reads amounts exactly", () => {
    expect(parseMoney("12.50", "USD")).toBe(1250n);
    expect(parseMoney("1,234.5", "USD")).toBe(123450n);
    expect(parseMoney(".99", "USD")).toBe(99n);
    expect(parseMoney("0.07", "USD")).toBe(7n);
    expect(parseMoney("1200", "JPY")).toBe(1200n);
    expect(parseMoney("999999999999.99", "USD")).toBe(99999999999999n);
  });

  it("rejects anything that isn't a clear amount", () => {
    for (const text of ["", ".", "-5", "1.234", "12,50", "1e3", "$5", "abc", "1.2.3"]) {
      expect(parseMoney(text, "USD"), text).toBeNull();
    }
    expect(parseMoney("12.5", "JPY")).toBeNull();
  });

  it("writes amounts", () => {
    expect(formatMoney(123450n, "USD")).toBe("$1,234.50");
    expect(formatMoney(5n, "USD")).toBe("$0.05");
    expect(formatMoney(1200n, "JPY")).toBe("¥1,200");
    expect(moneyInput(7n, "USD")).toBe("0.07");
    // Too large for a normal number, but still exact.
    expect(formatMoney(9007199254740993n, "USD")).toBe("$90,071,992,547,409.93");
  });

  it("rounds halves up", () => {
    expect(divideRounded(5n, 2n)).toBe(3n);
    expect(divideRounded(10n, 3n)).toBe(3n);
    expect(divideRounded(11n, 3n)).toBe(4n);
  });

  it("shows average cost with extra digits only when needed", () => {
    expect(formatAverageCost(700n, 3, "USD")).toBe("$2.3333");
    expect(formatAverageCost(750n, 3, "USD")).toBe("$2.50");
  });
});

describe("average cost", () => {
  it("never leaves cents behind when all stock leaves one by one", () => {
    const product = { totalQuantity: 3, stockValueMinor: 1000n, costMinor: 0n };
    while (product.totalQuantity > 0) {
      product.stockValueMinor += valueOfChange(product, -1);
      product.totalQuantity -= 1;
      expect(product.stockValueMinor).toBeGreaterThanOrEqual(0n);
    }
    expect(product.stockValueMinor).toBe(0n);
  });

  it("uses the usual cost for the first stock and the average after that", () => {
    expect(valueOfChange({ totalQuantity: 0, stockValueMinor: 0n, costMinor: 250n }, 4)).toBe(1000n);
    expect(valueOfChange({ totalQuantity: 4, stockValueMinor: 1200n, costMinor: 250n }, 2)).toBe(600n);
  });
});
