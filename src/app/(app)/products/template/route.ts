import { csvTemplate } from "@/lib/csv";
import { csvResponse } from "@/server/download";
import { requireSession } from "@/server/session";

export async function GET() {
  await requireSession();
  return csvResponse("products-example", csvTemplate());
}
