CREATE TABLE "spend_holds" (
	"id" text PRIMARY KEY NOT NULL,
	"wallet" text NOT NULL,
	"kind" text NOT NULL,
	"amount_sen" bigint NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"tx_sig" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX "deposits_tx_sig";--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "pending_sig" text;--> statement-breakpoint
CREATE INDEX "spend_holds_wallet" ON "spend_holds" USING btree ("wallet","expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "spend_holds_tx_sig" ON "spend_holds" USING btree ("tx_sig");--> statement-breakpoint
CREATE UNIQUE INDEX "deposits_user_tx_sig" ON "deposits" USING btree ("user_id","tx_sig","mint");