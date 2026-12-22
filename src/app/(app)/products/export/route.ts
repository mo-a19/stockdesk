import type { NextRequest } from "next/server";
import { getDb } from "@/db";
import { productsToCsv } from "@/lib/csv";
import { readParams } from "@/lib/params";
import { csvResponse } from "@/server/download";
import { listProductsForExport } from "@/server/services/products";
import { requireSession } from "@/server/session";

export async function GET(request: NextRequest) {
  const { ctx, workspace } = await requireSession();
  const params = await readParams(Promise.resolve(Object.fromEntries(request.nextUrl.searchParams)));
  const products = await listProductsForExport(await getDb(), ctx, {
    q: params.text("q"),
    category: params.text("category"),
    stock: params.oneOf("stock", ["low", "out"]),
    status: params.oneOf("status", ["archived"]),
  });
  return csvResponse("products", productsToCsv(products, workspace.currency));
}
