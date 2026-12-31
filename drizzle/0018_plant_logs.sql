CREATE TABLE "plant_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"plant_id" text NOT NULL,
	"home_id" text NOT NULL,
	"kind" text NOT NULL,
	"date" date NOT NULL,
	"memo" text,
	"image_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"task_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "plant_logs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "plants" ADD COLUMN "planted_on" text;--> statement-breakpoint
ALTER TABLE "plant_logs" ADD CONSTRAINT "plant_logs_plant_id_plants_id_fk" FOREIGN KEY ("plant_id") REFERENCES "public"."plants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plant_logs" ADD CONSTRAINT "plant_logs_home_id_homes_id_fk" FOREIGN KEY ("home_id") REFERENCES "public"."homes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "plant_logs_plant_idx" ON "plant_logs" USING btree ("plant_id","date");--> statement-breakpoint
CREATE UNIQUE INDEX "plant_logs_task_uniq" ON "plant_logs" USING btree ("home_id","task_key");--> statement-breakpoint
-- 이미 마친 정원 할 일을 기록장에도 남김
INSERT INTO "plant_logs" ("id", "plant_id", "home_id", "kind", "date", "task_key", "created_at")
SELECT gen_random_uuid()::text, p."id", p."home_id", split_part(t."task_key", ':', 3), (t."done_at" AT TIME ZONE 'Asia/Seoul')::date, t."task_key", t."done_at"
FROM "task_done" t JOIN "plants" p ON p."home_id" = t."home_id" AND p."id" = split_part(t."task_key", ':', 2)
WHERE t."task_key" LIKE 'p:%' AND NOT t."skipped"
ON CONFLICT DO NOTHING;
