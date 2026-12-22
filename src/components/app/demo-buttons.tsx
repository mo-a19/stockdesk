"use client";

import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { roleLabels } from "@/lib/permissions";
import { signInToDemo } from "@/server/actions/auth";
import { FormError, SubmitButton } from "./form";
import { useActionForm } from "./use-action-form";

export function TryDemoButton({ className }: { className?: string }) {
  const form = useActionForm(signInToDemo);
  return (
    <form onSubmit={form.onSubmit} className="flex flex-col gap-2">
      <SubmitButton pending={form.pending} size="lg" className={className}>
        Try the demo
        <ArrowRight aria-hidden="true" />
      </SubmitButton>
      <FormError>{form.error}</FormError>
    </form>
  );
}

export function DemoRoleButtons() {
  const form = useActionForm(async (data: FormData) => signInToDemo(data));
  return (
    <div className="mt-8 border-t pt-6">
      <h2 className="font-semibold">Just looking? Open the demo as</h2>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {(["admin", "manager", "staff"] as const).map((role) => (
          <form key={role} onSubmit={form.onSubmit}>
            <input type="hidden" name="role" value={role} />
            <Button type="submit" variant="outline" className="w-full" disabled={form.pending}>
              {roleLabels[role]}
            </Button>
          </form>
        ))}
      </div>
      <div className="mt-3">
        <FormError>{form.error}</FormError>
      </div>
    </div>
  );
}
