"use client";

import { PackageCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { landedCosts } from "@/lib/landed-cost";
import { formatAverageCost, formatMoney, parseMoney } from "@/lib/money";
import { formatQuantity } from "@/lib/stock";
import { receiveOrder } from "@/server/actions/orders";
import { FormError, SubmitButton, TextField } from "./form";

type Line = { id: string; name: string; sku: string; left: number; unitCostMinor: bigint };

export function ReceiveForm({
  orderId,
  version,
  currency,
  lines,
}: {
  orderId: string;
  version: number;
  currency: string;
  lines: Line[];
}) {
  const router = useRouter();
  const [requestId] = useState(() => crypto.randomUUID());
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [shipping, setShipping] = useState("");
  const [duty, setDuty] = useState("");
  const [note, setNote] = useState("");
  const [failure, setFailure] = useState<{ error: string; fields: Record<string, string> }>();
  const [saving, startSaving] = useTransition();
  const errors = failure?.fields ?? {};

  const problem = (line: Line) => {
    const text = quantities[line.id]?.trim();
    if (!text || text === "0") return undefined;
    if (!/^[1-9]\d{0,6}$/.test(text)) return "Enter a whole number.";
    if (Number(text) > line.left) return `Only ${formatQuantity(line.left)} left to receive.`;
  };
  const arrived = lines.filter((line) => !["", "0"].includes(quantities[line.id]?.trim() ?? ""));
  const valid = arrived.filter((line) => !problem(line));
  const costs = landedCosts(
    valid.map((line) => ({ quantity: Number(quantities[line.id]), unitCostMinor: line.unitCostMinor })),
    parseMoney(shipping, currency) ?? 0n,
    parseMoney(duty, currency) ?? 0n,
  );
  const total = costs.reduce((sum, cost) => sum + cost.totalMinor, 0n);
  const units = valid.reduce((sum, line) => sum + Number(quantities[line.id]), 0);

  function submit() {
    if (arrived.length === 0) {
      return setFailure({ error: "Enter what arrived for at least one product.", fields: {} });
    }
    if (arrived.some(problem)) return setFailure({ error: "Please fix the highlighted quantities.", fields: {} });
    startSaving(async () => {
      const result = await receiveOrder(orderId, {
        requestId,
        version,
        shippingMinor: shipping,
        dutyMinor: duty,
        note,
        items: arrived.map((line) => ({ orderItemId: line.id, quantity: quantities[line.id] })),
      });
      if (!result.ok) return setFailure({ error: result.error, fields: result.fieldErrors ?? {} });
      toast.success("Delivery added to stock");
      router.push(`/orders/${orderId}`);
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
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
        <h2 className="font-semibold">What arrived?</h2>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setQuantities(Object.fromEntries(lines.map((line) => [line.id, String(line.left)])));
            setFailure(undefined);
          }}
        >
          <PackageCheck aria-hidden="true" /> Everything
        </Button>
      </div>
      <ul className="divide-y">
        {lines.map((line) => {
          const error = problem(line) ?? errors[line.id];
          const cost = costs[valid.indexOf(line)];
          return (
            <li key={line.id} className="flex items-center gap-3 px-4 py-3 sm:gap-5 sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{line.name}</p>
                <p className="text-sm text-muted-foreground">
                  <span className="font-mono text-xs">{line.sku}</span>, {formatMoney(line.unitCostMinor, currency)} on
                  the order
                </p>
                {error ? (
                  <p id={`problem-${line.id}`} className="text-sm text-destructive">
                    {error}
                  </p>
                ) : (
                  cost &&
                  cost.totalMinor !== cost.goodsMinor && (
                    <p className="text-sm text-success">
                      {formatAverageCost(cost.totalMinor, Number(quantities[line.id]), currency)} with shipping and duty
                    </p>
                  )
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Input
                  aria-label={`Quantity of ${line.name} that arrived`}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `problem-${line.id}` : undefined}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="0"
                  value={quantities[line.id] ?? ""}
                  onChange={(event) => {
                    setQuantities({ ...quantities, [line.id]: event.target.value });
                    setFailure(undefined);
                  }}
                  className="w-20 text-right tabular-nums"
                />
                <span className="w-14 text-sm text-muted-foreground">of {formatQuantity(line.left)}</span>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="grid gap-4 border-t p-4 sm:grid-cols-3 sm:p-5">
        <TextField
          label="Shipping"
          name="shippingMinor"
          inputMode="decimal"
          prefix={currency}
          optional
          autoComplete="off"
          value={shipping}
          onChange={(event) => setShipping(event.target.value)}
          error={errors.shippingMinor}
        />
        <TextField
          label="Duty"
          name="dutyMinor"
          inputMode="decimal"
          prefix={currency}
          optional
          autoComplete="off"
          value={duty}
          onChange={(event) => setDuty(event.target.value)}
          error={errors.dutyMinor}
        />
        <TextField
          label="Note"
          name="note"
          optional
          maxLength={300}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          error={errors.note}
          hint="For example the delivery note number."
        />
        <p className="text-sm text-muted-foreground sm:col-span-3">
          Shipping and duty are shared over the products by their value, so your average cost is the real one.
        </p>
      </div>

      <div className="flex flex-col gap-3 border-t p-4 sm:px-5">
        <FormError>{failure?.error}</FormError>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p aria-live="polite" className="text-muted-foreground">
            {valid.length === 0 ? (
              "Nothing entered yet"
            ) : (
              <>
                {formatQuantity(units)} {units === 1 ? "unit" : "units"}, together{" "}
                <span className="font-semibold text-foreground">{formatMoney(total, currency)}</span>
              </>
            )}
          </p>
          <div className="flex gap-2">
            <Button asChild variant="ghost">
              <Link href={`/orders/${orderId}`}>Cancel</Link>
            </Button>
            <SubmitButton pending={saving}>Add to stock</SubmitButton>
          </div>
        </div>
      </div>
    </form>
  );
}
