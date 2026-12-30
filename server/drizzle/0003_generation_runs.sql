CREATE TYPE "public"."run_status" AS ENUM('running', 'needs_review', 'succeeded', 'failed');--> statement-breakpoint
CREATE TABLE "generation_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"proposal_id" uuid NOT NULL,
	"version_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"status" "run_status" DEFAULT 'running' NOT NULL,
	"error" text,
	"error_ref" uuid,
	"conflicts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"input_hash" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "generation_runs_finished" CHECK (("generation_runs"."status" = 'running') = ("generation_runs"."finished_at" is null))
);
--> statement-breakpoint
ALTER TABLE "supporting_files" DROP CONSTRAINT "supporting_files_size";--> statement-breakpoint
ALTER TABLE "generation_logs" ADD COLUMN "run_id" uuid;--> statement-breakpoint
ALTER TABLE "sections" ADD COLUMN "warnings" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD CONSTRAINT "generation_runs_proposal_id_proposals_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD CONSTRAINT "generation_runs_version_id_proposal_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."proposal_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generation_runs" ADD CONSTRAINT "generation_runs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "generation_runs_version_id_idx" ON "generation_runs" USING btree ("version_id","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "generation_runs_one_running_per_version" ON "generation_runs" USING btree ("version_id") WHERE "generation_runs"."status" = 'running';--> statement-breakpoint
ALTER TABLE "generation_logs" ADD CONSTRAINT "generation_logs_run_id_generation_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."generation_runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supporting_files" ADD CONSTRAINT "supporting_files_size" CHECK ("supporting_files"."size_bytes" between 1 and 4194304);