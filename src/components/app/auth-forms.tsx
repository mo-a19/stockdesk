"use client";

import { setUpWorkspace, signIn, signUp } from "@/server/actions/auth";
import { FormError, SubmitButton, TextField } from "./form";
import { useActionForm } from "./use-action-form";

export function SignInForm() {
  const form = useActionForm(signIn);
  return (
    <form onSubmit={form.onSubmit} noValidate className="mt-6 flex flex-col gap-4">
      <FormError>{form.error}</FormError>
      <TextField label="Email" name="email" type="email" autoComplete="email" error={form.fieldErrors.email} />
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        error={form.fieldErrors.password}
      />
      <SubmitButton pending={form.pending} size="lg">
        Log in
      </SubmitButton>
    </form>
  );
}

export function SignUpForm() {
  const form = useActionForm(signUp);
  return (
    <form onSubmit={form.onSubmit} noValidate className="mt-6 flex flex-col gap-4">
      <FormError>{form.error}</FormError>
      <TextField label="Your name" name="name" autoComplete="name" error={form.fieldErrors.name} />
      <TextField
        label="Company name"
        name="companyName"
        autoComplete="organization"
        error={form.fieldErrors.companyName}
      />
      <TextField label="Email" name="email" type="email" autoComplete="email" error={form.fieldErrors.email} />
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        hint="At least 10 characters."
        error={form.fieldErrors.password}
      />
      <SubmitButton pending={form.pending} size="lg">
        Create company
      </SubmitButton>
    </form>
  );
}

export function SetupForm() {
  const form = useActionForm(setUpWorkspace);
  return (
    <form onSubmit={form.onSubmit} noValidate className="mt-6 flex flex-col gap-4">
      <FormError>{form.error}</FormError>
      <TextField
        label="Company name"
        name="companyName"
        autoComplete="organization"
        error={form.fieldErrors.companyName}
      />
      <SubmitButton pending={form.pending} size="lg">
        Create company
      </SubmitButton>
    </form>
  );
}
