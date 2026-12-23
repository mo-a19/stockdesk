import { describe, expect, it } from "vitest";
import { landedCosts, shareAmount } from "@/lib/landed-cost";
import { suggestQuantity } from "@/lib/reorder";

const sum = (values: bigint[]) => values.reduce((a, b) => a + b, 0n);

describe("sharing costs", () => {
  it("shares by value and gives the leftover cents to the biggest rounding losses", () => {
    expect(shareAmount(100n, [1n, 1n, 1n])).toEqual([34n, 33n, 33n]);
    expect(shareAmount(1000n, [3000n, 1000n])).toEqual([750n, 250n]);
    expect(shareAmount(10n, [1n, 5n])).toEqual([2n, 8n]);
    expect(shareAmount(0n, [5n, 5n])).toEqual([0n, 0n]);
    expect(shareAmount(1n, [0n, 7n, 7n])).toEqual([0n, 1n, 0n]);
  });

  it("always adds up exactly", () => {
    let seed = 7;
    const next = (max: number) => (seed = (seed * 48271) % 2147483647) % max;
    for (let round = 0; round < 2000; round++) {
      const weights = Array.from({ length: 1 + next(12) }, () => BigInt(next(100_000)));
      weights[0] += 1n;
      const amount = BigInt(next(1_000_000));
      const shares = shareAmount(amount, weights);
      expect(sum(shares)).toBe(amount);
      shares.forEach((share, i) => {
        const exact = Number(amount * weights[i]) / Number(sum(weights));
        expect(Math.abs(Number(share) - exact)).toBeLessThan(1.000001);
      });
    }
  });

  it("works out the real cost of a delivery", () => {
    const costs = landedCosts([{ quantity: 10, unitCostMinor: 300n }, { quantity: 1, unitCostMinor: 1000n }], 801n, 333n);
    expect(costs).toEqual([
      { goodsMinor: 3000n, shippingMinor: 601n, dutyMinor: 250n, totalMinor: 3851n },
      { goodsMinor: 1000n, shippingMinor: 200n, dutyMinor: 83n, totalMinor: 1283n },
    ]);
  });

  it("shares by quantity when the goods were free", () => {
    const free = landedCosts([{ quantity: 3, unitCostMinor: 0n }, { quantity: 1, unitCostMinor: 0n }], 400n, 0n);
    expect(free.map((cost) => cost.totalMinor)).toEqual([300n, 100n]);
  });
});

it("suggests how many to order", () => {
  const suggest = (totalQuantity: number, reorderLevel: number, reorderQuantity: number, onOrder = 0) =>
    suggestQuantity({ totalQuantity, reorderLevel, reorderQuantity, onOrder });
  expect(suggest(3, 10, 24)).toBe(24);
  expect(suggest(3, 10, 24, 5)).toBe(19);
  expect(suggest(3, 10, 24, 8)).toBe(0);
  // Without a reorder quantity, just enough to get above the level.
  expect(suggest(3, 10, 0)).toBe(8);
  expect(suggest(0, 0, 0)).toBe(1);
  expect(suggest(0, 0, 0, 1)).toBe(0);
});
