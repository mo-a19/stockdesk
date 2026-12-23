import type { OrderInput, SupplierInput } from "@/lib/validation/orders";

let n = 0;

export const supplierInput = (values: Partial<SupplierInput> = {}): SupplierInput => ({
  name: `Supplier ${++n}`,
  email: "",
  phone: "",
  website: null,
  address: "",
  leadTimeDays: null,
  notes: "",
  ...values,
});

export const orderInput = (
  supplierId: string,
  locationId: string,
  items: [productId: string, quantity: number, unitCostMinor: bigint][],
): OrderInput => ({
  supplierId,
  locationId,
  expectedOn: null,
  notes: "",
  items: items.map(([productId, quantity, unitCostMinor]) => ({ productId, quantity, unitCostMinor })),
});
