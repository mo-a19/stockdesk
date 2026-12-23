"use client";

import { useState } from "react";
import { landedCosts } from "@/lib/landed-cost";
import { divideRounded, formatMoney } from "@/lib/money";

const usd = (amount: bigint) => formatMoney(amount, "USD");

const delivery = [
  { name: "Olive wood board", quantity: 12, unitCostMinor: 2180n, priceMinor: 3900n },
  { name: "Glass storage jar", quantity: 48, unitCostMinor: 590n, priceMinor: 1250n },
];
const goods = delivery.reduce((sum, item) => sum + item.unitCostMinor * BigInt(item.quantity), 0n);

const margin = (price: bigint, cost: bigint) => `${Math.round((Number(price - cost) / Number(price)) * 100)}%`;

/** Works out a sample delivery with the same code that books real ones. */
export function CostCalculator() {
  const [shipping, setShipping] = useState(120);
  const [duty, setDuty] = useState(45);
  const costs = landedCosts(delivery, BigInt(shipping) * 100n, BigInt(duty) * 100n);
  const total = costs.reduce((sum, cost) => sum + cost.totalMinor, 0n);

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="grid gap-6 border-b p-5 sm:grid-cols-2 sm:gap-8 sm:p-7">
        <Slider label="Shipping" value={shipping} max={300} onChange={setShipping} />
        <Slider label="Import duty" value={duty} max={150} onChange={setDuty} />
      </div>
      <ul className="divide-y">
        {delivery.map((item, i) => {
          const each = divideRounded(costs[i].totalMinor, BigInt(item.quantity));
          return (
            <li key={item.name} className="p-5 sm:px-7">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h3 className="font-semibold">{item.name}</h3>
                  <p className="text-sm text-muted-foreground">
                    {item.quantity} pieces at {usd(item.unitCostMinor)}, sold for {usd(item.priceMinor)}
                  </p>
                </div>
                <p className="text-right">
                  <span className="block text-2xl font-semibold tracking-tight sm:text-3xl">{usd(each)}</span>
                  <span className="text-sm text-muted-foreground">real cost each</span>
                </p>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-muted-foreground">Margin on the order price</dt>
                  <dd className="font-medium">{margin(item.priceMinor, item.unitCostMinor)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Margin on the real cost</dt>
                  <dd className="font-medium">{margin(item.priceMinor, each)}</dd>
                </div>
              </dl>
            </li>
          );
        })}
      </ul>
      <p className="border-t bg-muted px-5 py-4 text-sm sm:px-7" aria-live="polite">
        Goods {usd(goods)}, plus {usd(total - goods)} to get them here. Together{" "}
        <span className="font-semibold">{usd(total)}</span>.
      </p>
    </div>
  );
}

function Slider({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between font-medium">
        {label}
        <span className="text-lg font-semibold">${value}</span>
      </span>
      <input
        type="range"
        min={0}
        max={max}
        step={5}
        value={value}
        aria-valuetext={`${value} dollars`}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-2 h-8 w-full cursor-pointer rounded-md accent-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      />
    </label>
  );
}
