import type { NextRequest } from "next/server";
import { getDb } from "@/db";
import { toCsv } from "@/lib/csv";
import { moneyInput } from "@/lib/money";
import { readParams } from "@/lib/params";
import { periodKeys, weeksLeft } from "@/lib/reports";
import { csvResponse } from "@/server/download";
import { getMovers, getSpending, getStockValueByProduct } from "@/server/services/reports";
import { requirePageAccess } from "@/server/session";

export async function GET(request: NextRequest) {
  const { ctx, workspace } = await requirePageAccess("reports.view");
  const params = await readParams(Promise.resolve(Object.fromEntries(request.nextUrl.searchParams)));
  const period = params.oneOf("period", periodKeys) ?? "13w";
  const report = params.oneOf("report", ["stock", "spending", "movers"]) ?? "stock";
  const db = await getDb();
  const money = (amount: bigint) => moneyInput(amount, workspace.currency);

  if (report === "spending") {
    const { suppliers } = await getSpending(db, ctx, period);
    return csvResponse(
      `spending-${period}`,
      toCsv(
        ["supplier", "deliveries", "goods", "shipping", "duty", "total", "currency"],
        suppliers.map((row) => [
          row.name, String(row.deliveries), money(row.goods), money(row.shipping), money(row.duty), money(row.total),
          workspace.currency,
        ]),
      ),
    );
  }
  if (report === "movers") {
    const movers = await getMovers(db, ctx, period);
    return csvResponse(
      `movers-${period}`,
      toCsv(
        ["sku", "name", "units_out", "units_per_week", "quantity_in_stock", "weeks_of_stock_left", "last_out"],
        movers.map((row) => [
          row.sku, row.name, String(row.units), row.perWeek.toFixed(2), String(row.stock),
          weeksLeft(row.stock, row.perWeek)?.toFixed(1) ?? "", row.lastDay ?? "",
        ]),
      ),
    );
  }
  const products = await getStockValueByProduct(db, ctx);
  return csvResponse(
    "stock-value",
    toCsv(
      ["sku", "name", "category", "quantity_in_stock", "stock_value", "currency"],
      products.map((row) => [row.sku, row.name, row.category, String(row.units), money(row.value), workspace.currency]),
    ),
  );
}
