import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { expect, it } from "vitest";
import type { OrderStatus } from "@/db/schema";
import { renderOrderPdf } from "@/server/pdf/order";
import type { OrderDetails } from "@/server/services/orders";

/** An order with made-up lines. Only the fields the PDF prints matter. */
function details(count: number, status: OrderStatus): OrderDetails {
  const items = Array.from({ length: count }, (_, i) => ({
    id: randomUUID(),
    sku: `SKU-${i + 1}`,
    name: i === 0 ? "Żółć krém Ελλάδα Привет, a product with quite a long name" : `Product ${i + 1}`,
    supplierSku: i % 2 ? "" : `CW-${1000 + i}`,
    quantity: 1200,
    unitCostMinor: 333n,
  }));
  return {
    order: {
      number: 1001,
      status,
      expectedOn: "2026-02-03",
      notes: "Please call before delivery.",
      sentAt: status === "draft" ? null : new Date("2026-01-20T10:00:00Z"),
      createdAt: new Date("2026-01-19T10:00:00Z"),
    },
    supplier: { name: "Clay Works", address: "1 Kiln Lane\nPottery Town", email: "orders@clay.example" },
    location: { name: "Main stockroom", address: "2 High Street" },
    items,
    events: [],
    totalMinor: BigInt(count) * 1200n * 333n,
  } as unknown as OrderDetails;
}

it("makes a PDF with one page for a short order and more for a long one", async () => {
  const pages = async (count: number, status: OrderStatus) => {
    const pdf = await renderOrderPdf({ ...details(count, status), company: { name: "Fernhill Supply Co.", email: "buying@fernhill.example", phone: "", address: "Riverside Road 14\nFernhill 2040", taxNumber: "GB 123", currency: "EUR" } });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    if (process.env.KEEP_PDF) await writeFile(`${process.env.KEEP_PDF}-${status}.pdf`, pdf);
    return pdf.toString("latin1").match(/\/Type \/Page\b/g)?.length;
  };
  expect(await pages(5, "draft")).toBe(1);
  expect(await pages(45, "sent")).toBeGreaterThan(1);
});
