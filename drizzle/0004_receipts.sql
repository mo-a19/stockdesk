CREATE TABLE "receipt_items" (
	"workspace_id" uuid NOT NULL,
	"receipt_id" uuid NOT NULL,
	"order_item_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"goods_minor" bigint NOT NULL,
	"shipping_minor" bigint NOT NULL,
	"duty_minor" bigint NOT NULL,
	CONSTRAINT "receipt_items_receipt_id_order_item_id_pk" PRIMARY KEY("receipt_id","order_item_id"),
	CONSTRAINT "receipt_items_quantity_positive" CHECK ("receipt_items"."quantity" > 0),
	CONSTRAINT "receipt_items_costs_not_negative" CHECK ("receipt_items"."goods_minor" >= 0 and "receipt_items"."shipping_minor" >= 0 and "receipt_items"."duty_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"shipping_minor" bigint NOT NULL,
	"duty_minor" bigint NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"user_id" text NOT NULL,
	"user_name" text NOT NULL,
	"request_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "receipts_workspace_id_unique" UNIQUE("workspace_id","id"),
	CONSTRAINT "receipts_request_unique" UNIQUE("workspace_id","request_id"),
	CONSTRAINT "receipts_costs_not_negative" CHECK ("receipts"."shipping_minor" >= 0 and "receipts"."duty_minor" >= 0)
);
--> statement-breakpoint
ALTER TABLE "stock_movements" ADD COLUMN "receipt_id" uuid;--> statement-breakpoint
ALTER TABLE "receipt_items" ADD CONSTRAINT "receipt_items_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipt_items" ADD CONSTRAINT "receipt_items_receipt_fk" FOREIGN KEY ("workspace_id","receipt_id") REFERENCES "public"."receipts"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipt_items" ADD CONSTRAINT "receipt_items_order_item_fk" FOREIGN KEY ("workspace_id","order_item_id") REFERENCES "public"."purchase_order_items"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipt_items" ADD CONSTRAINT "receipt_items_product_fk" FOREIGN KEY ("workspace_id","product_id") REFERENCES "public"."products"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_order_fk" FOREIGN KEY ("workspace_id","order_id") REFERENCES "public"."purchase_orders"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_location_fk" FOREIGN KEY ("workspace_id","location_id") REFERENCES "public"."locations"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "receipts_order_idx" ON "receipts" USING btree ("workspace_id","order_id");--> statement-breakpoint
CREATE INDEX "receipts_created_idx" ON "receipts" USING btree ("workspace_id","created_at");--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_receipt_fk" FOREIGN KEY ("workspace_id","receipt_id") REFERENCES "public"."receipts"("workspace_id","id") ON DELETE cascade ON UPDATE no action;