import { formatAverageCost, formatMoney } from "@/lib/money";
import { formatQuantity } from "@/lib/stock";
import type { Receipt } from "@/server/services/receiving";
import { LocalTime } from "./local-time";
import { Panel } from "./page";

/** The deliveries of an order, with what each product really cost. */
export function ReceiptList({ receipts, currency }: { receipts: Receipt[]; currency: string }) {
  const money = (amount: bigint) => formatMoney(amount, currency);
  return (
    <Panel className="mt-4 overflow-hidden" title="Deliveries">
      <ul className="divide-y">
        {receipts.map((receipt) => (
          <li key={receipt.id} className="p-4 sm:px-5">
            <p className="flex flex-wrap justify-between gap-x-6">
              <span className="font-medium">
                <LocalTime value={receipt.createdAt} />
              </span>
              <span className="text-sm text-muted-foreground">
                Received by {receipt.userName}
                {receipt.note && `. ${receipt.note}`}
              </span>
            </p>
            <ul className="mt-2 flex flex-col gap-2">
              {receipt.items.map((item) => (
                <li key={item.orderItemId} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4">
                  <span>
                    {formatQuantity(item.quantity)} {item.name}
                  </span>
                  <span className="text-right font-medium tabular-nums">{money(item.totalMinor)}</span>
                  <span className="text-sm text-muted-foreground">
                    Goods {money(item.goodsMinor)}
                    {item.shippingMinor > 0n && `, shipping ${money(item.shippingMinor)}`}
                    {item.dutyMinor > 0n && `, duty ${money(item.dutyMinor)}`}
                  </span>
                  <span className="text-right text-sm text-muted-foreground tabular-nums">
                    {formatAverageCost(item.totalMinor, item.quantity, currency)} each
                  </span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
