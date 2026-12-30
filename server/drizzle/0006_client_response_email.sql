ALTER TYPE "public"."email_kind" ADD VALUE 'client_response';--> statement-breakpoint
ALTER TABLE "email_deliveries" DROP CONSTRAINT "email_deliveries_link_matches_kind";--> statement-breakpoint
ALTER TABLE "email_deliveries" ADD CONSTRAINT "email_deliveries_link_matches_kind" CHECK (("email_deliveries"."kind" = 'invite') = ("email_deliveries"."user_token_id" is not null)
        and ("email_deliveries"."kind"::text in ('proposal', 'client_response')) = ("email_deliveries"."client_link_id" is not null)
        and num_nonnulls("email_deliveries"."user_token_id", "email_deliveries"."client_link_id", "email_deliveries"."approval_id") = 1);