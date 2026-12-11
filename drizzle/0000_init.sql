CREATE TYPE "public"."attendance_source" AS ENUM('lookup', 'manual');--> statement-breakpoint
CREATE TYPE "public"."attendance_status" AS ENUM('pending', 'played', 'abandoned', 'postponed', 'cancelled', 'awarded');--> statement-breakpoint
CREATE TYPE "public"."competition_type" AS ENUM('league', 'cup', 'continental', 'international', 'friendly');--> statement-breakpoint
CREATE TYPE "public"."date_precision" AS ENUM('day', 'month', 'year');--> statement-breakpoint
CREATE TYPE "public"."ground_source" AS ENUM('home_ground_history', 'user');--> statement-breakpoint
CREATE TYPE "public"."team_kind" AS ENUM('club', 'national');--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "attendances" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"home_team_id" text NOT NULL,
	"away_team_id" text NOT NULL,
	"ground_id" text NOT NULL,
	"home_team_name" text NOT NULL,
	"away_team_name" text NOT NULL,
	"ground_name" text NOT NULL,
	"competition_id" text,
	"stage_label" text,
	"local_date" date NOT NULL,
	"date_precision" date_precision DEFAULT 'day' NOT NULL,
	"kickoff_utc" timestamp with time zone,
	"status" "attendance_status" NOT NULL,
	"home_rt" smallint,
	"away_rt" smallint,
	"home_et" smallint,
	"away_et" smallint,
	"home_pen" smallint,
	"away_pen" smallint,
	"source" "attendance_source" NOT NULL,
	"source_match_id" integer,
	"ground_source" "ground_source" NOT NULL,
	"hidden" boolean DEFAULT false NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attendances_distinct_teams" CHECK ("attendances"."home_team_id" <> "attendances"."away_team_id"),
	CONSTRAINT "attendances_scores_non_negative" CHECK (coalesce("attendances"."home_rt", 0) >= 0 AND coalesce("attendances"."away_rt", 0) >= 0
        AND coalesce("attendances"."home_et", 0) >= 0 AND coalesce("attendances"."away_et", 0) >= 0
        AND coalesce("attendances"."home_pen", 0) >= 0 AND coalesce("attendances"."away_pen", 0) >= 0),
	CONSTRAINT "attendances_score_pairs" CHECK (("attendances"."home_rt" IS NULL) = ("attendances"."away_rt" IS NULL)
        AND ("attendances"."home_et" IS NULL) = ("attendances"."away_et" IS NULL)
        AND ("attendances"."home_pen" IS NULL) = ("attendances"."away_pen" IS NULL)),
	CONSTRAINT "attendances_scores_need_play" CHECK ("attendances"."status" IN ('played', 'abandoned')
        OR ("attendances"."home_rt" IS NULL AND "attendances"."home_et" IS NULL AND "attendances"."home_pen" IS NULL)),
	CONSTRAINT "attendances_extra_scores_need_regular" CHECK ("attendances"."home_rt" IS NOT NULL OR ("attendances"."home_et" IS NULL AND "attendances"."home_pen" IS NULL)),
	CONSTRAINT "attendances_approximate_date_start" CHECK (("attendances"."date_precision" <> 'month' OR extract(day FROM "attendances"."local_date") = 1)
        AND ("attendances"."date_precision" <> 'year'
          OR (extract(day FROM "attendances"."local_date") = 1 AND extract(month FROM "attendances"."local_date") = 1)))
);
--> statement-breakpoint
CREATE TABLE "competitions" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"country_code" text NOT NULL,
	"type" "competition_type" NOT NULL,
	"tier" smallint,
	"time_zone" text NOT NULL,
	"football_data_code" text,
	"wikidata_qid" text,
	CONSTRAINT "competitions_footballDataCode_unique" UNIQUE("football_data_code"),
	CONSTRAINT "competitions_wikidataQid_unique" UNIQUE("wikidata_qid")
);
--> statement-breakpoint
CREATE TABLE "ground_names" (
	"id" text PRIMARY KEY NOT NULL,
	"ground_id" text NOT NULL,
	"name" text NOT NULL,
	"normalized_name" text NOT NULL,
	"valid_from" date,
	"valid_to" date,
	"is_alias" boolean DEFAULT false NOT NULL,
	CONSTRAINT "ground_names_range" CHECK ("ground_names"."valid_from" IS NULL OR "ground_names"."valid_to" IS NULL OR "ground_names"."valid_from" < "ground_names"."valid_to")
);
--> statement-breakpoint
CREATE TABLE "grounds" (
	"id" text PRIMARY KEY NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"city" text,
	"country_code" text NOT NULL,
	"time_zone" text NOT NULL,
	"opened_on" date,
	"closed_on" date,
	"wikidata_qid" text,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grounds_wikidataQid_unique" UNIQUE("wikidata_qid"),
	CONSTRAINT "grounds_latitude" CHECK ("grounds"."latitude" BETWEEN -90 AND 90),
	CONSTRAINT "grounds_longitude" CHECK ("grounds"."longitude" BETWEEN -180 AND 180),
	CONSTRAINT "grounds_open_before_close" CHECK ("grounds"."opened_on" IS NULL OR "grounds"."closed_on" IS NULL OR "grounds"."opened_on" < "grounds"."closed_on")
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "team_home_grounds" (
	"id" text PRIMARY KEY NOT NULL,
	"team_id" text NOT NULL,
	"ground_id" text NOT NULL,
	"valid_from" date,
	"valid_to" date,
	CONSTRAINT "team_home_grounds_range" CHECK ("team_home_grounds"."valid_from" IS NULL OR "team_home_grounds"."valid_to" IS NULL OR "team_home_grounds"."valid_from" < "team_home_grounds"."valid_to")
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"short_name" text,
	"country_code" text NOT NULL,
	"kind" "team_kind" NOT NULL,
	"wikidata_qid" text,
	"football_data_team_id" integer,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "teams_wikidataQid_unique" UNIQUE("wikidata_qid"),
	CONSTRAINT "teams_footballDataTeamId_unique" UNIQUE("football_data_team_id")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"github_id" text,
	"handle" text,
	"profile_public" boolean DEFAULT false NOT NULL,
	"last_exported_at" timestamp with time zone,
	CONSTRAINT "user_email_unique" UNIQUE("email"),
	CONSTRAINT "user_githubId_unique" UNIQUE("github_id"),
	CONSTRAINT "user_handle_unique" UNIQUE("handle"),
	CONSTRAINT "user_handle_format" CHECK ("user"."handle" IS NULL OR "user"."handle" ~ '^[a-z0-9-]{3,30}$'),
	CONSTRAINT "user_public_needs_handle" CHECK (NOT "user"."profile_public" OR "user"."handle" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_home_team_id_teams_id_fk" FOREIGN KEY ("home_team_id") REFERENCES "public"."teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_away_team_id_teams_id_fk" FOREIGN KEY ("away_team_id") REFERENCES "public"."teams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_ground_id_grounds_id_fk" FOREIGN KEY ("ground_id") REFERENCES "public"."grounds"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_competition_id_competitions_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competitions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ground_names" ADD CONSTRAINT "ground_names_ground_id_grounds_id_fk" FOREIGN KEY ("ground_id") REFERENCES "public"."grounds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grounds" ADD CONSTRAINT "grounds_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_home_grounds" ADD CONSTRAINT "team_home_grounds_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_home_grounds" ADD CONSTRAINT "team_home_grounds_ground_id_grounds_id_fk" FOREIGN KEY ("ground_id") REFERENCES "public"."grounds"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_user_id_index" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "attendances_one_per_day" ON "attendances" USING btree ("user_id","local_date","home_team_id","away_team_id") WHERE "attendances"."date_precision" = 'day';--> statement-breakpoint
CREATE INDEX "attendances_user_id_local_date_index" ON "attendances" USING btree ("user_id","local_date");--> statement-breakpoint
CREATE INDEX "ground_names_ground_id_index" ON "ground_names" USING btree ("ground_id");--> statement-breakpoint
CREATE INDEX "ground_names_normalized_name_index" ON "ground_names" USING btree ("normalized_name");--> statement-breakpoint
CREATE INDEX "session_user_id_index" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "team_home_grounds_team_id_index" ON "team_home_grounds" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_index" ON "verification" USING btree ("identifier");