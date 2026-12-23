"use client";

import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { ActionResult } from "@/server/action";
import { FormError, SubmitButton } from "./form";
import { useActionForm } from "./use-action-form";

type Props = {
  title: string;
  description: string;
  submitLabel: string;
  success: string;
  action: (form: FormData) => Promise<ActionResult>;
  children: (errors: Record<string, string>) => ReactNode;
};

/** A form in a pop-up. It starts fresh every time it opens. */
export function FormDialog({ trigger, ...props }: Props & { trigger: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{props.title}</DialogTitle>
          <DialogDescription>{props.description}</DialogDescription>
        </DialogHeader>
        <Content {...props} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function Content({ submitLabel, success, action, children, onDone }: Props & { onDone: () => void }) {
  const form = useActionForm(action, () => {
    toast.success(success);
    onDone();
  });
  return (
    <form onSubmit={form.onSubmit} noValidate className="flex flex-col gap-4">
      {children(form.fieldErrors)}
      <FormError>{form.error}</FormError>
      <DialogFooter>
        <SubmitButton pending={form.pending}>{submitLabel}</SubmitButton>
      </DialogFooter>
    </form>
  );
}
