-- Scheduling sits on top of `training_session` instead of beside it:
--
--   * `session_template` is a repeating slot ("every N days", or "every N
--     weeks on Mon, Thu"). Generating from it
--     inserts ordinary `training_session` rows (linked through `template_id`)
--     so attendance keeps working unchanged.
--
--   * `session_status` gains `draft`: generated or planned sessions stay out of
--     the published schedule until staff validate conflicts and publish them.
--     Existing rows keep their status. The new value is not used in this
--     migration, so adding it inside the migration transaction is safe.
--
--   * `type`, `min_players`, `notes` and `override_reason` are new, optional
--     (or defaulted) columns: no backfill needed.

CREATE TYPE "public"."session_repeat_unit" AS ENUM('day', 'week');--> statement-breakpoint
CREATE TYPE "public"."session_type" AS ENUM('training', 'match_prep', 'fitness', 'recovery');--> statement-breakpoint
ALTER TYPE "public"."session_status" ADD VALUE IF NOT EXISTS 'draft' BEFORE 'scheduled';--> statement-breakpoint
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
ALTER TABLE "training_session" ADD COLUMN "template_id" uuid;--> statement-breakpoint
ALTER TABLE "training_session" ADD COLUMN "type" "session_type" DEFAULT 'training' NOT NULL;--> statement-breakpoint
ALTER TABLE "training_session" ADD COLUMN "min_players" smallint;--> statement-breakpoint
ALTER TABLE "training_session" ADD COLUMN "notes" varchar(256);--> statement-breakpoint
ALTER TABLE "training_session" ADD COLUMN "override_reason" varchar(256);--> statement-breakpoint
ALTER TABLE "session_template" ADD CONSTRAINT "session_template_team_id_team_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("team_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_template" ADD CONSTRAINT "session_template_location_id_location_location_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."location"("location_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_session" ADD CONSTRAINT "training_session_template_id_session_template_template_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."session_template"("template_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_session" ADD CONSTRAINT "session_min_players" CHECK ("training_session"."min_players" > 0);