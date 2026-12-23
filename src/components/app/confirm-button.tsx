"use client";

import { type ReactNode, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/server/action";
import { FormError, SubmitButton } from "./form";

/** A button that asks first, then runs a server action. */
export function ConfirmButton({
  action,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  success,
  icon,
  children,
}: {
  action: () => Promise<ActionResult>;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  success: string;
  /** A small button with only an icon. Give it a hidden text label. */
  icon?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError(undefined);
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant={icon ? "ghost" : "outline"} size={icon ? "icon" : "default"}>
          {children}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <FormError>{error}</FormError>
        <AlertDialogFooter>
          <AlertDialogCancel>{cancelLabel}</AlertDialogCancel>
          <SubmitButton
            type="button"
            pending={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await action();
                if (!result.ok) return setError(result.error);
                setOpen(false);
                toast.success(success);
              })
            }
          >
            {confirmLabel}
          </SubmitButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
