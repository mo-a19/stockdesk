import "server-only";
import { notFound } from "next/navigation";
import { isUuid } from "@/lib/params";
import { AppError } from "./errors";

/** Shows the "not found" page when an item is missing or belongs to another company. */
export async function orNotFound<T>(id: string, load: () => Promise<T>): Promise<T> {
  if (!isUuid(id)) notFound();
  try {
    return await load();
  } catch (error) {
    if (error instanceof AppError && error.code === "not_found") notFound();
    throw error;
  }
}
