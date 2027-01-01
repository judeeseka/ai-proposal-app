ALTER TYPE "public"."generation_kind" ADD VALUE 'intake_note';--> statement-breakpoint
ALTER TABLE "generation_logs" ALTER COLUMN "proposal_id" DROP NOT NULL;