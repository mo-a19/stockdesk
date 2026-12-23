"use client";

import { useRef } from "react";
import { toast } from "sonner";
import type { Workspace } from "@/db/schema";
import { currencies } from "@/lib/money";
import { changePassword, deleteCompany, saveCompany, saveName } from "@/server/actions/workspace";
import { FormError, SelectField, SubmitButton, TextAreaField, TextField } from "./form";
import { useActionForm } from "./use-action-form";

type Company = Pick<Workspace, "name" | "email" | "phone" | "address" | "taxNumber" | "currency">;

const currencyNames = new Intl.DisplayNames("en", { type: "currency" });

export function CompanyForm({ company, canChangeCurrency }: { company: Company; canChangeCurrency: boolean }) {
  const form = useActionForm(saveCompany, () => toast.success("Company saved"));
  const errors = form.fieldErrors;
  return (
    <form onSubmit={form.onSubmit} noValidate className="flex flex-col gap-5 p-4 sm:p-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField label="Company name" name="name" defaultValue={company.name} error={errors.name} />
        <SelectField
          label="Currency"
          name="currency"
          defaultValue={company.currency}
          disabled={!canChangeCurrency}
          error={errors.currency}
          hint={canChangeCurrency ? "Choose this before you add products." : "Fixed, because you have products with prices."}
        >
          {currencies.map((code) => (
            <option key={code} value={code}>
              {code}, {currencyNames.of(code)}
            </option>
          ))}
        </SelectField>
        <TextField label="Email" name="email" type="email" optional defaultValue={company.email} error={errors.email} />
        <TextField label="Phone" name="phone" type="tel" optional defaultValue={company.phone} error={errors.phone} />
        <TextAreaField
          label="Address"
          name="address"
          optional
          rows={3}
          defaultValue={company.address}
          error={errors.address}
        />
        <TextField label="Tax number" name="taxNumber" optional defaultValue={company.taxNumber} error={errors.taxNumber} />
      </div>
      <FormError>{form.error}</FormError>
      <SubmitButton pending={form.pending} className="self-start">
        Save company
      </SubmitButton>
    </form>
  );
}

export function DeleteCompanyForm({ name }: { name: string }) {
  const form = useActionForm(deleteCompany);
  return (
    <form onSubmit={form.onSubmit} noValidate className="flex flex-col gap-4 p-4 sm:p-5">
      <p>
        This deletes all products, stock, orders and history of {name}, for everyone in the team.{" "}
        <span className="font-semibold">It can&apos;t be undone.</span>
      </p>
      <TextField
        className="max-w-sm"
        label={`Type ${name} to confirm`}
        name="confirmName"
        autoComplete="off"
        error={form.fieldErrors.confirmName}
      />
      <FormError>{form.error}</FormError>
      <SubmitButton pending={form.pending} variant="destructive" className="self-start">
        Delete company
      </SubmitButton>
    </form>
  );
}

export function NameForm({ name }: { name: string }) {
  const form = useActionForm(saveName, () => toast.success("Name saved"));
  return (
    <form onSubmit={form.onSubmit} noValidate className="flex flex-col gap-4 p-4 sm:p-5">
      <TextField
        label="Your name"
        name="name"
        autoComplete="name"
        defaultValue={name}
        error={form.fieldErrors.name}
        hint="Older history keeps the name you had then."
      />
      <FormError>{form.error}</FormError>
      <SubmitButton pending={form.pending} className="self-start">
        Save name
      </SubmitButton>
    </form>
  );
}

export function PasswordForm() {
  const element = useRef<HTMLFormElement>(null);
  const form = useActionForm(changePassword, () => {
    toast.success("Password changed. Other devices are logged out.");
    element.current?.reset();
  });
  return (
    <form ref={element} onSubmit={form.onSubmit} noValidate className="flex flex-col gap-4 p-4 sm:p-5">
      <TextField
        label="Current password"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        error={form.fieldErrors.currentPassword}
      />
      <TextField
        label="New password"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        hint="At least 10 characters."
        error={form.fieldErrors.newPassword}
      />
      <FormError>{form.error}</FormError>
      <SubmitButton pending={form.pending} className="self-start">
        Change password
      </SubmitButton>
    </form>
  );
}
