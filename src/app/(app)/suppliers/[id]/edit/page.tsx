import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page";
import { SupplierForm } from "@/components/app/supplier-form";
import { getDb } from "@/db";
import { orNotFound } from "@/server/page";
import { getSupplier } from "@/server/services/suppliers";
import { requirePageAccess } from "@/server/session";

export const metadata: Metadata = { title: "Edit supplier" };

export default async function EditSupplierPage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx } = await requirePageAccess("suppliers.manage");
  const { id } = await params;
  const db = await getDb();
  const supplier = await orNotFound(id, () => getSupplier(db, ctx, id));
  return (
    <>
      <PageHeader title="Edit supplier" back={{ href: `/suppliers/${id}`, label: supplier.name }} />
      <SupplierForm supplier={supplier} />
    </>
  );
}
