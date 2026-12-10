CREATE TABLE "complex_agendas" (
	"id" text PRIMARY KEY NOT NULL,
	"complex_id" text NOT NULL,
	"author_id" text,
	"title" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"stage" text DEFAULT 'proposed' NOT NULL,
	"fund_key" text,
	"payers" text DEFAULT 'households' NOT NULL,
	"budget" integer,
	"decision" text,
	"votes_yes" integer,
	"votes_no" integer,
	"decided_at" date,
	"final_amount" integer,
	"vendor" text,
	"warranty_until" date,
	"source" text DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "complex_dues" (
	"id" text PRIMARY KEY NOT NULL,
	"complex_id" text NOT NULL,
	"unit_id" text NOT NULL,
	"year" integer NOT NULL,
	"amount" integer,
	"paid_at" date,
	"memo" text
);
--> statement-breakpoint
CREATE TABLE "complex_imports" (
	"id" text PRIMARY KEY NOT NULL,
	"complex_id" text NOT NULL,
	"user_id" text,
	"label" text DEFAULT '' NOT NULL,
	"stats" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"candidates" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "complex_items" (
	"id" text PRIMARY KEY NOT NULL,
	"complex_id" text NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"fields" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text,
	"due_date" date,
	"image_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"source_date" date,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "complex_ledger" (
	"id" text PRIMARY KEY NOT NULL,
	"complex_id" text NOT NULL,
	"fund_key" text NOT NULL,
	"date" date NOT NULL,
	"kind" text NOT NULL,
	"amount" integer NOT NULL,
	"title" text NOT NULL,
	"memo" text,
	"image_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"agenda_id" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "complex_members" (
	"id" text PRIMARY KEY NOT NULL,
	"complex_id" text NOT NULL,
	"user_id" text NOT NULL,
	"home_id" text NOT NULL,
	"unit_id" text,
	"role" text DEFAULT 'member' NOT NULL,
	"title" text,
	"resident" boolean DEFAULT true NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"approved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "complex_notice_reads" (
	"notice_id" text NOT NULL,
	"user_id" text NOT NULL,
	"read_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "complex_notices" (
	"id" text PRIMARY KEY NOT NULL,
	"complex_id" text NOT NULL,
	"author_id" text,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"audience" text DEFAULT 'all' NOT NULL,
	"pinned" boolean DEFAULT false NOT NULL,
	"for_newcomers" boolean DEFAULT false NOT NULL,
	"share_token" text,
	"source_date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "complex_notices_share_token_unique" UNIQUE("share_token")
);
--> statement-breakpoint
CREATE TABLE "complex_quotes" (
	"id" text PRIMARY KEY NOT NULL,
	"agenda_id" text NOT NULL,
	"vendor" text NOT NULL,
	"amount" integer NOT NULL,
	"includes" text DEFAULT '' NOT NULL,
	"note" text,
	"chosen" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "complex_units" (
	"id" text PRIMARY KEY NOT NULL,
	"complex_id" text NOT NULL,
	"lot_no" text DEFAULT '' NOT NULL,
	"jibun" text DEFAULT '' NOT NULL,
	"road" text DEFAULT '' NOT NULL,
	"alias" text DEFAULT '' NOT NULL,
	"occupied" boolean DEFAULT true NOT NULL,
	"contact_known" boolean DEFAULT true NOT NULL,
	"memo" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "complex_votes" (
	"id" text PRIMARY KEY NOT NULL,
	"agenda_id" text NOT NULL,
	"home_id" text NOT NULL,
	"user_id" text NOT NULL,
	"choice" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "complexes" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"created_by" text,
	"households" integer DEFAULT 0 NOT NULL,
	"lots" integer DEFAULT 0 NOT NULL,
	"funds" jsonb DEFAULT '[{"key":"residents","name":"입주민 관리비"},{"key":"union","name":"조합 관리비"}]'::jsonb NOT NULL,
	"fee_guide" text,
	"accounts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "complexes_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "complex_agendas" ADD CONSTRAINT "complex_agendas_complex_id_complexes_id_fk" FOREIGN KEY ("complex_id") REFERENCES "public"."complexes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complex_agendas" ADD CONSTRAINT "complex_agendas_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complex_dues" ADD CONSTRAINT "complex_dues_complex_id_complexes_id_fk" FOREIGN KEY ("complex_id") REFERENCES "public"."complexes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complex_dues" ADD CONSTRAINT "complex_dues_unit_id_complex_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."complex_units"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complex_imports" ADD CONSTRAINT "complex_imports_complex_id_complexes_id_fk" FOREIGN KEY ("complex_id") REFERENCES "public"."complexes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complex_imports" ADD CONSTRAINT "complex_imports_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complex_items" ADD CONSTRAINT "complex_items_complex_id_complexes_id_fk" FOREIGN KEY ("complex_id") REFERENCES "public"."complexes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complex_items" ADD CONSTRAINT "complex_items_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complex_ledger" ADD CONSTRAINT "complex_ledger_complex_id_complexes_id_fk" FOREIGN KEY ("complex_id") REFERENCES "public"."complexes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complex_ledger" ADD CONSTRAINT "complex_ledger_agenda_id_complex_agendas_id_fk" FOREIGN KEY ("agenda_id") REFERENCES "public"."complex_agendas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complex_ledger" ADD CONSTRAINT "complex_ledger_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complex_members" ADD CONSTRAINT "complex_members_complex_id_complexes_id_fk" FOREIGN KEY ("complex_id") REFERENCES "public"."complexes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complex_members" ADD CONSTRAINT "complex_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complex_members" ADD CONSTRAINT "complex_members_home_id_homes_id_fk" FOREIGN KEY ("home_id") REFERENCES "public"."homes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complex_members" ADD CONSTRAINT "complex_members_unit_id_complex_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."complex_units"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complex_notice_reads" ADD CONSTRAINT "complex_notice_reads_notice_id_complex_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."complex_notices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complex_notice_reads" ADD CONSTRAINT "complex_notice_reads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complex_notices" ADD CONSTRAINT "complex_notices_complex_id_complexes_id_fk" FOREIGN KEY ("complex_id") REFERENCES "public"."complexes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complex_notices" ADD CONSTRAINT "complex_notices_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complex_quotes" ADD CONSTRAINT "complex_quotes_agenda_id_complex_agendas_id_fk" FOREIGN KEY ("agenda_id") REFERENCES "public"."complex_agendas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complex_units" ADD CONSTRAINT "complex_units_complex_id_complexes_id_fk" FOREIGN KEY ("complex_id") REFERENCES "public"."complexes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complex_votes" ADD CONSTRAINT "complex_votes_agenda_id_complex_agendas_id_fk" FOREIGN KEY ("agenda_id") REFERENCES "public"."complex_agendas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complex_votes" ADD CONSTRAINT "complex_votes_home_id_homes_id_fk" FOREIGN KEY ("home_id") REFERENCES "public"."homes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complex_votes" ADD CONSTRAINT "complex_votes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complexes" ADD CONSTRAINT "complexes_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "complex_agendas_idx" ON "complex_agendas" USING btree ("complex_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "complex_dues_uniq" ON "complex_dues" USING btree ("unit_id","year");--> statement-breakpoint
CREATE INDEX "complex_items_idx" ON "complex_items" USING btree ("complex_id","kind");--> statement-breakpoint
CREATE INDEX "complex_ledger_idx" ON "complex_ledger" USING btree ("complex_id","date");--> statement-breakpoint
CREATE UNIQUE INDEX "complex_members_uniq" ON "complex_members" USING btree ("complex_id","user_id");--> statement-breakpoint
CREATE INDEX "complex_members_user_idx" ON "complex_members" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "complex_notice_reads_uniq" ON "complex_notice_reads" USING btree ("notice_id","user_id");--> statement-breakpoint
CREATE INDEX "complex_notices_idx" ON "complex_notices" USING btree ("complex_id","created_at");--> statement-breakpoint
CREATE INDEX "complex_quotes_idx" ON "complex_quotes" USING btree ("agenda_id");--> statement-breakpoint
CREATE INDEX "complex_units_idx" ON "complex_units" USING btree ("complex_id");--> statement-breakpoint
CREATE UNIQUE INDEX "complex_votes_uniq" ON "complex_votes" USING btree ("agenda_id","home_id");--> statement-breakpoint
-- 기존 초대 코드 단지를 단지 테이블로 옮깁니다. 가장 먼저 등록한 집이 대표(leader), 나머지는 승인된 회원.
INSERT INTO "complexes" ("id", "code", "name", "created_by")
SELECT DISTINCT ON ("complex_code") gen_random_uuid()::text, "complex_code", coalesce("complex_name", '우리 단지'), "owner_id"
FROM "homes" WHERE "complex_code" IS NOT NULL
ORDER BY "complex_code", "created_at";--> statement-breakpoint
INSERT INTO "complex_members" ("id", "complex_id", "user_id", "home_id", "role", "status", "approved_at")
SELECT gen_random_uuid()::text, c."id", h."owner_id", h."id", CASE WHEN h."owner_id" = c."created_by" THEN 'leader' ELSE 'member' END, 'approved', now()
FROM "homes" h JOIN "complexes" c ON c."code" = h."complex_code"
ON CONFLICT DO NOTHING;
