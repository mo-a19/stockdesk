/**
 * Splits an amount over several items in proportion to their weights.
 *
 * Every share is rounded down first. The cents that are left go one by one to
 * the items that lost the most by rounding, so the shares always add up exactly.
 */
export function shareAmount(amount: bigint, weights: bigint[]): bigint[] {
  const total = weights.reduce((sum, weight) => sum + weight, 0n);
  if (total === 0n) throw new Error("Can't share an amount over nothing");
  const shares = weights.map((weight) => (amount * weight) / total);
  const lost = weights.map((weight) => (amount * weight) % total);
  let left = amount - shares.reduce((sum, share) => sum + share, 0n);
  const order = weights.map((_, i) => i).sort((a, b) => (lost[a] === lost[b] ? a - b : lost[a] > lost[b] ? -1 : 1));
  for (const i of order) {
    if (left === 0n) break;
    shares[i] += 1n;
    left -= 1n;
  }
  return shares;
}

export type LandedItem = { goodsMinor: bigint; shippingMinor: bigint; dutyMinor: bigint; totalMinor: bigint };

/** What a delivery really cost per product: the goods plus a share of shipping and duty, by value. */
export function landedCosts(
  items: { quantity: number; unitCostMinor: bigint }[],
  shippingMinor: bigint,
  dutyMinor: bigint,
): LandedItem[] {
  if (items.length === 0) return [];
  const goods = items.map((item) => item.unitCostMinor * BigInt(item.quantity));
  // Free goods have no value to share by, so then the quantity decides.
  const weights = goods.some((value) => value > 0n) ? goods : items.map((item) => BigInt(item.quantity));
  const shipping = shareAmount(shippingMinor, weights);
  const duty = shareAmount(dutyMinor, weights);
  return goods.map((goodsMinor, i) => ({
    goodsMinor,
    shippingMinor: shipping[i],
    dutyMinor: duty[i],
    totalMinor: goodsMinor + shipping[i] + duty[i],
  }));
}
