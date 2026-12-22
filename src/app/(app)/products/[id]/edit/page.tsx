import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page";
import { ProductForm } from "@/components/app/product-form";
import { getDb } from "@/db";
import { orNotFound } from "@/server/page";
import { getProduct, listCategories } from "@/server/services/products";
import { requirePageAccess } from "@/server/session";

export const metadata: Metadata = { title: "Edit product" };

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx, workspace } = await requirePageAccess("products.manage");
  const { id } = await params;
  const db = await getDb();
  const product = await orNotFound(id, () => getProduct(db, ctx, id));
  const categories = await listCategories(db, ctx);
  return (
    <>
      <PageHeader title="Edit product" back={{ href: `/products/${id}`, label: product.name }} />
      <ProductForm product={product} currency={workspace.currency} categories={categories} />
    </>
  );
}
