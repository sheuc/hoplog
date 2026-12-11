-- Hand-written: Drizzle can't express exclusion constraints.
-- Ranges are half-open [valid_from, valid_to); a null bound is unbounded.
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
-- A ground can't have two official names at the same time. Aliases can overlap.
ALTER TABLE "ground_names" ADD CONSTRAINT "ground_names_no_overlap"
  EXCLUDE USING gist ("ground_id" WITH =, daterange("valid_from", "valid_to", '[)') WITH &&)
  WHERE (NOT "is_alias");
--> statement-breakpoint
-- A team can't have two home grounds at once. Clubs sharing a ground are fine.
ALTER TABLE "team_home_grounds" ADD CONSTRAINT "team_home_grounds_no_overlap"
  EXCLUDE USING gist ("team_id" WITH =, daterange("valid_from", "valid_to", '[)') WITH &&);
