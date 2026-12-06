CREATE TABLE "zeke_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"role" text NOT NULL,
	"kind" text DEFAULT 'text' NOT NULL,
	"text" text DEFAULT '' NOT NULL,
	"draft_id" text,
	"lang" text DEFAULT 'en' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "menu_items" ADD COLUMN "category" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "pay_rate_micro" bigint;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "served_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "saved_contacts" ADD COLUMN "nickname" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "reject_reason" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "rejected_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "transfers" ADD COLUMN "via" text DEFAULT 'send' NOT NULL;--> statement-breakpoint
ALTER TABLE "transfers" ADD COLUMN "myr_sen" integer;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "display_name" text;--> statement-breakpoint
ALTER TABLE "zeke_drafts" ADD COLUMN "tx_sig" text;--> statement-breakpoint
CREATE INDEX "zeke_messages_user" ON "zeke_messages" USING btree ("user_id","created_at");