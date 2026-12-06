-- Before the unique index: if a user ever saved two addresses for one exchange, keep the newest and make its next cash-out small again.
UPDATE "exchange_accts" a SET "first_send_done" = false WHERE EXISTS (SELECT 1 FROM "exchange_accts" b WHERE b."user_id" = a."user_id" AND b."exchange" = a."exchange" AND b."id" <> a."id");--> statement-breakpoint
DELETE FROM "exchange_accts" a USING "exchange_accts" b WHERE a."user_id" = b."user_id" AND a."exchange" = b."exchange" AND (a."created_at" < b."created_at" OR (a."created_at" = b."created_at" AND a."id" < b."id"));--> statement-breakpoint
CREATE UNIQUE INDEX "exchange_accts_user_exchange" ON "exchange_accts" USING btree ("user_id","exchange");
