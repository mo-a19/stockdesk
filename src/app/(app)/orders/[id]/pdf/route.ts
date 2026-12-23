import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { orderName } from "@/lib/orders";
import { isUuid } from "@/lib/params";
import { AppError } from "@/server/errors";
import { renderOrderPdf } from "@/server/pdf/order";
import { getOrder } from "@/server/services/orders";
import { requirePageAccess } from "@/server/session";

export async function GET(_request: Request, { params }: RouteContext<"/orders/[id]/pdf">) {
  const { ctx, workspace } = await requirePageAccess("orders.receive");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  try {
    const details = await getOrder(await getDb(), ctx, id);
    const pdf = await renderOrderPdf({ ...details, company: workspace.name, currency: workspace.currency });
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${orderName(details.order.number)}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof AppError && error.code === "not_found") notFound();
    throw error;
  }
}
