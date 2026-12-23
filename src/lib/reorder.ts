/**
 * How many to order of a product that runs low, or 0 when enough is on its way.
 * The usual reorder quantity is used, minus what is already on order, and always
 * enough to get above the reorder level again.
 */
export function suggestQuantity(product: {
  totalQuantity: number;
  reorderLevel: number;
  reorderQuantity: number;
  onOrder: number;
}): number {
  const { totalQuantity, reorderLevel, reorderQuantity, onOrder } = product;
  if (totalQuantity + onOrder > reorderLevel) return 0;
  return Math.max(reorderQuantity, reorderLevel + 1 - totalQuantity) - onOrder;
}
