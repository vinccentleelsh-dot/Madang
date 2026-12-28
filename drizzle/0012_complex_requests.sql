ALTER TABLE "complexes" ADD COLUMN "status" text DEFAULT 'open' NOT NULL;--> statement-breakpoint
ALTER TABLE "complexes" ADD COLUMN "request_note" text;