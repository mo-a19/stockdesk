import { Archive, ArchiveRestore, ArrowLeftRight, PackageOpen } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmButton } from "@/components/app/confirm-button";
import { LocationDialog } from "@/components/app/location-dialog";
import { EmptyState, PageHeader, Panel } from "@/components/app/page";
import { ProductThumb } from "@/components/app/product-thumb";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { can } from "@/lib/permissions";
import { formatQuantity } from "@/lib/stock";
import { archiveLocation } from "@/server/actions/products";
import { orNotFound } from "@/server/page";
import { getLocation, listStockAtLocation } from "@/server/services/locations";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Location" };

export default async function LocationPage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx } = await requireSession();
  const { id } = await params;
  const db = await getDb();
  const location = await orNotFound(id, () => getLocation(db, ctx, id));
  const stock = await listStockAtLocation(db, ctx, id);
  const units = stock.reduce((sum, item) => sum + item.quantity, 0);
  const archived = location.archivedAt !== null;

  return (
    <>
      <PageHeader
        title={location.name}
        description={location.address || undefined}
        back={{ href: "/locations", label: "Locations" }}
        actions={
          <>
            {can(ctx.role, "locations.manage") && (
              <>
                <ConfirmButton
                  action={archiveLocation.bind(null, id, !archived)}
                  title={archived ? "Restore this location?" : "Archive this location?"}
                  description={
                    archived
                      ? "You will be able to keep stock here again."
                      : "You won't be able to keep stock here. Its history is kept, and you can restore it later."
                  }
                  confirmLabel={archived ? "Restore location" : "Archive location"}
                  success={archived ? "Location restored" : "Location archived"}
                >
                  {archived ? <ArchiveRestore aria-hidden="true" /> : <Archive aria-hidden="true" />}
                  {archived ? "Restore" : "Archive"}
                </ConfirmButton>
                <LocationDialog location={{ id, name: location.name, address: location.address }} />
              </>
            )}
            {!archived && stock.length > 0 && can(ctx.role, "stock.transfer") && (
              <Button asChild>
                <Link href={`/transfers/new?from=${id}`}>
                  <ArrowLeftRight aria-hidden="true" /> Transfer from here
                </Link>
              </Button>
            )}
          </>
        }
      />
      {archived && (
        <p className="mb-4 rounded-lg bg-muted px-4 py-2.5">This location is archived and can&apos;t hold stock.</p>
      )}
      <Panel title={`${formatQuantity(units)} units in stock`} className="overflow-hidden">
        {stock.length === 0 ? (
          <EmptyState icon={PackageOpen} title="Nothing here yet">
            Transfer stock here, or open a product and use Adjust stock.
          </EmptyState>
        ) : (
          <ul className="divide-y">
            {stock.map((item) => (
              <li key={item.id}>
                <Link href={`/products/${item.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/50 sm:px-5">
                  <ProductThumb name={item.name} src={item.imageUrl} />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{item.name}</p>
                    <p className="font-mono text-xs text-muted-foreground">{item.sku}</p>
                  </div>
                  <span className="font-semibold tabular-nums">{formatQuantity(item.quantity)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
