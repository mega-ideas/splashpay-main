ALTER TABLE "orders" ADD COLUMN "split_group_id" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "split_index" integer;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "split_ways" integer;--> statement-breakpoint
CREATE INDEX "orders_split_group" ON "orders" USING btree ("split_group_id");--> statement-breakpoint
CREATE UNIQUE INDEX "orders_split_seat" ON "orders" USING btree ("split_group_id","split_index");
