ALTER TABLE "approvals" ADD COLUMN "assigned_to" uuid;--> statement-breakpoint
ALTER TABLE "approvals" ADD COLUMN "assigned_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "approvals" ADD CONSTRAINT "approvals_assigned_to_users_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "approvals" ADD CONSTRAINT "approvals_assignment_complete" CHECK (("approvals"."assigned_to" is null) = ("approvals"."assigned_at" is null));