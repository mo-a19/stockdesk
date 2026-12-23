import { Archive, ArchiveRestore, ClipboardList, Package, Pencil, Trash2, User } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmButton } from "@/components/app/confirm-button";
import { OrderList } from "@/components/app/orders";
import { EmptyState, PageHeader, Panel } from "@/components/app/page";
import { ProductThumb } from "@/components/app/product-thumb";
import { StockBadge } from "@/components/app/stock";
import { ContactDialog, SupplierProductDialog } from "@/components/app/supplier-dialogs";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { formatMoney } from "@/lib/money";
import { archiveSupplier, removeContact, removeSupplierProduct } from "@/server/actions/orders";
import { orNotFound } from "@/server/page";
import { listOrders } from "@/server/services/orders";
import { getSupplier, listContacts, listProductChoices, listSupplierProducts } from "@/server/services/suppliers";
import { requirePageAccess } from "@/server/session";

export const metadata: Metadata = { title: "Supplier" };

const link = "inline-block py-0.5 break-words text-primary hover:underline";

export default async function SupplierPage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx, workspace } = await requirePageAccess("suppliers.manage");
  const { id } = await params;
  const db = await getDb();
  const supplier = await orNotFound(id, () => getSupplier(db, ctx, id));
  const contacts = await listContacts(db, ctx, id);
  const supplied = await listSupplierProducts(db, ctx, id);
  const choices = await listProductChoices(db, ctx);
  const orders = await listOrders(db, ctx, { supplierId: id, pageSize: 10 });
  const known = new Set(supplied.map((product) => product.productId));
  const archived = supplier.archivedAt !== null;

  return (
    <>
      <PageHeader
        title={supplier.name}
        back={{ href: "/suppliers", label: "Suppliers" }}
        actions={
          <>
            {archived ? (
              <ConfirmButton
                action={archiveSupplier.bind(null, id, false)}
                title="Restore this supplier?"
                description="You can order from them again."
                confirmLabel="Restore supplier"
                success="Supplier restored"
              >
                <ArchiveRestore aria-hidden="true" /> Restore
              </ConfirmButton>
            ) : (
              <ConfirmButton
                action={archiveSupplier.bind(null, id, true)}
                title="Archive this supplier?"
                description="They will be hidden from your supplier list. Old orders are kept, and you can restore them later."
                confirmLabel="Archive supplier"
                success="Supplier archived"
              >
                <Archive aria-hidden="true" /> Archive
              </ConfirmButton>
            )}
            <Button asChild variant="outline">
              <Link href={`/suppliers/${id}/edit`}>
                <Pencil aria-hidden="true" /> Edit
              </Link>
            </Button>
            {!archived && (
              <Button asChild>
                <Link href={`/orders/new?supplier=${id}`}>New order</Link>
              </Button>
            )}
          </>
        }
      />
      {archived && <p className="mb-4 rounded-lg bg-muted px-4 py-2.5">This supplier is archived.</p>}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title="Details">
          <dl className="grid gap-x-4 gap-y-5 p-4 sm:grid-cols-2 sm:p-5">
            <Fact label="Lead time">
              {supplier.leadTimeDays === null
                ? "Not set"
                : `${supplier.leadTimeDays} ${supplier.leadTimeDays === 1 ? "day" : "days"}`}
            </Fact>
            <Fact label="Phone">
              {supplier.phone ? (
                <a href={`tel:${supplier.phone.replace(/[^\d+]/g, "")}`} className={link}>
                  {supplier.phone}
                </a>
              ) : (
                "Not set"
              )}
            </Fact>
            <Fact label="Email" wide>
              {supplier.email ? (
                <a href={`mailto:${supplier.email}`} className={link}>
                  {supplier.email}
                </a>
              ) : (
                "Not set"
              )}
            </Fact>
            <Fact label="Website" wide>
              {supplier.website ? (
                <a href={supplier.website} target="_blank" rel="noreferrer" className={link}>
                  {new URL(supplier.website).hostname}
                </a>
              ) : (
                "Not set"
              )}
            </Fact>
            <Fact label="Address" wide>
              <span className="whitespace-pre-line">{supplier.address || "Not set"}</span>
            </Fact>
            {supplier.notes && (
              <Fact label="Notes" wide>
                <span className="whitespace-pre-line">{supplier.notes}</span>
              </Fact>
            )}
          </dl>
        </Panel>

        <Panel title="Contacts" action={<ContactDialog supplierId={id} />}>
          {contacts.length === 0 ? (
            <EmptyState icon={User} title="No contacts yet">
              Add the people you talk to at this supplier.
            </EmptyState>
          ) : (
            <ul className="divide-y">
              {contacts.map((contact) => (
                <li key={contact.id} className="flex items-start gap-2 py-3 pr-2 pl-4 sm:pl-5">
                  <div className="min-w-0 flex-1">
                    <p>
                      <span className="font-medium">{contact.name}</span>
                      {contact.jobTitle && <span className="text-muted-foreground">, {contact.jobTitle}</span>}
                    </p>
                    <p className="flex flex-wrap gap-x-4 text-sm">
                      {contact.email && (
                        <a href={`mailto:${contact.email}`} className={link}>
                          {contact.email}
                        </a>
                      )}
                      {contact.phone && (
                        <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`} className={link}>
                          {contact.phone}
                        </a>
                      )}
                    </p>
                  </div>
                  <ContactDialog supplierId={id} contact={contact} />
                  <ConfirmButton
                    icon
                    action={removeContact.bind(null, id, contact.id)}
                    title={`Delete ${contact.name}?`}
                    description="This contact is removed for good."
                    confirmLabel="Delete contact"
                    success="Contact deleted"
                  >
                    <Trash2 aria-hidden="true" />
                    <span className="sr-only">Delete {contact.name}</span>
                  </ConfirmButton>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel
        className="mt-4 overflow-hidden"
        title="Products supplied"
        action={
          <SupplierProductDialog
            supplierId={id}
            currency={workspace.currency}
            choices={choices.filter((product) => !known.has(product.id))}
          />
        }
      >
        {supplied.length === 0 ? (
          <EmptyState icon={Package} title="No products yet">
            Add what you buy here, so new orders start with the right prices.
          </EmptyState>
        ) : (
          <ul className="divide-y">
            {supplied.map((product) => (
              <li key={product.productId} className="flex items-center gap-3 py-2.5 pr-2 pl-4 sm:pl-5">
                <ProductThumb name={product.name} src={product.imageUrl} className="max-sm:hidden" />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Link href={`/products/${product.productId}`} className="font-medium hover:underline">
                      {product.name}
                    </Link>
                    {product.archivedAt ? (
                      <span className="text-sm text-muted-foreground">Archived</span>
                    ) : (
                      <StockBadge quantity={product.totalQuantity} reorderLevel={product.reorderLevel} />
                    )}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {product.supplierSku && <span className="font-mono text-xs">{product.supplierSku}</span>}
                    {product.supplierSku && product.preferred && ", "}
                    {product.preferred && "reordered here"}
                  </p>
                </div>
                <p className="font-medium tabular-nums">{formatMoney(product.costMinor, workspace.currency)}</p>
                <div className="flex">
                  <SupplierProductDialog
                    supplierId={id}
                    currency={workspace.currency}
                    link={product}
                  />
                  <ConfirmButton
                    icon
                    action={removeSupplierProduct.bind(null, id, product.productId)}
                    title={`Remove ${product.name}?`}
                    description="The product stays in your product list. Only the link to this supplier is removed."
                    confirmLabel="Remove product"
                    success="Product removed"
                  >
                    <Trash2 aria-hidden="true" />
                    <span className="sr-only">Remove {product.name}</span>
                  </ConfirmButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        className="mt-4 overflow-hidden"
        title="Order history"
        action={
          orders.total > orders.rows.length && (
            <Button asChild variant="ghost" size="sm">
              <Link href={`/orders?supplier=${id}`}>See all {orders.total}</Link>
            </Button>
          )
        }
      >
        {orders.rows.length === 0 ? (
          <EmptyState icon={ClipboardList} title="No orders yet">
            Orders to this supplier will show up here.
          </EmptyState>
        ) : (
          <OrderList rows={orders.rows} currency={workspace.currency} hideSupplier />
        )}
      </Panel>
    </>
  );
}

function Fact({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={wide ? "min-w-0 sm:col-span-2" : "min-w-0"}>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}
