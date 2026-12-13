-- Savings goals: a name and a target laid over the Earn position the user
-- already has. No balance is stored here and no money moves -- the funds stay
-- in Jupiter Lend in the user's own wallet. Targets are sen, as integers.
CREATE TABLE IF NOT EXISTS "savings_goals" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id"),
  "name" text NOT NULL,
  "target_sen" bigint NOT NULL,
  "reached_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "savings_goals_user" ON "savings_goals" ("user_id");
