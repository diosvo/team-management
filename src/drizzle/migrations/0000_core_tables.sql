CREATE TYPE "public"."achievement_type" AS ENUM('champion', 'runner_up', 'third_place', 'mvp', 'top_scorer', 'custom');--> statement-breakpoint
CREATE TYPE "public"."asset_catogory" AS ENUM('equipment', 'training', 'others');--> statement-breakpoint
CREATE TYPE "public"."asset_condition" AS ENUM('poor', 'fair', 'good', 'obsolete');--> statement-breakpoint
CREATE TYPE "public"."attendance_status" AS ENUM('on_time', 'absent', 'late');--> statement-breakpoint
CREATE TYPE "public"."coach_position" AS ENUM('head_coach', 'assistant_coach', 'unknown');--> statement-breakpoint
CREATE TYPE "public"."document_type" AS ENUM('album', 'video', 'tactic', 'file');--> statement-breakpoint
CREATE TYPE "public"."match_status" AS ENUM('scheduled', 'completed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."test_type_unit" AS ENUM('meters', 'percent', 'points', 'reps', 'seconds', 'times');--> statement-breakpoint
CREATE TYPE "public"."jersey_size" AS ENUM('XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL');--> statement-breakpoint
CREATE TYPE "public"."player_position" AS ENUM('point_guard', 'shooting_guard', 'small_forward', 'power_forward', 'center', 'unknown');--> statement-breakpoint
CREATE TYPE "public"."short_form" AS ENUM('short', 'standard');--> statement-breakpoint
CREATE TYPE "public"."report_interval" AS ENUM('this_month', 'last_month', 'this_year', 'last_year');--> statement-breakpoint
CREATE TYPE "public"."report_status" AS ENUM('pending', 'success', 'failed', 'expired');--> statement-breakpoint
CREATE TYPE "public"."report_trigger" AS ENUM('manual', 'scheduled');--> statement-breakpoint
CREATE TYPE "public"."session_repeat_unit" AS ENUM('day', 'week');--> statement-breakpoint
CREATE TYPE "public"."session_status" AS ENUM('draft', 'scheduled', 'active', 'completed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."session_type" AS ENUM('training', 'match_prep', 'fitness', 'recovery');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('coach', 'player', 'guest', 'super_admin');--> statement-breakpoint
CREATE TYPE "public"."user_state" AS ENUM('active', 'inactive', 'temporarily_absent', 'unknown');--> statement-breakpoint
CREATE TABLE "achievement" (
	"achievement_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"type" "achievement_type" NOT NULL,
	"title" varchar(128),
	"year" integer NOT NULL,
	"league_id" uuid,
	"player_id" text,
	"description" varchar(256),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "custom_achievement_has_title" CHECK ("achievement"."type" != 'custom' OR "achievement"."title" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "asset" (
	"asset_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"name" varchar(64) NOT NULL,
	"assigned_to" text,
	"acquired_date" date,
	"category" "asset_catogory" DEFAULT 'equipment' NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"condition" "asset_condition" DEFAULT 'good' NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "attendance" (
	"attendance_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" text NOT NULL,
	"session_id" uuid,
	"status" "attendance_status" DEFAULT 'on_time' NOT NULL,
	"date" date NOT NULL,
	"reason" varchar(128),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "coach" (
	"id" text PRIMARY KEY NOT NULL,
	"position" "coach_position" DEFAULT 'unknown' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document" (
	"document_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"title" varchar(96) NOT NULL,
	"url" text NOT NULL,
	"drive_id" varchar(128) NOT NULL,
	"type" "document_type" DEFAULT 'album' NOT NULL,
	"event_date" date,
	"note" varchar(128),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "league" (
	"league_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(128) NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"description" varchar(128),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "league_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "league_team_roster" (
	"league_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"player_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "league_team_roster_league_id_team_id_player_id_pk" PRIMARY KEY("league_id","team_id","player_id")
);
--> statement-breakpoint
CREATE TABLE "league_team" (
	"league_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "league_team_league_id_team_id_pk" PRIMARY KEY("league_id","team_id")
);
--> statement-breakpoint
CREATE TABLE "location" (
	"location_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(128) NOT NULL,
	"address" varchar(256) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "match_player_stats" (
	"match_id" uuid NOT NULL,
	"player_id" text NOT NULL,
	"team_id" uuid NOT NULL,
	"points_scored" integer DEFAULT 0 NOT NULL,
	"rebounds" integer DEFAULT 0 NOT NULL,
	"assists" integer DEFAULT 0 NOT NULL,
	"steals" integer DEFAULT 0,
	"blocks" integer DEFAULT 0,
	"turnovers" integer DEFAULT 0,
	"fouls" integer DEFAULT 0,
	"minutes_played" integer DEFAULT 0,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "match_player_stats_match_id_player_id_pk" PRIMARY KEY("match_id","player_id")
);
--> statement-breakpoint
CREATE TABLE "match" (
	"match_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"is_5x5" boolean NOT NULL,
	"league_id" uuid,
	"location_id" uuid,
	"home_team" uuid NOT NULL,
	"away_team" uuid NOT NULL,
	"date" date NOT NULL,
	"time" time NOT NULL,
	"status" "match_status" DEFAULT 'scheduled' NOT NULL,
	"home_team_score" integer DEFAULT 0 NOT NULL,
	"away_team_score" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "diff_team" CHECK ("match"."home_team" != "match"."away_team"),
	CONSTRAINT "unplayed_match_has_no_score" CHECK ("match"."status" = 'completed' OR ("match"."home_team_score" = 0 AND "match"."away_team_score" = 0))
);
--> statement-breakpoint
CREATE TABLE "test_note" (
	"note_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" text NOT NULL,
	"type_id" uuid,
	"content" text NOT NULL,
	"goal" numeric(10, 3),
	"author_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "test_result" (
	"result_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" text NOT NULL,
	"type_id" uuid NOT NULL,
	"result" numeric(10, 3) NOT NULL,
	"date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "test_type" (
	"type_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"name" varchar(64) NOT NULL,
	"unit" "test_type_unit" DEFAULT 'times' NOT NULL,
	"higher_is_better" boolean DEFAULT true NOT NULL,
	"target" numeric(10, 3),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "player" (
	"id" text PRIMARY KEY NOT NULL,
	"is_captain" boolean DEFAULT false NOT NULL,
	"jersey_number" integer,
	"jersey_name" varchar(20),
	"shirt_size" "jersey_size",
	"short_size" "jersey_size",
	"short_form" "short_form",
	"position" "player_position" DEFAULT 'unknown',
	"height" integer,
	"weight" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jersey_number" CHECK ("player"."jersey_number" BETWEEN 0 AND 99),
	CONSTRAINT "height" CHECK ("player"."height" BETWEEN 0 AND 200),
	CONSTRAINT "weight" CHECK ("player"."weight" BETWEEN 0 AND 100)
);
--> statement-breakpoint
CREATE TABLE "report_history" (
	"report_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"schedule_id" uuid,
	"scheduled_for" timestamp with time zone,
	"interval" "report_interval" NOT NULL,
	"period" text NOT NULL,
	"status" "report_status" DEFAULT 'pending' NOT NULL,
	"trigger" "report_trigger" NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"error" text,
	"pathname" text,
	"filename" text,
	"resend_email_id" text,
	"delivery_status" text,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "report_schedule" (
	"schedule_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"interval" "report_interval" NOT NULL,
	"recipients" text[] DEFAULT '{}' NOT NULL,
	"next_run_at" timestamp with time zone NOT NULL,
	"last_run_at" timestamp with time zone,
	"enabled" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "report_schedule_team_id_interval_unique" UNIQUE("team_id","interval")
);
--> statement-breakpoint
CREATE TABLE "team" (
	"team_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"is_external" boolean DEFAULT false NOT NULL,
	"name" varchar(128) NOT NULL,
	"email" varchar(128),
	"establish_year" integer DEFAULT 2026 NOT NULL,
	"image" text,
	"rule_content" text,
	"rule_updated_at" timestamp with time zone,
	"uniform_order_spreadsheet_id" text,
	"uniform_order_updated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "team_email_unique" UNIQUE("email"),
	CONSTRAINT "establish_year" CHECK ("team"."establish_year" BETWEEN 2000 AND date_part('year', CURRENT_DATE)),
	CONSTRAINT "default_team_not_external" CHECK (NOT ("team"."is_default" AND "team"."is_external"))
);
--> statement-breakpoint
CREATE TABLE "session_template" (
	"template_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"location_id" uuid,
	"name" varchar(64) NOT NULL,
	"type" "session_type" DEFAULT 'training' NOT NULL,
	"repeat_every" smallint DEFAULT 1 NOT NULL,
	"repeat_unit" "session_repeat_unit" DEFAULT 'week' NOT NULL,
	"days_of_week" smallint[] DEFAULT '{}' NOT NULL,
	"start_time" time NOT NULL,
	"end_time" time NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "template_repeat_every" CHECK ("session_template"."repeat_every" BETWEEN 1 AND 30),
	CONSTRAINT "template_days_of_week" CHECK ("session_template"."days_of_week" <@ ARRAY[1, 2, 3, 4, 5, 6, 7]::smallint[] AND ("session_template"."repeat_unit" = 'day' OR cardinality("session_template"."days_of_week") > 0)),
	CONSTRAINT "template_time_range" CHECK ("session_template"."end_time" > "session_template"."start_time")
);
--> statement-breakpoint
CREATE TABLE "training_session" (
	"session_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"coach_id" text,
	"location_id" uuid,
	"template_id" uuid,
	"type" "session_type" DEFAULT 'training' NOT NULL,
	"date" date NOT NULL,
	"start_time" time NOT NULL,
	"end_time" time NOT NULL,
	"status" "session_status" DEFAULT 'scheduled' NOT NULL,
	"min_players" smallint,
	"notes" varchar(256),
	"override_reason" varchar(256),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "training_session_id_date_unique" UNIQUE("session_id","date"),
	CONSTRAINT "session_min_players" CHECK ("training_session"."min_players" > 0)
);
--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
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
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"team_id" uuid NOT NULL,
	"dob" date,
	"phone_number" varchar(10),
	"citizen_identification" varchar(12),
	"state" "user_state" DEFAULT 'unknown' NOT NULL,
	"role" "user_role" DEFAULT 'player' NOT NULL,
	"last_sign_in_at" timestamp with time zone,
	"last_sign_in_ip" text,
	CONSTRAINT "user_email_unique" UNIQUE("email")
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
CREATE TABLE "user_team" (
	"user_team_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"team_id" uuid NOT NULL,
	"join_date" date NOT NULL,
	"leave_date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_team_stint" UNIQUE("user_id","team_id","join_date"),
	CONSTRAINT "membership_dates" CHECK ("user_team"."leave_date" IS NULL OR "user_team"."leave_date" >= "user_team"."join_date")
);
--> statement-breakpoint
ALTER TABLE "achievement" ADD CONSTRAINT "achievement_team_id_team_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("team_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "achievement" ADD CONSTRAINT "achievement_league_id_league_league_id_fk" FOREIGN KEY ("league_id") REFERENCES "public"."league"("league_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "achievement" ADD CONSTRAINT "achievement_player_id_player_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."player"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset" ADD CONSTRAINT "asset_team_id_team_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("team_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset" ADD CONSTRAINT "asset_assigned_to_user_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_player_id_player_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."player"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_session_id_date_fk" FOREIGN KEY ("session_id","date") REFERENCES "public"."training_session"("session_id","date") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "coach" ADD CONSTRAINT "coach_id_user_id_fk" FOREIGN KEY ("id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_team_id_team_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("team_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "league_team_roster" ADD CONSTRAINT "league_team_roster_league_id_league_league_id_fk" FOREIGN KEY ("league_id") REFERENCES "public"."league"("league_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "league_team_roster" ADD CONSTRAINT "league_team_roster_team_id_team_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("team_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "league_team_roster" ADD CONSTRAINT "league_team_roster_player_id_player_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."player"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "league_team_roster" ADD CONSTRAINT "league_team_roster_league_team_fk" FOREIGN KEY ("league_id","team_id") REFERENCES "public"."league_team"("league_id","team_id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "league_team" ADD CONSTRAINT "league_team_league_id_league_league_id_fk" FOREIGN KEY ("league_id") REFERENCES "public"."league"("league_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "league_team" ADD CONSTRAINT "league_team_team_id_team_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("team_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_player_stats" ADD CONSTRAINT "match_player_stats_match_id_match_match_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."match"("match_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_player_stats" ADD CONSTRAINT "match_player_stats_player_id_player_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."player"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_player_stats" ADD CONSTRAINT "match_player_stats_team_id_team_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("team_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match" ADD CONSTRAINT "match_league_id_league_league_id_fk" FOREIGN KEY ("league_id") REFERENCES "public"."league"("league_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match" ADD CONSTRAINT "match_location_id_location_location_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."location"("location_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match" ADD CONSTRAINT "match_home_team_team_team_id_fk" FOREIGN KEY ("home_team") REFERENCES "public"."team"("team_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match" ADD CONSTRAINT "match_away_team_team_team_id_fk" FOREIGN KEY ("away_team") REFERENCES "public"."team"("team_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_note" ADD CONSTRAINT "test_note_player_id_player_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."player"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_note" ADD CONSTRAINT "test_note_type_id_test_type_type_id_fk" FOREIGN KEY ("type_id") REFERENCES "public"."test_type"("type_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_note" ADD CONSTRAINT "test_note_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_result" ADD CONSTRAINT "test_result_player_id_player_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."player"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_result" ADD CONSTRAINT "test_result_type_id_test_type_type_id_fk" FOREIGN KEY ("type_id") REFERENCES "public"."test_type"("type_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_type" ADD CONSTRAINT "test_type_team_id_team_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("team_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player" ADD CONSTRAINT "player_id_user_id_fk" FOREIGN KEY ("id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_history" ADD CONSTRAINT "report_history_team_id_team_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("team_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_history" ADD CONSTRAINT "report_history_schedule_id_report_schedule_schedule_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."report_schedule"("schedule_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_schedule" ADD CONSTRAINT "report_schedule_team_id_team_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("team_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_template" ADD CONSTRAINT "session_template_team_id_team_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("team_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_template" ADD CONSTRAINT "session_template_location_id_location_location_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."location"("location_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_session" ADD CONSTRAINT "training_session_team_id_team_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("team_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_session" ADD CONSTRAINT "training_session_coach_id_coach_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."coach"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_session" ADD CONSTRAINT "training_session_location_id_location_location_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."location"("location_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_session" ADD CONSTRAINT "training_session_template_id_session_template_template_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."session_template"("template_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_team_id_team_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("team_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_team" ADD CONSTRAINT "user_team_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_team" ADD CONSTRAINT "user_team_team_id_team_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("team_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "achievement_team_league_type_idx" ON "achievement" USING btree ("team_id","league_id","type") WHERE "achievement"."league_id" IS NOT NULL AND "achievement"."type" != 'custom';--> statement-breakpoint
CREATE UNIQUE INDEX "team_asset_name" ON "asset" USING btree ("team_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "unique_player_per_session" ON "attendance" USING btree ("player_id","session_id") WHERE "attendance"."session_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "unique_player_per_date" ON "attendance" USING btree ("player_id","date") WHERE "attendance"."session_id" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "team_document_drive_id" ON "document" USING btree ("team_id","drive_id");--> statement-breakpoint
CREATE UNIQUE INDEX "team_test_type_name" ON "test_type" USING btree ("team_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "unique_report_run_occurrence" ON "report_history" USING btree ("schedule_id","scheduled_for");--> statement-breakpoint
CREATE INDEX "idx_report_schedule_due" ON "report_schedule" USING btree ("next_run_at") WHERE enabled = true;--> statement-breakpoint
CREATE UNIQUE INDEX "default_team" ON "team" USING btree ("is_default") WHERE "team"."is_default" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "user_current_team" ON "user_team" USING btree ("user_id") WHERE "user_team"."leave_date" IS NULL;