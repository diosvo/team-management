CREATE TYPE "public"."audit_actor_type" AS ENUM('user', 'system');--> statement-breakpoint
CREATE TYPE "public"."audit_status" AS ENUM('success', 'forbidden', 'rate_limited');--> statement-breakpoint
CREATE TABLE "audit_log" (
	"audit_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid,
	"actor_id" text,
	"actor_type" "audit_actor_type" DEFAULT 'user' NOT NULL,
	"actor_role" text,
	"actor_is_captain" boolean DEFAULT false NOT NULL,
	"action" text NOT NULL,
	"target_id" text,
	"changes" jsonb,
	"status" "audit_status" DEFAULT 'success' NOT NULL,
	"reason" text,
	"rule_version" timestamp with time zone,
	"request_id" uuid,
	"session_id" text,
	"ip" text,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "idx_audit_log_team" ON "audit_log" USING btree ("team_id","occurred_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "idx_audit_log_target" ON "audit_log" USING btree ("target_id");--> statement-breakpoint
CREATE INDEX "idx_audit_log_actor" ON "audit_log" USING btree ("actor_id","occurred_at" DESC NULLS LAST);--> statement-breakpoint
-- Insert-only: no updates; deletes only past the 1-year retention.
CREATE FUNCTION "audit_log_guard"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	IF TG_OP = 'UPDATE' THEN
		RAISE EXCEPTION 'audit_log is insert-only';
	END IF;
	IF OLD.occurred_at > now() - interval '1 year' THEN
		RAISE EXCEPTION 'audit_log rows are kept for 1 year';
	END IF;
	RETURN OLD;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "audit_log_insert_only" BEFORE UPDATE OR DELETE ON "audit_log" FOR EACH ROW EXECUTE FUNCTION "audit_log_guard"();
