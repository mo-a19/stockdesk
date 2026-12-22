"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { Product } from "@/db/schema";
import { moneyInput } from "@/lib/money";
import { saveProduct } from "@/server/actions/products";
import { FormError, SubmitButton, TextAreaField, TextField } from "./form";
import { useActionForm } from "./use-action-form";

export function ProductForm({
  product,
  currency,
  categories,
}: {
  product?: Product;
  currency: string;
  categories: string[];
}) {
  const router = useRouter();
  const form = useActionForm(
    (data) => saveProduct(product?.id ?? null, data),
    ({ id }) => {
      toast.success(product ? "Product saved" : "Product added");
      router.push(`/products/${id}`);
    },
  );
  const errors = form.fieldErrors;
  const money = (value: bigint | undefined) => (value === undefined ? "" : moneyInput(value, currency));

  return (
    <form onSubmit={form.onSubmit} noValidate className="max-w-2xl rounded-xl border bg-card p-4 sm:p-6">
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          className="sm:col-span-2"
          label="Name"
          name="name"
          defaultValue={product?.name}
          error={errors.name}
          autoFocus={!product}
        />
        <TextField
          label="SKU"
          name="sku"
          defaultValue={product?.sku}
          error={errors.sku}
          hint="Your own code for this product."
          autoComplete="off"
        />
        <TextField
          label="Category"
          name="category"
          optional
          list="categories"
          defaultValue={product?.category}
          error={errors.category}
          autoComplete="off"
        />
        <datalist id="categories">
          {categories.map((category) => (
            <option key={category} value={category} />
          ))}
        </datalist>
        <TextField
          label="Selling price"
          name="priceMinor"
          inputMode="decimal"
          prefix={currency}
          defaultValue={money(product?.priceMinor)}
          error={errors.priceMinor}
        />
        <TextField
          label="Usual cost"
          name="costMinor"
          inputMode="decimal"
          prefix={currency}
          defaultValue={money(product?.costMinor)}
          error={errors.costMinor}
          hint="Used until your first delivery. After that, the real average cost is worked out for you."
        />
        <TextField
          label="Reorder level"
          name="reorderLevel"
          inputMode="numeric"
          defaultValue={product?.reorderLevel ?? 0}
          error={errors.reorderLevel}
          hint="Warn me at or below this. 0 means no warning."
        />
        <TextField
          label="Reorder quantity"
          name="reorderQuantity"
          inputMode="numeric"
          defaultValue={product?.reorderQuantity ?? 0}
          error={errors.reorderQuantity}
          hint="How many to order when it runs low."
        />
        <TextField
          className="sm:col-span-2"
          label="Image address"
          name="imageUrl"
          type="url"
          optional
          defaultValue={product?.imageUrl ?? ""}
          error={errors.imageUrl}
          hint="A web address that starts with https://"
        />
        <TextAreaField
          className="sm:col-span-2"
          label="Description"
          name="description"
          optional
          rows={3}
          defaultValue={product?.description}
          error={errors.description}
        />
      </div>
      <div className="mt-6 flex flex-col gap-4">
        <FormError>{form.error}</FormError>
        <div className="flex gap-2">
          <SubmitButton pending={form.pending}>{product ? "Save changes" : "Add product"}</SubmitButton>
          <Button asChild variant="ghost">
            <Link href={product ? `/products/${product.id}` : "/products"}>Cancel</Link>
          </Button>
        </div>
      </div>
    </form>
  );
}
