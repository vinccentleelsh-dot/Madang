ALTER TABLE "complex_imports" ALTER COLUMN "candidates" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "complex_imports" ALTER COLUMN "candidates" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "complex_items" ALTER COLUMN "fields" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "complex_items" ALTER COLUMN "fields" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "complexes" ALTER COLUMN "accounts" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "complexes" ALTER COLUMN "accounts" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "homes" ALTER COLUMN "building" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "products" ALTER COLUMN "price" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "complex_notices" ADD COLUMN "share_token_hash" text;--> statement-breakpoint
ALTER TABLE "share_cards" ADD COLUMN "token_hash" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "email_key" text;--> statement-breakpoint
ALTER TABLE "complex_notices" ADD CONSTRAINT "complex_notices_share_token_hash_unique" UNIQUE("share_token_hash");--> statement-breakpoint
ALTER TABLE "share_cards" ADD CONSTRAINT "share_cards_token_hash_unique" UNIQUE("token_hash");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_email_key_unique" UNIQUE("email_key");