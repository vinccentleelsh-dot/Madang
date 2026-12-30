CREATE TABLE "house_plan_parts" (
	"home_id" text NOT NULL,
	"part" text NOT NULL,
	"data" "bytea" NOT NULL,
	"rev" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "house_plan_parts_home_id_part_pk" PRIMARY KEY("home_id","part")
);
--> statement-breakpoint
ALTER TABLE "house_plan_parts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "house_plan_parts" ADD CONSTRAINT "house_plan_parts_home_id_homes_id_fk" FOREIGN KEY ("home_id") REFERENCES "public"."homes"("id") ON DELETE cascade ON UPDATE no action;