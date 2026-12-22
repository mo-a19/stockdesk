"use client";

import { PackageOpen, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { formatQuantity } from "@/lib/stock";
import { saveTransfer } from "@/server/actions/stock";
import { FormError, SelectField, SubmitButton, TextField } from "./form";
import { EmptyState } from "./page";
import { ProductThumb } from "./product-thumb";

type Item = { id: string; name: string; sku: string; imageUrl: string | null; quantity: number };

export function TransferForm({
  locations,
  fromId,
  stock,
}: {
  locations: { id: string; name: string }[];
  fromId: string;
  stock: Item[];
}) {
  const router = useRouter();
  const [requestId] = useState(() => crypto.randomUUID());
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [search, setSearch] = useState("");
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<{ error: string; fields: Record<string, string> }>();
  const [loading, startLoading] = useTransition();
  const [saving, startSaving] = useTransition();

  const chosen = stock.filter((item) => quantities[item.id]?.trim());
  const problem = (item: Item) => {
    const text = quantities[item.id]?.trim();
    if (!text) return undefined;
    if (!/^[1-9]\d{0,8}$/.test(text)) return "Enter a whole number, 1 or more.";
    if (Number(text) > item.quantity) return `Only ${formatQuantity(item.quantity)} here.`;
  };
  const units = chosen.reduce((sum, item) => sum + (problem(item) ? 0 : Number(quantities[item.id])), 0);
  const words = search.trim().toLowerCase();
  // Chosen products stay visible while searching, so none are moved by surprise.
  const visible = stock.filter(
    (item) => !words || chosen.includes(item) || `${item.name} ${item.sku}`.toLowerCase().includes(words),
  );

  function submit() {
    if (!to) return setFailure({ error: "Choose where the stock is going.", fields: { toLocationId: "Choose a location." } });
    if (chosen.length === 0) return setFailure({ error: "Enter a quantity for at least one product.", fields: {} });
    if (chosen.some(problem)) return setFailure({ error: "Please fix the highlighted quantities.", fields: {} });
    startSaving(async () => {
      const result = await saveTransfer({
        fromLocationId: fromId,
        toLocationId: to,
        requestId,
        note,
        items: chosen.map((item) => ({ productId: item.id, quantity: Number(quantities[item.id]) })),
      });
      if (!result.ok) return setFailure({ error: result.error, fields: result.fieldErrors ?? {} });
      toast.success("Stock transferred");
      router.push("/transfers");
    });
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!saving) submit();
      }}
      className="rounded-xl border bg-card"
    >
      <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
        <SelectField
          label="From"
          name="from"
          value={fromId}
          disabled={loading}
          onChange={(event) => {
            const next = event.target.value;
            setQuantities({});
            setFailure(undefined);
            if (next === to) setTo("");
            startLoading(() => router.replace(`/transfers/new?from=${next}`, { scroll: false }));
          }}
        >
          {locations.map((location) => (
            <option key={location.id} value={location.id}>
              {location.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="To"
          name="to"
          value={to}
          onChange={(event) => setTo(event.target.value)}
          error={failure?.fields.toLocationId}
        >
          <option value="">Choose a location</option>
          {locations
            .filter((location) => location.id !== fromId)
            .map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
        </SelectField>
        <TextField
          className="sm:col-span-2 lg:col-span-1"
          label="Note"
          name="note"
          optional
          maxLength={300}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>

      <div className="border-t p-4 sm:px-5">
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label="Search products at this location"
            placeholder="Search by name or SKU"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
            className="pl-9"
          />
        </div>
      </div>

      {stock.length === 0 ? (
        <EmptyState icon={PackageOpen} title="Nothing in stock here">
          Choose another location to move stock from.
        </EmptyState>
      ) : visible.length === 0 ? (
        <p className="border-t px-5 py-8 text-center text-muted-foreground">No product matches your search.</p>
      ) : (
        <ul className="divide-y border-t" aria-busy={loading}>
          {visible.map((item) => {
            const error = problem(item);
            return (
              <li key={item.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                <ProductThumb name={item.name} src={item.imageUrl} className="max-sm:hidden" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{item.name}</p>
                  <p className="text-sm text-muted-foreground">
                    <span className="font-mono text-xs">{item.sku}</span>, {formatQuantity(item.quantity)} here
                  </p>
                  {error && (
                    <p id={`problem-${item.id}`} className="text-sm text-destructive">
                      {error}
                    </p>
                  )}
                </div>
                <Input
                  aria-label={`Quantity of ${item.name} to move`}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `problem-${item.id}` : undefined}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="0"
                  value={quantities[item.id] ?? ""}
                  onChange={(event) => setQuantities({ ...quantities, [item.id]: event.target.value })}
                  className="w-20 shrink-0 text-right tabular-nums"
                />
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-col gap-3 border-t p-4 sm:px-5">
        <FormError>{failure?.error}</FormError>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p aria-live="polite" className="text-muted-foreground">
            {chosen.length === 0
              ? "No products chosen yet"
              : `${formatQuantity(units)} ${units === 1 ? "unit" : "units"} of ${chosen.length} ${chosen.length === 1 ? "product" : "products"}`}
          </p>
          <SubmitButton pending={saving} disabled={loading}>
            Transfer stock
          </SubmitButton>
        </div>
      </div>
    </form>
  );
}
