"use client";

import { cn } from "cn";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { formatQuantity, stockInReasons, stockOutReasons } from "@/lib/stock";
import { saveAdjustment } from "@/server/actions/stock";
import { FormError, SelectField, SubmitButton, TextField } from "./form";
import { useActionForm } from "./use-action-form";

type Mode = "in" | "out" | "count";
type Place = { id: string; name: string; quantity: number };
type Props = { product: { id: string; name: string }; locations: Place[] };

const modes: { value: Mode; label: string }[] = [
  { value: "in", label: "Add" },
  { value: "out", label: "Remove" },
  { value: "count", label: "Count" },
];

export function AdjustDialog({ product, locations }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Adjust stock</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Adjust stock</DialogTitle>
          <DialogDescription>{product.name}</DialogDescription>
        </DialogHeader>
        {/* The form starts fresh each time the window opens. */}
        <AdjustForm product={product} locations={locations} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function AdjustForm({ product, locations, onDone }: Props & { onDone: () => void }) {
  const [requestId] = useState(() => crypto.randomUUID());
  const [mode, setMode] = useState<Mode>("in");
  const [locationId, setLocationId] = useState(locations[0]?.id ?? "");
  const [quantity, setQuantity] = useState("");
  const form = useActionForm(saveAdjustment, () => {
    toast.success("Stock updated");
    onDone();
  });

  const place = locations.find((location) => location.id === locationId);
  const before = place?.quantity ?? 0;
  const entered = /^\d{1,9}$/.test(quantity.trim()) ? Number(quantity) : null;
  const after = entered === null ? null : mode === "count" ? entered : mode === "in" ? before + entered : before - entered;
  const reasons = mode === "in" ? stockInReasons : stockOutReasons;

  return (
    <form onSubmit={form.onSubmit} noValidate className="flex flex-col gap-4">
      <input type="hidden" name="productId" value={product.id} />
      <input type="hidden" name="requestId" value={requestId} />

      <fieldset>
        <legend className="sr-only">What do you want to do?</legend>
        <div className="grid grid-cols-3 rounded-lg bg-muted p-1">
          {modes.map((option) => (
            <label
              key={option.value}
              className={cn(
                "flex h-9 cursor-pointer items-center justify-center rounded-md font-medium text-muted-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                mode === option.value && "bg-card text-foreground shadow-sm",
              )}
            >
              <input
                type="radio"
                name="mode"
                value={option.value}
                checked={mode === option.value}
                onChange={() => setMode(option.value)}
                className="sr-only"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>

      <SelectField
        label="Location"
        name="locationId"
        value={locationId}
        onChange={(event) => setLocationId(event.target.value)}
        error={form.fieldErrors.locationId}
      >
        {locations.map((location) => (
          <option key={location.id} value={location.id}>
            {location.name} ({formatQuantity(location.quantity)})
          </option>
        ))}
      </SelectField>

      <div className="grid grid-cols-2 gap-3">
        <TextField
          label={mode === "count" ? "Counted quantity" : "Quantity"}
          name="quantity"
          inputMode="numeric"
          autoComplete="off"
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
          error={form.fieldErrors.quantity}
        />
        {mode === "count" ? (
          <input type="hidden" name="reason" value="count" />
        ) : (
          <SelectField key={mode} label="Reason" name="reason" error={form.fieldErrors.reason}>
            {Object.entries(reasons).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectField>
        )}
      </div>

      <TextField label="Note" name="note" optional maxLength={300} error={form.fieldErrors.note} />

      <p aria-live="polite" className="rounded-lg bg-muted px-3 py-2.5">
        {after === null ? (
          <span className="text-muted-foreground">Enter a quantity to see the result.</span>
        ) : after < 0 ? (
          <span className="text-destructive">
            {place?.name} only has {formatQuantity(before)}.
          </span>
        ) : (
          <>
            {place?.name}: <span className="tabular-nums">{formatQuantity(before)}</span> to{" "}
            <strong className="tabular-nums">{formatQuantity(after)}</strong>
          </>
        )}
      </p>
      <FormError>{form.error}</FormError>
      <DialogFooter>
        <SubmitButton pending={form.pending}>Save stock change</SubmitButton>
      </DialogFooter>
    </form>
  );
}
