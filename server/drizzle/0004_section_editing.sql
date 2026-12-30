ALTER TABLE "generation_runs" ADD COLUMN "section" "section_kind";--> statement-breakpoint
ALTER TABLE "generation_runs" ADD COLUMN "instruction" text;--> statement-breakpoint
ALTER TABLE "sections" ADD COLUMN "candidate_warnings" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "sections" ADD COLUMN "candidate_input_hash" text;--> statement-breakpoint
ALTER TABLE "sections" ADD COLUMN "input_hash" text;--> statement-breakpoint
ALTER TABLE "sections" ADD COLUMN "edited" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "sections" ADD COLUMN "revision" integer DEFAULT 1 NOT NULL;