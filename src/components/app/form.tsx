"use client";

import { cn } from "cn";
import { CircleAlert, LoaderCircle } from "lucide-react";
import { type ComponentProps, useId } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";

type FieldProps = {
  label: string;
  name: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  className?: string;
};

function FieldShell({
  id,
  label,
  hint,
  error,
  optional,
  className,
  children,
}: FieldProps & { id: string; children: React.ReactNode }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <Label htmlFor={id} className="flex items-baseline justify-between gap-2">
        {label}
        {optional && <span className="text-xs font-normal text-muted-foreground">Optional</span>}
      </Label>
      {children}
      {error ? (
        <p id={`${id}-note`} className="text-sm text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-note`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function useField({ hint, error }: Pick<FieldProps, "hint" | "error">) {
  const id = useId();
  return {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": hint || error ? `${id}-note` : undefined,
  } as const;
}

export function TextField({
  label,
  hint,
  error,
  optional,
  className,
  prefix,
  ...input
}: FieldProps & Omit<ComponentProps<"input">, "name" | "prefix"> & { prefix?: string }) {
  const field = useField({ hint, error });
  const control = <Input {...field} {...input} className={prefix ? "pl-12" : undefined} />;
  return (
    <FieldShell {...{ label, hint, error, optional, className }} name={input.name} id={field.id}>
      {prefix ? (
        <div className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground"
          >
            {prefix}
          </span>
          {control}
        </div>
      ) : (
        control
      )}
    </FieldShell>
  );
}

export function TextAreaField({
  label,
  hint,
  error,
  optional,
  className,
  ...input
}: FieldProps & Omit<ComponentProps<"textarea">, "name">) {
  const field = useField({ hint, error });
  return (
    <FieldShell {...{ label, hint, error, optional, className }} name={input.name} id={field.id}>
      <Textarea {...field} {...input} />
    </FieldShell>
  );
}

export function SelectField({
  label,
  hint,
  error,
  optional,
  className,
  children,
  ...input
}: FieldProps & Omit<ComponentProps<"select">, "name" | "size">) {
  const field = useField({ hint, error });
  return (
    <FieldShell {...{ label, hint, error, optional, className }} name={input.name} id={field.id}>
      <NativeSelect className="w-full" {...field} {...input}>
        {children}
      </NativeSelect>
    </FieldShell>
  );
}

export function FormError({ children }: { children?: string }) {
  return (
    <div role="alert" className={children ? undefined : "hidden"}>
      {children && (
        <p className="flex items-start gap-2 rounded-lg bg-destructive-soft px-3 py-2.5 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {children}
        </p>
      )}
    </div>
  );
}

export function SubmitButton({
  pending,
  children,
  ...props
}: ComponentProps<typeof Button> & { pending: boolean }) {
  return (
    <Button type="submit" disabled={pending || props.disabled} aria-busy={pending} {...props}>
      {pending && <LoaderCircle className="animate-spin" aria-hidden="true" />}
      {children}
    </Button>
  );
}
