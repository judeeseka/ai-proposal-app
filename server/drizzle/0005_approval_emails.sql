ALTER TYPE "public"."email_kind" ADD VALUE 'approval_request';--> statement-breakpoint
ALTER TYPE "public"."email_kind" ADD VALUE 'approval_decision';--> statement-breakpoint
ALTER TABLE "email_deliveries" DROP CONSTRAINT "email_deliveries_link_matches_kind";--> statement-breakpoint
ALTER TABLE "email_deliveries" ADD COLUMN "approval_id" uuid;--> statement-breakpoint
ALTER TABLE "email_deliveries" ADD CONSTRAINT "email_deliveries_approval_id_approvals_id_fk" FOREIGN KEY ("approval_id") REFERENCES "public"."approvals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "email_deliveries_one_per_approval" ON "email_deliveries" USING btree ("approval_id","kind","recipient");--> statement-breakpoint
ALTER TABLE "email_deliveries" ADD CONSTRAINT "email_deliveries_link_matches_kind" CHECK (("email_deliveries"."kind" = 'invite') = ("email_deliveries"."user_token_id" is not null)
        and ("email_deliveries"."kind" = 'proposal') = ("email_deliveries"."client_link_id" is not null)
        and num_nonnulls("email_deliveries"."user_token_id", "email_deliveries"."client_link_id", "email_deliveries"."approval_id") = 1);