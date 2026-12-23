"use client";

import { Plus, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoney, moneyInput, parseMoney } from "@/lib/money";
import { MAX_ORDER_LINES } from "@/lib/validation/orders";
import { saveOrder } from "@/server/actions/orders";
import { FormError, SelectField, SubmitButton, TextAreaField, TextField } from "./form";

type Product = { id: string; name: string; sku: string; costMinor: bigint };
type Line = { productId: string; name: string; sku: string; quantity: string; cost: string };

export type OrderFormValues = {
  supplierId: string;
  locationId: string;
  expectedOn: string;
  notes: string;
  items: { productId: string; name: string; sku: string; quantity: number; unitCostMinor: bigint }[];
};

export function OrderForm({
  currency,
  suppliers,
  prices,
  products,
  locations,
  initial,
  editing,
}: {
  currency: string;
  suppliers: { id: string; name: string; leadTimeDays: number | null }[];
  prices: { supplierId: string; productId: string; costMinor: bigint }[];
  products: Product[];
  locations: { id: string; name: string }[];
  initial: OrderFormValues;
  editing?: { orderId: string; version: number };
}) {
  const router = useRouter();
  const [requestId] = useState(() => crypto.randomUUID());
  const [supplierId, setSupplierId] = useState(initial.supplierId);
  const [locationId, setLocationId] = useState(initial.locationId);
  const [expectedOn, setExpectedOn] = useState(initial.expectedOn);
  const [notes, setNotes] = useState(initial.notes);
  const [lines, setLines] = useState<Line[]>(() =>
    initial.items.map(({ quantity, unitCostMinor, ...item }) => ({
      ...item,
      quantity: String(quantity),
      cost: moneyInput(unitCostMinor, currency),
    })),
  );
  const [search, setSearch] = useState("");
  const [failure, setFailure] = useState<{ error: string; fields: Record<string, string> }>();
  const [saving, startSaving] = useTransition();
  const searchBox = useRef<HTMLInputElement>(null);
  const errors = failure?.fields ?? {};

  const supplier = suppliers.find((row) => row.id === supplierId);
  const priceOf = (supplierPrices: string, product: Product) =>
    prices.find((price) => price.supplierId === supplierPrices && price.productId === product.id)?.costMinor;

  const words = search.trim().toLowerCase();
  const available = products.filter((product) => !lines.some((line) => line.productId === product.id));
  const supplied = available.filter((product) => priceOf(supplierId, product) !== undefined);
  // Without a search, suggest what this supplier sells. A search looks through everything.
  const matches = words
    ? available
        .filter((product) => `${product.name} ${product.sku}`.toLowerCase().includes(words))
        .sort((a, b) => Number(supplied.includes(b)) - Number(supplied.includes(a)))
    : supplied;

  function chooseSupplier(next: string) {
    // Costs the user hasn't touched follow the supplier. Typed ones stay.
    setLines((current) =>
      current.map((line) => {
        const product = products.find((row) => row.id === line.productId);
        if (!product) return line;
        const before = moneyInput(priceOf(supplierId, product) ?? product.costMinor, currency);
        const after = moneyInput(priceOf(next, product) ?? product.costMinor, currency);
        return line.cost === before ? { ...line, cost: after } : line;
      }),
    );
    setSupplierId(next);
    setFailure(undefined);
  }

  function add(product: Product) {
    const cost = moneyInput(priceOf(supplierId, product) ?? product.costMinor, currency);
    setLines([...lines, { productId: product.id, name: product.name, sku: product.sku, quantity: "1", cost }]);
    setSearch("");
    setFailure(undefined);
    searchBox.current?.focus();
  }

  const change = (index: number, values: Partial<Line>) => {
    setLines(lines.map((line, i) => (i === index ? { ...line, ...values } : line)));
    if (failure) setFailure(undefined);
  };

  const lineTotal = (line: Line): bigint | null => {
    const cost = parseMoney(line.cost, currency);
    return cost !== null && /^\d{1,7}$/.test(line.quantity.trim()) ? cost * BigInt(line.quantity.trim()) : null;
  };
  const total = lines.reduce((sum, line) => sum + (lineTotal(line) ?? 0n), 0n);

  function submit() {
    startSaving(async () => {
      const result = await saveOrder(editing ?? { requestId }, {
        supplierId,
        locationId,
        expectedOn,
        notes,
        items: lines.map((line) => ({
          productId: line.productId,
          quantity: line.quantity,
          unitCostMinor: line.cost,
        })),
      });
      if (!result.ok) {
        const fields = result.fieldErrors ?? {};
        return setFailure({ error: fields.items ?? result.error, fields });
      }
      toast.success(editing ? "Order saved" : "Draft order created");
      router.push(`/orders/${result.data.id}`);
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
          label="Supplier"
          name="supplierId"
          value={supplierId}
          onChange={(event) => chooseSupplier(event.target.value)}
          error={errors.supplierId}
          hint={
            supplier && supplier.leadTimeDays !== null
              ? `Usually takes ${supplier.leadTimeDays} ${supplier.leadTimeDays === 1 ? "day" : "days"}.`
              : undefined
          }
        >
          <option value="">Choose a supplier</option>
          {suppliers.map((row) => (
            <option key={row.id} value={row.id}>
              {row.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Deliver to"
          name="locationId"
          value={locationId}
          onChange={(event) => setLocationId(event.target.value)}
          error={errors.locationId}
        >
          <option value="">Choose a location</option>
          {locations.map((row) => (
            <option key={row.id} value={row.id}>
              {row.name}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Expected on"
          name="expectedOn"
          type="date"
          optional
          value={expectedOn}
          onChange={(event) => setExpectedOn(event.target.value)}
          error={errors.expectedOn}
          hint="Left empty, we use the lead time when you send it."
        />
      </div>

      <section aria-label="Products on this order" className="border-t">
        {lines.length > 0 && (
          <div
            aria-hidden="true"
            className="hidden grid-cols-[minmax(0,1fr)_5.5rem_8.5rem_7.5rem_2.25rem] gap-x-3 border-b px-5 py-2 text-right text-sm font-medium md:grid"
          >
            <span className="text-left">Product</span>
            <span>Quantity</span>
            <span>Cost for one</span>
            <span>Total</span>
          </div>
        )}
        {lines.length > 0 && (
          <ul className="divide-y border-b">
            {lines.map((line, index) => {
              const quantityError = errors[`items.${index}.quantity`];
              const costError = errors[`items.${index}.unitCostMinor`];
              const lineError = quantityError ?? costError;
              const sum = lineTotal(line);
              return (
                <li
                  key={line.productId}
                  className="grid grid-cols-[5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5 md:grid-cols-[minmax(0,1fr)_5.5rem_8.5rem_7.5rem_auto]"
                >
                  <div className="col-span-2 min-w-0 max-md:row-start-1 md:col-span-1">
                    <p className="font-medium">{line.name}</p>
                    <p className="font-mono text-xs text-muted-foreground">{line.sku}</p>
                  </div>
                  <Input
                    aria-label={`Quantity of ${line.name}`}
                    aria-invalid={quantityError ? true : undefined}
                    aria-describedby={lineError ? `line-${index}` : undefined}
                    inputMode="numeric"
                    autoComplete="off"
                    value={line.quantity}
                    onChange={(event) => change(index, { quantity: event.target.value })}
                    className="text-right tabular-nums"
                  />
                  <div className="relative">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground"
                    >
                      {currency}
                    </span>
                    <Input
                      aria-label={`Cost for one ${line.name}`}
                      aria-invalid={costError ? true : undefined}
                      aria-describedby={lineError ? `line-${index}` : undefined}
                      inputMode="decimal"
                      autoComplete="off"
                      value={line.cost}
                      onChange={(event) => change(index, { cost: event.target.value })}
                      className="pl-12 text-right tabular-nums"
                    />
                  </div>
                  <p className="text-right font-medium tabular-nums">
                    {sum === null ? "" : formatMoney(sum, currency)}
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${line.name}`}
                    onClick={() => {
                      setLines(lines.filter((_, i) => i !== index));
                      setFailure(undefined);
                      searchBox.current?.focus();
                    }}
                    className="max-md:col-start-3 max-md:row-start-1 max-md:justify-self-end"
                  >
                    <X aria-hidden="true" />
                  </Button>
                  {lineError && (
                    <p id={`line-${index}`} className="col-span-full text-sm text-destructive">
                      {lineError}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <div className="p-4 sm:px-5">
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              ref={searchBox}
              type="search"
              aria-label="Search products to add"
              placeholder="Search products to add"
              value={search}
              disabled={lines.length >= MAX_ORDER_LINES}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                if (words && matches[0]) add(matches[0]);
              }}
              className="pl-9"
            />
          </div>
          {matches.length > 0 ? (
            <>
              <p className="mt-3 mb-1 text-sm text-muted-foreground">
                {words ? "Matching products" : `Sold by ${supplier?.name}`}
              </p>
              <ul className="-mx-2">
                {matches.slice(0, 8).map((product) => (
                  <li key={product.id}>
                    <button
                      type="button"
                      onClick={() => add(product)}
                      className="flex min-h-10 w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Plus className="size-4 shrink-0 text-primary" aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="sr-only">Add </span>
                        {product.name}
                      </span>
                      <span className="text-sm text-muted-foreground tabular-nums">
                        {formatMoney(priceOf(supplierId, product) ?? product.costMinor, currency)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {matches.length > 8 && (
                <p className="mt-1 text-sm text-muted-foreground">
                  And {matches.length - 8} more. {words ? "Keep typing" : "Search"} to find them.
                </p>
              )}
            </>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">
              {words
                ? "No product matches your search."
                : supplier
                  ? "Search to add any product."
                  : "Choose a supplier to see what they sell, or search for any product."}
            </p>
          )}
        </div>
      </section>

      <div className="border-t p-4 sm:px-5">
        <TextAreaField
          label="Notes for the supplier"
          name="notes"
          optional
          rows={3}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          error={errors.notes}
          hint="Printed on the order."
        />
      </div>

      <div className="flex flex-col gap-3 border-t p-4 sm:px-5">
        <FormError>{failure?.error}</FormError>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p aria-live="polite">
            <span className="text-muted-foreground">Total </span>
            <span className="text-lg font-semibold">{formatMoney(total, currency)}</span>
          </p>
          <div className="flex gap-2">
            <Button asChild variant="ghost">
              <Link href={editing ? `/orders/${editing.orderId}` : "/orders"}>Cancel</Link>
            </Button>
            <SubmitButton pending={saving}>{editing ? "Save changes" : "Create draft"}</SubmitButton>
          </div>
        </div>
      </div>
    </form>
  );
}
