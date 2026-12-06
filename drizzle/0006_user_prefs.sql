CREATE TABLE "user_prefs" (
	"user_id" text PRIMARY KEY NOT NULL,
	"theme" text DEFAULT 'clean' NOT NULL,
	"appearance" text DEFAULT 'system' NOT NULL,
	"floating_zeke" boolean DEFAULT false NOT NULL,
	"card_color" text,
	"card_nft_asset_id" text,
	"card_nft_image_url" text,
	"card_nft_checked_at" timestamp with time zone,
	"card_waitlist_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_prefs" ADD CONSTRAINT "user_prefs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;