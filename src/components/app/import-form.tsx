"use client";

import { CircleCheck, FileUp } from "lucide-react";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { checkImport, importProducts } from "@/server/actions/products";
import type { ImportRow } from "@/server/services/product-import";
import { FormError, SubmitButton } from "./form";
import { EmptyState, Panel } from "./page";

type Checked = { fileName: string; text: string; rows: ImportRow[] };
type Done = { created: number; updated: number; skipped: ImportRow[] };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function ImportForm() {
  const input = useRef<HTMLInputElement>(null);
  const [checked, setChecked] = useState<Checked>();
  const [done, setDone] = useState<Done>();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function readFile(file: File | undefined) {
    if (!file) return;
    setError(undefined);
    setChecked(undefined);
    if (file.size > 900_000) return setError("The file is too large. Split it into smaller files.");
    startTransition(async () => {
      const text = await file.text();
      const result = await checkImport(text);
      if (result.ok) setChecked({ fileName: file.name, text, rows: result.data });
      else setError(result.error);
    });
    // Lets people choose the same file again after fixing it.
    if (input.current) input.current.value = "";
  }

  if (done) {
    return (
      <Panel>
        <EmptyState
          icon={CircleCheck}
          title={`${plural(done.created, "product")} added, ${done.updated} updated`}
          action={
            <>
              <Button asChild>
                <Link href="/products">View products</Link>
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setDone(undefined);
                  setChecked(undefined);
                }}
              >
                Import another file
              </Button>
            </>
          }
        >
          {done.skipped.length > 0
            ? `${plural(done.skipped.length, "row")} had errors and ${done.skipped.length === 1 ? "was" : "were"} not imported.`
            : "Every row was imported."}
        </EmptyState>
        {done.skipped.length > 0 && <RowList rows={done.skipped} />}
      </Panel>
    );
  }

  const bad = checked?.rows.filter((row) => row.result === "error") ?? [];
  const good = checked?.rows.filter((row) => row.result !== "error") ?? [];

  return (
    <div className="flex flex-col gap-4">
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-input bg-card px-6 py-10 text-center hover:bg-accent/50 has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
        <FileUp className="size-7 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
        <span className="font-semibold">{checked ? "Choose a different file" : "Choose a CSV file"}</span>
        <span className="text-sm text-muted-foreground">
          {pending && !checked ? "Checking the file…" : (checked?.fileName ?? "We check every row before anything is saved.")}
        </span>
        <input
          ref={input}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          disabled={pending}
          onChange={(event) => readFile(event.target.files?.[0])}
        />
      </label>
      <FormError>{error}</FormError>

      {checked && (
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
            <p role="status">
              <strong>{plural(good.length, "row")} ready</strong>
              {bad.length > 0 && <span className="text-destructive">, {plural(bad.length, "row")} with errors</span>}
            </p>
            <SubmitButton
              type="button"
              pending={pending}
              disabled={good.length === 0}
              onClick={() => {
                setError(undefined);
                startTransition(async () => {
                  const result = await importProducts(checked.text);
                  if (result.ok) setDone(result.data);
                  else setError(result.error);
                });
              }}
            >
              Import {plural(good.length, "product")}
            </SubmitButton>
          </div>
          <RowList rows={[...bad, ...good]} />
        </Panel>
      )}
    </div>
  );
}

function RowList({ rows }: { rows: ImportRow[] }) {
  return (
    <ul className="max-h-[28rem] divide-y overflow-y-auto border-t first:border-t-0">
      {rows.map((row) => (
        <li key={row.row} className="flex items-start gap-3 px-4 py-2.5 sm:px-5">
          <span className="w-14 shrink-0 text-sm text-muted-foreground">Row {row.row}</span>
          <div className="min-w-0 flex-1">
            <p className="break-words">
              {row.sku && <span className="mr-2 font-mono text-sm">{row.sku}</span>}
              {row.name}
            </p>
            {row.errors.map((error) => (
              <p key={error} className="text-sm text-destructive">
                {error}
              </p>
            ))}
          </div>
          <Badge
            className={
              row.result === "error"
                ? "bg-destructive-soft text-destructive"
                : row.result === "new"
                  ? "bg-success-soft text-success"
                  : "bg-muted text-foreground"
            }
          >
            {row.result === "error" ? "Error" : row.result === "new" ? "New" : "Update"}
          </Badge>
        </li>
      ))}
    </ul>
  );
}
