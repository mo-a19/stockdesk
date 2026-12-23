import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  char,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

/* ------------------------------------------------------------------ */
/* Login (managed by Better Auth)                                      */
/* ------------------------------------------------------------------ */

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const accounts = pgTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("accounts_user_idx").on(t.userId)],
);

export const verifications = pgTable("verifications", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Login and sign-up attempts, counted in the database so it works across serverless instances. */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
});

/* ------------------------------------------------------------------ */
/* Workspaces and roles                                                */
/* ------------------------------------------------------------------ */

export const roleEnum = pgEnum("role", ["admin", "manager", "staff"]);

export const workspaces = pgTable("workspaces", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  currency: char("currency", { length: 3 }).notNull().default("USD"),
  /** Company details, printed on purchase orders. */
  email: text("email").notNull().default(""),
  phone: text("phone").notNull().default(""),
  address: text("address").notNull().default(""),
  taxNumber: text("tax_number").notNull().default(""),
  isDemo: boolean("is_demo").notNull().default(false),
  nextOrderNumber: bigint("next_order_number", { mode: "number" }).notNull().default(1001),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const members = pgTable(
  "members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: roleEnum("role").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    // One company per user.
    uniqueIndex("members_user_unique").on(t.userId),
    index("members_workspace_idx").on(t.workspaceId),
  ],
);

/**
 * Links to join a company. Only a hash of the link's secret is saved, so a
 * leaked database can't be used to join. A link works once.
 */
export const invites = pgTable(
  "invites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    role: roleEnum("role").notNull(),
    /** Who it is for, written by the admin. */
    label: text("label").notNull(),
    createdByName: text("created_by_name").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("invites_workspace_idx").on(t.workspaceId)],
);

export type Role = (typeof roleEnum.enumValues)[number];
export type Workspace = typeof workspaces.$inferSelect;


/* ------------------------------------------------------------------ */
/* Products, locations and stock                                       */
/*                                                                      */
/* Links between these tables always include workspace_id, so the       */
/* database itself refuses to connect records of two companies.         */
/* Money is a whole number of the smallest unit (cents), never a float. */
/* ------------------------------------------------------------------ */

const workspaceId = () =>
  uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" });
const money = (name: string) => bigint(name, { mode: "bigint" });
const lower = (column: AnyPgColumn) => sql`lower(${column})`;

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: workspaceId(),
    sku: text("sku").notNull(),
    name: text("name").notNull(),
    category: text("category").notNull().default(""),
    description: text("description").notNull().default(""),
    imageUrl: text("image_url"),
    /** Selling price. */
    priceMinor: money("price_minor").notNull(),
    /** What it usually costs. Used until the first stock arrives. */
    costMinor: money("cost_minor").notNull(),
    reorderLevel: integer("reorder_level").notNull().default(0),
    reorderQuantity: integer("reorder_quantity").notNull().default(0),
    /** Quantity in all locations together. */
    totalQuantity: integer("total_quantity").notNull().default(0),
    /** What that stock cost. Average cost = stock value / total quantity. */
    stockValueMinor: money("stock_value_minor").notNull().default(sql`0`),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("products_workspace_id_unique").on(t.workspaceId, t.id),
    uniqueIndex("products_sku_unique").on(t.workspaceId, lower(t.sku)),
    check("products_quantity_not_negative", sql`${t.totalQuantity} >= 0`),
    check("products_value_not_negative", sql`${t.stockValueMinor} >= 0`),
    check("products_no_value_without_stock", sql`${t.totalQuantity} > 0 or ${t.stockValueMinor} = 0`),
    check(
      "products_numbers_not_negative",
      sql`${t.priceMinor} >= 0 and ${t.costMinor} >= 0 and ${t.reorderLevel} >= 0 and ${t.reorderQuantity} >= 0`,
    ),
  ],
);

export const locations = pgTable(
  "locations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: workspaceId(),
    name: text("name").notNull(),
    address: text("address").notNull().default(""),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("locations_workspace_id_unique").on(t.workspaceId, t.id),
    uniqueIndex("locations_name_unique").on(t.workspaceId, lower(t.name)),
  ],
);

export const stockLevels = pgTable(
  "stock_levels",
  {
    workspaceId: workspaceId(),
    productId: uuid("product_id").notNull(),
    locationId: uuid("location_id").notNull(),
    quantity: integer("quantity").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.productId, t.locationId] }),
    foreignKey({
      name: "stock_levels_product_fk",
      columns: [t.workspaceId, t.productId],
      foreignColumns: [products.workspaceId, products.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "stock_levels_location_fk",
      columns: [t.workspaceId, t.locationId],
      foreignColumns: [locations.workspaceId, locations.id],
    }).onDelete("cascade"),
    index("stock_levels_location_idx").on(t.workspaceId, t.locationId),
    check("stock_levels_not_negative", sql`${t.quantity} >= 0`),
  ],
);

export const transfers = pgTable(
  "transfers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: workspaceId(),
    fromLocationId: uuid("from_location_id").notNull(),
    toLocationId: uuid("to_location_id").notNull(),
    note: text("note").notNull().default(""),
    userId: text("user_id").notNull(),
    userName: text("user_name").notNull(),
    /** Sent once per form, so a double click can't move the stock twice. */
    requestId: uuid("request_id").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("transfers_workspace_id_unique").on(t.workspaceId, t.id),
    unique("transfers_request_unique").on(t.workspaceId, t.requestId),
    foreignKey({
      name: "transfers_from_fk",
      columns: [t.workspaceId, t.fromLocationId],
      foreignColumns: [locations.workspaceId, locations.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "transfers_to_fk",
      columns: [t.workspaceId, t.toLocationId],
      foreignColumns: [locations.workspaceId, locations.id],
    }).onDelete("cascade"),
    index("transfers_created_idx").on(t.workspaceId, t.createdAt),
    check("transfers_different_locations", sql`${t.fromLocationId} <> ${t.toLocationId}`),
  ],
);

export const transferItems = pgTable(
  "transfer_items",
  {
    workspaceId: workspaceId(),
    transferId: uuid("transfer_id").notNull(),
    productId: uuid("product_id").notNull(),
    quantity: integer("quantity").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.transferId, t.productId] }),
    foreignKey({
      name: "transfer_items_transfer_fk",
      columns: [t.workspaceId, t.transferId],
      foreignColumns: [transfers.workspaceId, transfers.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "transfer_items_product_fk",
      columns: [t.workspaceId, t.productId],
      foreignColumns: [products.workspaceId, products.id],
    }).onDelete("cascade"),
    check("transfer_items_quantity_positive", sql`${t.quantity} > 0`),
  ],
);

export const movementTypeEnum = pgEnum("movement_type", [
  "in",
  "out",
  "count",
  "transfer_in",
  "transfer_out",
  "receipt",
]);

/** Stock history. Rows are only ever added: a database trigger blocks edits. */
export const stockMovements = pgTable(
  "stock_movements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Keeps the exact order of changes saved at the same moment. */
    sequence: bigint("sequence", { mode: "number" }).notNull().generatedAlwaysAsIdentity(),
    workspaceId: workspaceId(),
    productId: uuid("product_id").notNull(),
    locationId: uuid("location_id").notNull(),
    type: movementTypeEnum("type").notNull(),
    reason: text("reason").notNull(),
    note: text("note").notNull().default(""),
    /** The person's name is copied, so history stays readable if they leave. */
    userId: text("user_id").notNull(),
    userName: text("user_name").notNull(),
    quantityBefore: integer("quantity_before").notNull(),
    quantityChange: integer("quantity_change").notNull(),
    quantityAfter: integer("quantity_after").notNull(),
    /** How much the company's stock value changed. Zero for transfers. */
    valueChangeMinor: money("value_change_minor").notNull(),
    transferId: uuid("transfer_id"),
    receiptId: uuid("receipt_id"),
    requestId: uuid("request_id"),
    createdAt: createdAt(),
  },
  (t) => [
    unique("stock_movements_request_unique").on(t.workspaceId, t.requestId),
    foreignKey({
      name: "stock_movements_product_fk",
      columns: [t.workspaceId, t.productId],
      foreignColumns: [products.workspaceId, products.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "stock_movements_location_fk",
      columns: [t.workspaceId, t.locationId],
      foreignColumns: [locations.workspaceId, locations.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "stock_movements_transfer_fk",
      columns: [t.workspaceId, t.transferId],
      foreignColumns: [transfers.workspaceId, transfers.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "stock_movements_receipt_fk",
      columns: [t.workspaceId, t.receiptId],
      foreignColumns: [receipts.workspaceId, receipts.id],
    }).onDelete("cascade"),
    index("stock_movements_recent_idx").on(t.workspaceId, t.createdAt, t.sequence),
    index("stock_movements_product_idx").on(t.productId, t.createdAt),
    check("stock_movements_adds_up", sql`${t.quantityBefore} + ${t.quantityChange} = ${t.quantityAfter}`),
    check("stock_movements_not_negative", sql`${t.quantityBefore} >= 0 and ${t.quantityAfter} >= 0`),
  ],
);

/* ------------------------------------------------------------------ */
/* Suppliers and purchase orders                                       */
/* ------------------------------------------------------------------ */

export const suppliers = pgTable(
  "suppliers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: workspaceId(),
    name: text("name").notNull(),
    email: text("email").notNull().default(""),
    phone: text("phone").notNull().default(""),
    website: text("website"),
    address: text("address").notNull().default(""),
    /** Usual number of days between sending an order and receiving it. */
    leadTimeDays: integer("lead_time_days"),
    notes: text("notes").notNull().default(""),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("suppliers_workspace_id_unique").on(t.workspaceId, t.id),
    uniqueIndex("suppliers_name_unique").on(t.workspaceId, lower(t.name)),
    check("suppliers_lead_time_not_negative", sql`${t.leadTimeDays} >= 0`),
  ],
);

export const supplierContacts = pgTable(
  "supplier_contacts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: workspaceId(),
    supplierId: uuid("supplier_id").notNull(),
    name: text("name").notNull(),
    jobTitle: text("job_title").notNull().default(""),
    email: text("email").notNull().default(""),
    phone: text("phone").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      name: "supplier_contacts_supplier_fk",
      columns: [t.workspaceId, t.supplierId],
      foreignColumns: [suppliers.workspaceId, suppliers.id],
    }).onDelete("cascade"),
    index("supplier_contacts_supplier_idx").on(t.workspaceId, t.supplierId),
  ],
);

/** Which supplier sells which product, and at what price. */
export const supplierProducts = pgTable(
  "supplier_products",
  {
    workspaceId: workspaceId(),
    supplierId: uuid("supplier_id").notNull(),
    productId: uuid("product_id").notNull(),
    /** The supplier's own code for the product. */
    supplierSku: text("supplier_sku").notNull().default(""),
    costMinor: money("cost_minor").notNull(),
    /** The supplier to reorder from. At most one per product. */
    preferred: boolean("preferred").notNull().default(false),
  },
  (t) => [
    primaryKey({ columns: [t.supplierId, t.productId] }),
    foreignKey({
      name: "supplier_products_supplier_fk",
      columns: [t.workspaceId, t.supplierId],
      foreignColumns: [suppliers.workspaceId, suppliers.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "supplier_products_product_fk",
      columns: [t.workspaceId, t.productId],
      foreignColumns: [products.workspaceId, products.id],
    }).onDelete("cascade"),
    uniqueIndex("supplier_products_one_preferred").on(t.workspaceId, t.productId).where(sql`${t.preferred}`),
    check("supplier_products_cost_not_negative", sql`${t.costMinor} >= 0`),
  ],
);

export const orderStatusEnum = pgEnum("order_status", [
  "draft",
  "approved",
  "sent",
  "partly_received",
  "received",
  "cancelled",
]);

export const purchaseOrders = pgTable(
  "purchase_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: workspaceId(),
    /** Shown as PO-1001. Counts up inside each company. */
    number: bigint("number", { mode: "number" }).notNull(),
    supplierId: uuid("supplier_id").notNull(),
    /** Where the goods should be delivered. */
    locationId: uuid("location_id").notNull(),
    status: orderStatusEnum("status").notNull().default("draft"),
    expectedOn: date("expected_on", { mode: "string" }),
    /** Printed on the PDF. */
    notes: text("notes").notNull().default(""),
    /** Goes up with every change, so nobody approves or overwrites a version they haven't seen. */
    version: integer("version").notNull().default(1),
    /** Sent once per form, so a double click can't create two orders. */
    requestId: uuid("request_id").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("purchase_orders_workspace_id_unique").on(t.workspaceId, t.id),
    unique("purchase_orders_number_unique").on(t.workspaceId, t.number),
    unique("purchase_orders_request_unique").on(t.workspaceId, t.requestId),
    foreignKey({
      name: "purchase_orders_supplier_fk",
      columns: [t.workspaceId, t.supplierId],
      foreignColumns: [suppliers.workspaceId, suppliers.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "purchase_orders_location_fk",
      columns: [t.workspaceId, t.locationId],
      foreignColumns: [locations.workspaceId, locations.id],
    }).onDelete("cascade"),
    index("purchase_orders_supplier_idx").on(t.workspaceId, t.supplierId),
    index("purchase_orders_status_idx").on(t.workspaceId, t.status),
  ],
);

export const purchaseOrderItems = pgTable(
  "purchase_order_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: workspaceId(),
    orderId: uuid("order_id").notNull(),
    productId: uuid("product_id").notNull(),
    position: integer("position").notNull(),
    /** Copied from the product, so an old order keeps saying what was really ordered. */
    sku: text("sku").notNull(),
    name: text("name").notNull(),
    supplierSku: text("supplier_sku").notNull().default(""),
    quantity: integer("quantity").notNull(),
    receivedQuantity: integer("received_quantity").notNull().default(0),
    unitCostMinor: money("unit_cost_minor").notNull(),
  },
  (t) => [
    unique("purchase_order_items_workspace_id_unique").on(t.workspaceId, t.id),
    unique("purchase_order_items_product_unique").on(t.orderId, t.productId),
    foreignKey({
      name: "purchase_order_items_order_fk",
      columns: [t.workspaceId, t.orderId],
      foreignColumns: [purchaseOrders.workspaceId, purchaseOrders.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "purchase_order_items_product_fk",
      columns: [t.workspaceId, t.productId],
      foreignColumns: [products.workspaceId, products.id],
    }).onDelete("cascade"),
    index("purchase_order_items_product_idx").on(t.workspaceId, t.productId),
    check("purchase_order_items_quantity_positive", sql`${t.quantity} > 0`),
    check("purchase_order_items_cost_not_negative", sql`${t.unitCostMinor} >= 0`),
    check(
      "purchase_order_items_not_over_received",
      sql`${t.receivedQuantity} >= 0 and ${t.receivedQuantity} <= ${t.quantity}`,
    ),
  ],
);

/** Who did what to an order, and when. */
export const purchaseOrderEvents = pgTable(
  "purchase_order_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sequence: bigint("sequence", { mode: "number" }).notNull().generatedAlwaysAsIdentity(),
    workspaceId: workspaceId(),
    orderId: uuid("order_id").notNull(),
    action: text("action").notNull(),
    userId: text("user_id").notNull(),
    userName: text("user_name").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      name: "purchase_order_events_order_fk",
      columns: [t.workspaceId, t.orderId],
      foreignColumns: [purchaseOrders.workspaceId, purchaseOrders.id],
    }).onDelete("cascade"),
    index("purchase_order_events_order_idx").on(t.orderId, t.sequence),
  ],
);

/** One delivery of goods for an order. Never changed afterwards: a database trigger blocks edits. */
export const receipts = pgTable(
  "receipts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: workspaceId(),
    orderId: uuid("order_id").notNull(),
    locationId: uuid("location_id").notNull(),
    shippingMinor: money("shipping_minor").notNull(),
    dutyMinor: money("duty_minor").notNull(),
    note: text("note").notNull().default(""),
    userId: text("user_id").notNull(),
    userName: text("user_name").notNull(),
    /** Sent once per form, so the same delivery can't be added to stock twice. */
    requestId: uuid("request_id").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("receipts_workspace_id_unique").on(t.workspaceId, t.id),
    unique("receipts_request_unique").on(t.workspaceId, t.requestId),
    foreignKey({
      name: "receipts_order_fk",
      columns: [t.workspaceId, t.orderId],
      foreignColumns: [purchaseOrders.workspaceId, purchaseOrders.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "receipts_location_fk",
      columns: [t.workspaceId, t.locationId],
      foreignColumns: [locations.workspaceId, locations.id],
    }).onDelete("cascade"),
    index("receipts_order_idx").on(t.workspaceId, t.orderId),
    index("receipts_created_idx").on(t.workspaceId, t.createdAt),
    check("receipts_costs_not_negative", sql`${t.shippingMinor} >= 0 and ${t.dutyMinor} >= 0`),
  ],
);

export const receiptItems = pgTable(
  "receipt_items",
  {
    workspaceId: workspaceId(),
    receiptId: uuid("receipt_id").notNull(),
    orderItemId: uuid("order_item_id").notNull(),
    productId: uuid("product_id").notNull(),
    quantity: integer("quantity").notNull(),
    /** Quantity times the cost on the order. */
    goodsMinor: money("goods_minor").notNull(),
    /** This item's share of the shipping and duty. The shares add up exactly to the receipt. */
    shippingMinor: money("shipping_minor").notNull(),
    dutyMinor: money("duty_minor").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.receiptId, t.orderItemId] }),
    foreignKey({
      name: "receipt_items_receipt_fk",
      columns: [t.workspaceId, t.receiptId],
      foreignColumns: [receipts.workspaceId, receipts.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "receipt_items_order_item_fk",
      columns: [t.workspaceId, t.orderItemId],
      foreignColumns: [purchaseOrderItems.workspaceId, purchaseOrderItems.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "receipt_items_product_fk",
      columns: [t.workspaceId, t.productId],
      foreignColumns: [products.workspaceId, products.id],
    }).onDelete("cascade"),
    check("receipt_items_quantity_positive", sql`${t.quantity} > 0`),
    check(
      "receipt_items_costs_not_negative",
      sql`${t.goodsMinor} >= 0 and ${t.shippingMinor} >= 0 and ${t.dutyMinor} >= 0`,
    ),
  ],
);

export type Supplier = typeof suppliers.$inferSelect;
export type SupplierContact = typeof supplierContacts.$inferSelect;
export type OrderStatus = (typeof orderStatusEnum.enumValues)[number];
export type Product = typeof products.$inferSelect;
export type Location = typeof locations.$inferSelect;
export type MovementType = (typeof movementTypeEnum.enumValues)[number];
