CREATE TABLE "deposits" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"tx_sig" text NOT NULL,
	"mint" text NOT NULL,
	"amount_base" bigint NOT NULL,
	"source_address" text,
	"source_kind" text,
	"screening_status" text DEFAULT 'checking' NOT NULL,
	"screened_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "exchange_accts" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"exchange" text NOT NULL,
	"address" text NOT NULL,
	"memo" text,
	"accepted_mints" text[] DEFAULT '{}'::text[] NOT NULL,
	"first_send_done" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "linked_wallets" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"address" text NOT NULL,
	"kind" text NOT NULL,
	"proof_sig" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "menu_items" (
	"id" text PRIMARY KEY NOT NULL,
	"shop_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"price_myr_sen" integer NOT NULL,
	"icon" text DEFAULT 'coffee' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" text PRIMARY KEY NOT NULL,
	"shop_id" text NOT NULL,
	"table_no" text NOT NULL,
	"items_json" jsonb NOT NULL,
	"total_myr_sen" integer NOT NULL,
	"order_seq" integer NOT NULL,
	"pay_mint" text,
	"pay_amount_base" bigint,
	"settle_mint" text NOT NULL,
	"settle_amount_base" bigint NOT NULL,
	"payer" text,
	"reference_pubkey" text NOT NULL,
	"memo" text NOT NULL,
	"status" text DEFAULT 'created' NOT NULL,
	"intent_expires_at" timestamp with time zone,
	"tx_sig" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"paid_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "shops" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"category" text DEFAULT 'cafe' NOT NULL,
	"owner_user_id" text,
	"wallet_address" text NOT NULL,
	"accepted_mints" text[] DEFAULT '{}'::text[] NOT NULL,
	"city" text,
	"ssm_no" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"approved_by" text,
	"is_demo" boolean DEFAULT false NOT NULL,
	"onchain_shop" text,
	"next_order_seq" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transfers" (
	"id" text PRIMARY KEY NOT NULL,
	"from_user" text NOT NULL,
	"to_user" text NOT NULL,
	"mint" text NOT NULL,
	"amount_base" bigint NOT NULL,
	"tx_sig" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"privy_id" text NOT NULL,
	"handle" text,
	"wallet_address" text,
	"display_mode" text DEFAULT 'simple' NOT NULL,
	"kyc_level" text DEFAULT 'none' NOT NULL,
	"partner_customer_ref" text,
	"signin_methods_count" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "zeke_drafts" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"intent_json" jsonb NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "deposits_tx_sig" ON "deposits" USING btree ("tx_sig","mint");--> statement-breakpoint
CREATE UNIQUE INDEX "orders_reference" ON "orders" USING btree ("reference_pubkey");--> statement-breakpoint
CREATE UNIQUE INDEX "orders_shop_seq" ON "orders" USING btree ("shop_id","order_seq");--> statement-breakpoint
CREATE UNIQUE INDEX "orders_tx_sig" ON "orders" USING btree ("tx_sig");--> statement-breakpoint
CREATE INDEX "orders_shop_created" ON "orders" USING btree ("shop_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "shops_slug" ON "shops" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "users_privy_id" ON "users" USING btree ("privy_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_handle" ON "users" USING btree ("handle");--> statement-breakpoint
CREATE INDEX "users_wallet" ON "users" USING btree ("wallet_address");