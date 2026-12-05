CREATE TABLE "link_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"account" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"linked_address" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "link_requests_user" ON "link_requests" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "deposits_user" ON "deposits" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "linked_wallets_address" ON "linked_wallets" USING btree ("address");--> statement-breakpoint
CREATE INDEX "linked_wallets_user" ON "linked_wallets" USING btree ("user_id");