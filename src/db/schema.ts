import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  char,
  check,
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
    index("stock_movements_recent_idx").on(t.workspaceId, t.createdAt, t.sequence),
    index("stock_movements_product_idx").on(t.productId, t.createdAt),
    check("stock_movements_adds_up", sql`${t.quantityBefore} + ${t.quantityChange} = ${t.quantityAfter}`),
    check("stock_movements_not_negative", sql`${t.quantityBefore} >= 0 and ${t.quantityAfter} >= 0`),
  ],
);

export type Product = typeof products.$inferSelect;
export type Location = typeof locations.$inferSelect;
export type MovementType = (typeof movementTypeEnum.enumValues)[number];
