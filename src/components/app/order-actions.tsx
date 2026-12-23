"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import type { OrderStatus } from "@/db/schema";
import { changeOrderStatus } from "@/server/actions/orders";
import { ConfirmButton } from "./confirm-button";
import { SubmitButton } from "./form";

/** The next steps for an order. Only shows what is allowed for its status. */
export function OrderActions({ id, version, status }: { id: string; version: number; status: OrderStatus }) {
  const [pending, startTransition] = useTransition();
  const next =
    status === "draft"
      ? { to: "approved", label: "Approve", done: "Order approved" }
      : status === "approved"
        ? { to: "sent", label: "Mark as sent", done: "Order marked as sent" }
        : null;
  const canCancel = status !== "received" && status !== "cancelled";
  return (
    <>
      {canCancel && (
        <ConfirmButton
          action={changeOrderStatus.bind(null, id, version, "cancelled")}
          title="Cancel this order?"
          description={
            status === "partly_received"
              ? "What already arrived stays in stock. You can't receive the rest afterwards."
              : "This can't be undone, but you can copy the order later. If you already sent it, tell the supplier too."
          }
          confirmLabel="Cancel order"
          cancelLabel="Keep order"
          success="Order cancelled"
        >
          Cancel order
        </ConfirmButton>
      )}
      {next && (
        <SubmitButton
          type="button"
          pending={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await changeOrderStatus(id, version, next.to);
              if (result.ok) toast.success(next.done);
              else toast.error(result.error);
            })
          }
        >
          {next.label}
        </SubmitButton>
      )}
    </>
  );
}
