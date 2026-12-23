import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page";
import { SupplierForm } from "@/components/app/supplier-form";
import { requirePageAccess } from "@/server/session";

export const metadata: Metadata = { title: "Add supplier" };

export default async function NewSupplierPage() {
  await requirePageAccess("suppliers.manage");
  return (
    <>
      <PageHeader
        title="Add supplier"
        description="You can add contacts and products after saving."
        back={{ href: "/suppliers", label: "Suppliers" }}
      />
      <SupplierForm />
    </>
  );
}
