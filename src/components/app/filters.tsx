"use client";

import { cn } from "cn";
import { LoaderCircle, Search } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";

/** Filters that apply by themselves and are kept in the web address, so they can be shared. */
export function Filters({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [pending, startTransition] = useTransition();
  useEffect(() => () => clearTimeout(timer.current), []);

  function apply() {
    clearTimeout(timer.current);
    if (!form.current) return;
    const query = new URLSearchParams();
    for (const [name, value] of new FormData(form.current)) {
      if (typeof value === "string" && value.trim()) query.set(name, value.trim());
    }
    startTransition(() => router.replace(query.size ? `${path}?${query}` : path, { scroll: false }));
  }

  return (
    <form
      ref={form}
      role="search"
      className="relative mb-4 grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap"
      onSubmit={(event) => {
        event.preventDefault();
        apply();
      }}
      onChange={(event) => {
        clearTimeout(timer.current);
        if ((event.target as HTMLElement).tagName === "INPUT") timer.current = setTimeout(apply, 300);
        else apply();
      }}
    >
      {children}
      <LoaderCircle
        aria-hidden="true"
        className={cn("absolute -top-6 right-0 size-4 animate-spin text-muted-foreground sm:static", !pending && "invisible")}
      />
    </form>
  );
}

export function SearchFilter({ label, placeholder, value }: { label: string; placeholder: string; value?: string }) {
  return (
    <div className="relative col-span-2 sm:w-72">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input type="search" name="q" aria-label={label} placeholder={placeholder} defaultValue={value} className="bg-card pl-9" />
    </div>
  );
}

export function SelectFilter({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label: string;
  value?: string;
  options: { value: string; label: string }[];
}) {
  return (
    <NativeSelect
      name={name}
      aria-label={label}
      defaultValue={value ?? ""}
      className="w-full min-w-0 rounded-lg bg-card sm:w-auto sm:max-w-48"
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </NativeSelect>
  );
}
