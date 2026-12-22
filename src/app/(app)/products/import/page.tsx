import { Download } from "lucide-react";
import type { Metadata } from "next";
import { ImportForm } from "@/components/app/import-form";
import { PageHeader } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { requirePageAccess } from "@/server/session";

export const metadata: Metadata = { title: "Import products" };

export default async function ImportPage() {
  await requirePageAccess("products.manage");
  return (
    <>
      <PageHeader
        title="Import products"
        description="Add many products at once, or update the ones you have. Products are matched by SKU."
        back={{ href: "/products", label: "Products" }}
        actions={
          <Button asChild variant="outline">
            <a href="/products/template" download>
              <Download aria-hidden="true" /> Example file
            </a>
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <ImportForm />
        <aside className="text-sm text-muted-foreground">
          <h2 className="text-base font-semibold text-foreground">How it works</h2>
          <ul className="mt-2 flex list-disc flex-col gap-2 pl-4">
            <li>The first row must have column names. Only sku and name are needed for new products.</li>
            <li>If a SKU already exists, that product is updated. Empty cells keep their current value.</li>
            <li>Rows with errors are skipped, and we tell you why.</li>
            <li>Importing never changes stock quantities. Use Adjust stock for that.</li>
          </ul>
        </aside>
      </div>
    </>
  );
}
