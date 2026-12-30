ALTER TABLE "email_deliveries" ALTER COLUMN "idempotency_key" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "email_deliveries" ADD COLUMN "request_hash" text;