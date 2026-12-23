"use client";

import { Check, Copy } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { Role } from "@/db/schema";
import { roleLabels } from "@/lib/permissions";
import { changeRole, createInvite } from "@/server/actions/workspace";
import { FormError, SelectField, SubmitButton, TextField } from "./form";
import { useActionForm } from "./use-action-form";

const roles = Object.entries(roleLabels) as [Role, string][];

export function InviteForm({ days }: { days: number }) {
  const [link, setLink] = useState<string>();
  const [copied, setCopied] = useState(false);
  const form = useActionForm(createInvite, ({ token }) => {
    setLink(`${window.location.origin}/invite/${token}`);
    setCopied(false);
  });

  if (link) {
    return (
      <div className="flex flex-col gap-3 p-4 sm:p-5">
        <p role="status">
          <span className="font-semibold">Your link is ready.</span> Send it yourself, for example by email. It works
          once, for {days} days. Copy it now: we can&apos;t show it again.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            readOnly
            aria-label="Invite link"
            value={link}
            onFocus={(event) => event.target.select()}
            className="font-mono text-sm"
          />
          <Button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                setCopied(true);
              } catch {
                toast.error("Your browser didn't allow copying. Select the link and copy it yourself.");
              }
            }}
          >
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copied ? "Copied" : "Copy link"}
          </Button>
        </div>
        <Button type="button" variant="ghost" className="self-start" onClick={() => setLink(undefined)}>
          Create another link
        </Button>
      </div>
    );
  }
  return (
    <form onSubmit={form.onSubmit} noValidate className="flex flex-col gap-4 p-4 sm:p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Who is it for?" name="label" autoComplete="off" error={form.fieldErrors.label} />
        <SelectField label="Role" name="role" defaultValue="staff" error={form.fieldErrors.role}>
          {roles.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
      </div>
      <FormError>{form.error}</FormError>
      <SubmitButton pending={form.pending} className="self-start">
        Create invite link
      </SubmitButton>
    </form>
  );
}

/** Nothing changes until Save is pressed, so nobody becomes an admin by accident. */
export function RoleSelect({ memberId, name, role }: { memberId: string; name: string; role: Role }) {
  const [choice, setChoice] = useState<Role>(role);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => {
          const result = await changeRole(memberId, choice);
          if (result.ok) toast.success(`${name} is now ${roleLabels[choice].toLowerCase()}`);
          else {
            setChoice(role);
            toast.error(result.error);
          }
        });
      }}
    >
      <NativeSelect
        aria-label={`Role of ${name}`}
        value={choice}
        onChange={(event) => setChoice(event.target.value as Role)}
        className="w-28"
      >
        {roles.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </NativeSelect>
      {choice !== role && (
        <SubmitButton pending={pending} size="sm">
          Save
        </SubmitButton>
      )}
    </form>
  );
}
