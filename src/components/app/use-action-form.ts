"use client";

import { type FormEvent, useRef, useState, useTransition } from "react";
import type { ActionResult } from "@/server/action";

/**
 * Sends a form to a server action and keeps what the user typed when it fails.
 * After a failed save, focus moves to the first field with a problem.
 */
export function useActionForm<T>(
  action: (form: FormData) => Promise<ActionResult<T>>,
  onSuccess?: (data: T) => void,
) {
  const [pending, startTransition] = useTransition();
  const [failure, setFailure] = useState<{ error: string; fieldErrors: Record<string, string> } | null>(null);
  const busy = useRef(false);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    const form = event.currentTarget;
    const data = new FormData(form);
    startTransition(async () => {
      try {
        const result = await action(data);
        // A redirecting action returns nothing.
        if (!result) return;
        if (result.ok) {
          setFailure(null);
          onSuccess?.(result.data);
        } else {
          setFailure({ error: result.error, fieldErrors: result.fieldErrors ?? {} });
          const first = Object.keys(result.fieldErrors ?? {})[0];
          const field = first ? form.elements.namedItem(first) : null;
          if (field instanceof HTMLElement) field.focus();
        }
      } finally {
        busy.current = false;
      }
    });
  }

  return { onSubmit, pending, error: failure?.error, fieldErrors: failure?.fieldErrors ?? {} };
}
