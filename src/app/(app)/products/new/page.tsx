import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page";
import { ProductForm } from "@/components/app/product-form";
import { getDb } from "@/db";
import { listCategories } from "@/server/services/products";
import { requirePageAccess } from "@/server/session";

export const metadata: Metadata = { title: "Add product" };

export default async function NewProductPage() {
  const { ctx, workspace } = await requirePageAccess("products.manage");
  const categories = await listCategories(await getDb(), ctx);
  return (
    <>
      <PageHeader
        title="Add product"
        description="Save the product first. Then you can add stock to it."
        back={{ href: "/products", label: "Products" }}
      />
      <ProductForm currency={workspace.currency} categories={categories} />
    </>
  );
}
