ALTER TABLE "user" ADD COLUMN "home_team_id" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "home_city" text;--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_home_team_id_teams_id_fk" FOREIGN KEY ("home_team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_home_city" CHECK ("user"."home_city" IS NULL OR char_length("user"."home_city") BETWEEN 1 AND 60);