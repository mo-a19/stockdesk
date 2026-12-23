"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createLowStockDrafts } from "@/server/actions/orders";
import { FormError, SelectField, SubmitButton } from "./form";
import { useActionForm } from "./use-action-form";

const orders = (count: number) => `${count} draft ${count === 1 ? "order" : "orders"}`;

export function LowStockForm({
  count,
  products,
  locations,
}: {
  /** How many suppliers need an order. */
  count: number;
  products: number;
  locations: { id: string; name: string }[];
}) {
  const router = useRouter();
  const form = useActionForm(createLowStockDrafts, ({ created }) => {
    toast.success(`${orders(created)} created`);
    router.push("/orders?status=draft");
  });
  return (
    <form onSubmit={form.onSubmit} noValidate className="mb-4 rounded-xl border bg-card p-4 sm:p-5">
      <p>
        <span className="font-semibold">
          {products} {products === 1 ? "product" : "products"} to order from {count}{" "}
          {count === 1 ? "supplier" : "suppliers"}.
        </span>{" "}
        <span className="text-muted-foreground">You can change the drafts before you approve them.</span>
      </p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <SelectField
          className="sm:w-64"
          label="Deliver to"
          name="locationId"
          defaultValue={locations.length === 1 ? locations[0].id : ""}
          error={form.fieldErrors.locationId}
        >
          <option value="">Choose a location</option>
          {locations.map((location) => (
            <option key={location.id} value={location.id}>
              {location.name}
            </option>
          ))}
        </SelectField>
        <SubmitButton pending={form.pending} className={form.fieldErrors.locationId ? "sm:mb-6.5" : undefined}>
          Create {orders(count)}
        </SubmitButton>
      </div>
      <div className={form.error ? "mt-3" : undefined}>
        <FormError>{form.error}</FormError>
      </div>
    </form>
  );
}
