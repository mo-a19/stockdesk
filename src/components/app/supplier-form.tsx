"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { Supplier } from "@/db/schema";
import { saveSupplier } from "@/server/actions/orders";
import { FormError, SubmitButton, TextAreaField, TextField } from "./form";
import { useActionForm } from "./use-action-form";

export function SupplierForm({ supplier }: { supplier?: Supplier }) {
  const router = useRouter();
  const form = useActionForm(
    (data) => saveSupplier(supplier?.id ?? null, data),
    ({ id }) => {
      toast.success(supplier ? "Supplier saved" : "Supplier added");
      router.push(`/suppliers/${id}`);
    },
  );
  const errors = form.fieldErrors;
  return (
    <form onSubmit={form.onSubmit} noValidate className="max-w-2xl rounded-xl border bg-card p-4 sm:p-6">
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          className="sm:col-span-2"
          label="Name"
          name="name"
          defaultValue={supplier?.name}
          error={errors.name}
          autoFocus={!supplier}
        />
        <TextField label="Email" name="email" type="email" optional defaultValue={supplier?.email} error={errors.email} />
        <TextField label="Phone" name="phone" type="tel" optional defaultValue={supplier?.phone} error={errors.phone} />
        <TextField
          label="Website"
          name="website"
          type="url"
          optional
          defaultValue={supplier?.website ?? ""}
          error={errors.website}
          hint="Starts with https://"
        />
        <TextField
          label="Lead time in days"
          name="leadTimeDays"
          inputMode="numeric"
          optional
          defaultValue={supplier?.leadTimeDays ?? ""}
          error={errors.leadTimeDays}
          hint="How long a delivery usually takes."
        />
        <TextAreaField
          className="sm:col-span-2"
          label="Address"
          name="address"
          optional
          rows={3}
          defaultValue={supplier?.address}
          error={errors.address}
          hint="Printed on orders."
        />
        <TextAreaField
          className="sm:col-span-2"
          label="Notes"
          name="notes"
          optional
          rows={3}
          defaultValue={supplier?.notes}
          error={errors.notes}
          hint="Only your team sees these."
        />
      </div>
      <div className="mt-6 flex flex-col gap-4">
        <FormError>{form.error}</FormError>
        <div className="flex gap-2">
          <SubmitButton pending={form.pending}>{supplier ? "Save changes" : "Add supplier"}</SubmitButton>
          <Button asChild variant="ghost">
            <Link href={supplier ? `/suppliers/${supplier.id}` : "/suppliers"}>Cancel</Link>
          </Button>
        </div>
      </div>
    </form>
  );
}
