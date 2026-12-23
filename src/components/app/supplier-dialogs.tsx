"use client";

import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { SupplierContact } from "@/db/schema";
import { moneyInput } from "@/lib/money";
import { saveContact, saveSupplierProduct } from "@/server/actions/orders";
import { SelectField, TextField } from "./form";
import { FormDialog } from "./form-dialog";

export function ContactDialog({ supplierId, contact }: { supplierId: string; contact?: SupplierContact }) {
  return (
    <FormDialog
      trigger={
        contact ? (
          <Button variant="ghost" size="icon" aria-label={`Edit ${contact.name}`}>
            <Pencil aria-hidden="true" />
          </Button>
        ) : (
          <Button variant="ghost" size="sm">
            <Plus aria-hidden="true" /> Add contact
          </Button>
        )
      }
      title={contact ? "Edit contact" : "Add contact"}
      description="A person you talk to at this supplier."
      submitLabel={contact ? "Save contact" : "Add contact"}
      success={contact ? "Contact saved" : "Contact added"}
      action={saveContact.bind(null, supplierId, contact?.id ?? null)}
    >
      {(errors) => (
        <>
          <TextField label="Name" name="name" defaultValue={contact?.name} error={errors.name} />
          <TextField label="Job title" name="jobTitle" optional defaultValue={contact?.jobTitle} error={errors.jobTitle} />
          <TextField label="Email" name="email" type="email" optional defaultValue={contact?.email} error={errors.email} />
          <TextField label="Phone" name="phone" type="tel" optional defaultValue={contact?.phone} error={errors.phone} />
        </>
      )}
    </FormDialog>
  );
}

type Choice = { id: string; name: string; sku: string; costMinor: bigint };
type Link = { productId: string; name: string; supplierSku: string; costMinor: bigint; preferred: boolean };

export function SupplierProductDialog({
  supplierId,
  currency,
  link,
  choices = [],
}: {
  supplierId: string;
  currency: string;
  link?: Link;
  choices?: Choice[];
}) {
  return (
    <FormDialog
      trigger={
        link ? (
          <Button variant="ghost" size="icon" aria-label={`Edit ${link.name}`}>
            <Pencil aria-hidden="true" />
          </Button>
        ) : (
          <Button variant="ghost" size="sm">
            <Plus aria-hidden="true" /> Add product
          </Button>
        )
      }
      title={link ? link.name : "Add product"}
      description="What this supplier calls the product, and what they charge for one."
      submitLabel={link ? "Save product" : "Add product"}
      success={link ? "Product saved" : "Product added"}
      action={saveSupplierProduct.bind(null, supplierId)}
    >
      {(errors) => <SupplierProductFields {...{ errors, currency, link, choices }} />}
    </FormDialog>
  );
}

function SupplierProductFields({
  errors,
  currency,
  link,
  choices,
}: {
  errors: Record<string, string>;
  currency: string;
  link?: Link;
  choices: Choice[];
}) {
  const [cost, setCost] = useState(link ? moneyInput(link.costMinor, currency) : "");
  return (
    <>
      {link ? (
        <input type="hidden" name="productId" value={link.productId} />
      ) : (
        <SelectField
          label="Product"
          name="productId"
          defaultValue=""
          error={errors.productId}
          onChange={(event) => {
            const product = choices.find((choice) => choice.id === event.target.value);
            if (product) setCost(moneyInput(product.costMinor, currency));
          }}
        >
          <option value="">Choose a product</option>
          {choices.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name} ({product.sku})
            </option>
          ))}
        </SelectField>
      )}
      <TextField
        label="Supplier's code"
        name="supplierSku"
        optional
        defaultValue={link?.supplierSku}
        error={errors.supplierSku}
        autoComplete="off"
      />
      <TextField
        label="Cost for one"
        name="costMinor"
        inputMode="decimal"
        prefix={currency}
        value={cost}
        onChange={(event) => setCost(event.target.value)}
        error={errors.costMinor}
      />
      <label className="flex min-h-9 items-center gap-2.5">
        <input
          type="checkbox"
          name="preferred"
          defaultChecked={link?.preferred}
          className="size-4.5 accent-primary"
        />
        Reorder this product here
      </label>
    </>
  );
}
