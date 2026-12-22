import { cn } from "cn";
import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatChange, formatQuantity, movementLabels, reasonLabel } from "@/lib/stock";
import type { Movement } from "@/server/services/history";
import { LocalTime } from "./local-time";

function describe(m: Movement) {
  const isMove = m.type === "transfer_in" || m.type === "transfer_out";
  return isMove || m.type === "count" ? movementLabels[m.type] : reasonLabel(m.reason);
}

function Change({ value }: { value: number }) {
  return (
    <span className={cn("font-medium tabular-nums", value > 0 ? "text-success" : "text-destructive")}>
      {formatChange(value)}
    </span>
  );
}

/** Stock history: a table on wide screens and a list on phones. */
export function HistoryList({ rows, hideProduct }: { rows: Movement[]; hideProduct?: boolean }) {
  return (
    <>
      <Table className="hidden lg:table">
        <TableHeader>
          <TableRow>
            <TableHead className="pl-5">When</TableHead>
            {!hideProduct && <TableHead>Product</TableHead>}
            <TableHead>Location</TableHead>
            <TableHead>What happened</TableHead>
            <TableHead className="text-right">Before</TableHead>
            <TableHead className="text-right">Change</TableHead>
            <TableHead className="text-right">After</TableHead>
            <TableHead className="pr-5">Who</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((m) => (
            <TableRow key={m.id}>
              <TableCell className="pl-5 text-muted-foreground">
                <LocalTime value={m.createdAt} />
              </TableCell>
              {!hideProduct && (
                <TableCell className="max-w-56 whitespace-normal">
                  <Link href={`/products/${m.productId}`} className="font-medium hover:underline">
                    {m.productName}
                  </Link>
                </TableCell>
              )}
              <TableCell>{m.locationName}</TableCell>
              <TableCell className="max-w-64 whitespace-normal">
                {describe(m)}
                {m.note && <span className="block text-muted-foreground">{m.note}</span>}
              </TableCell>
              <TableCell className="text-right tabular-nums">{formatQuantity(m.before)}</TableCell>
              <TableCell className="text-right">
                <Change value={m.change} />
              </TableCell>
              <TableCell className="text-right font-medium tabular-nums">{formatQuantity(m.after)}</TableCell>
              <TableCell className="pr-5 text-muted-foreground">{m.userName}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <ul className="divide-y lg:hidden">
        {rows.map((m) => (
          <li key={m.id} className="flex items-start justify-between gap-4 px-4 py-3">
            <div className="min-w-0">
              {hideProduct ? (
                <p className="font-medium">{describe(m)}</p>
              ) : (
                <Link href={`/products/${m.productId}`} className="font-medium hover:underline">
                  {m.productName}
                </Link>
              )}
              <p className="text-sm text-muted-foreground">
                {!hideProduct && `${describe(m)}, `}
                {m.locationName}
              </p>
              {m.note && <p className="text-sm text-muted-foreground">{m.note}</p>}
              <p className="text-sm text-muted-foreground">
                <LocalTime value={m.createdAt} /> by {m.userName}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <Change value={m.change} />
              <p className="text-sm whitespace-nowrap text-muted-foreground tabular-nums">
                {formatQuantity(m.before)} to {formatQuantity(m.after)}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
