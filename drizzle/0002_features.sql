CREATE TABLE "competition_teams" (
	"competition_id" text NOT NULL,
	"team_id" text NOT NULL,
	"season" text NOT NULL,
	CONSTRAINT "competition_teams_competition_id_team_id_pk" PRIMARY KEY("competition_id","team_id")
);
--> statement-breakpoint
CREATE TABLE "wishlist_grounds" (
	"user_id" text NOT NULL,
	"ground_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wishlist_grounds_user_id_ground_id_pk" PRIMARY KEY("user_id","ground_id")
);
--> statement-breakpoint
ALTER TABLE "attendances" ADD COLUMN "rating" smallint;--> statement-breakpoint
ALTER TABLE "attendances" ADD COLUMN "checked_in" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "home_latitude" double precision;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "home_longitude" double precision;--> statement-breakpoint
ALTER TABLE "competition_teams" ADD CONSTRAINT "competition_teams_competition_id_competitions_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competitions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_teams" ADD CONSTRAINT "competition_teams_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wishlist_grounds" ADD CONSTRAINT "wishlist_grounds_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wishlist_grounds" ADD CONSTRAINT "wishlist_grounds_ground_id_grounds_id_fk" FOREIGN KEY ("ground_id") REFERENCES "public"."grounds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_rating" CHECK ("attendances"."rating" IS NULL OR "attendances"."rating" BETWEEN 1 AND 5);--> statement-breakpoint
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_check_in_needs_day" CHECK (NOT "attendances"."checked_in" OR "attendances"."date_precision" = 'day');--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_home_location" CHECK (("user"."home_latitude" IS NULL) = ("user"."home_longitude" IS NULL)
        AND coalesce("user"."home_latitude" BETWEEN -90 AND 90, true)
        AND coalesce("user"."home_longitude" BETWEEN -180 AND 180, true));