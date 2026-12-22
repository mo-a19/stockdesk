import { MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHeader, Panel } from "@/components/app/page";
import { TransferForm } from "@/components/app/transfer-form";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { readParams, type SearchParams } from "@/lib/params";
import { listActiveLocations, listStockAtLocation } from "@/server/services/locations";
import { requirePageAccess } from "@/server/session";

export const metadata: Metadata = { title: "New transfer" };

export default async function NewTransferPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx } = await requirePageAccess("stock.transfer");
  const params = await readParams(searchParams);
  const db = await getDb();
  const locations = await listActiveLocations(db, ctx);
  const from = locations.find((location) => location.id === params.id("from")) ?? locations[0];

  return (
    <>
      <PageHeader
        title="New transfer"
        description="Enter how many of each product you are moving."
        back={{ href: "/transfers", label: "Transfers" }}
      />
      {locations.length < 2 ? (
        <Panel>
          <EmptyState
            icon={MapPin}
            title="You need two locations"
            action={
              <Button asChild>
                <Link href="/locations">Go to locations</Link>
              </Button>
            }
          >
            Add another location first. Then you can move stock between them.
          </EmptyState>
        </Panel>
      ) : (
        <TransferForm locations={locations} fromId={from.id} stock={await listStockAtLocation(db, ctx, from.id)} />
      )}
    </>
  );
}
