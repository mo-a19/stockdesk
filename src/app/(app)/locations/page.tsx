import { ArrowLeftRight, MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { LocationDialog } from "@/components/app/location-dialog";
import { PageHeader } from "@/components/app/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { can } from "@/lib/permissions";
import { formatQuantity } from "@/lib/stock";
import { listLocations } from "@/server/services/locations";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Locations" };

export default async function LocationsPage() {
  const { ctx } = await requireSession();
  const locations = await listLocations(await getDb(), ctx);
  const most = Math.max(1, ...locations.map((location) => location.units));

  return (
    <>
      <PageHeader
        title="Locations"
        description="The places where you keep stock."
        actions={
          <>
            {can(ctx.role, "stock.transfer") && (
              <Button asChild variant="outline">
                <Link href="/transfers/new">
                  <ArrowLeftRight aria-hidden="true" /> Transfer stock
                </Link>
              </Button>
            )}
            {can(ctx.role, "locations.manage") && <LocationDialog />}
          </>
        }
      />
      <ul className="divide-y overflow-hidden rounded-xl border bg-card">
        {locations.map((location) => (
          <li key={location.id}>
            <Link
              href={`/locations/${location.id}`}
              className="grid gap-x-6 gap-y-3 px-4 py-4 hover:bg-muted/50 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center sm:px-5"
            >
              <div className="flex min-w-0 gap-3">
                <MapPin className="mt-0.5 size-5 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    {location.name}
                    {location.archivedAt && <Badge variant="secondary">Archived</Badge>}
                  </p>
                  <p className="text-muted-foreground">{location.address || "No address"}</p>
                </div>
              </div>
              <div>
                <p className="mb-2 flex justify-between gap-3 text-sm">
                  <span>
                    <strong className="text-base">{formatQuantity(location.units)}</strong> units
                  </span>
                  <span className="self-end text-muted-foreground">
                    {formatQuantity(location.productCount)} {location.productCount === 1 ? "product" : "products"}
                  </span>
                </p>
                <div aria-hidden="true" className="h-2 rounded-[2px] bg-muted-foreground/20">
                  <div className="h-full rounded-[2px] bg-primary" style={{ width: `${(location.units / most) * 100}%` }} />
                </div>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
