CREATE TABLE "drawing_parts" (
	"drawing_id" text NOT NULL,
	"n" integer NOT NULL,
	"data" "bytea" NOT NULL,
	CONSTRAINT "drawing_parts_drawing_id_n_pk" PRIMARY KEY("drawing_id","n")
);
--> statement-breakpoint
ALTER TABLE "drawing_parts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "drawing_vaults" (
	"home_id" text PRIMARY KEY NOT NULL,
	"by_passphrase" jsonb NOT NULL,
	"by_recovery" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "drawing_vaults" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "drawings" (
	"id" text PRIMARY KEY NOT NULL,
	"home_id" text NOT NULL,
	"size" integer NOT NULL,
	"info" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "drawings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "drawing_parts" ADD CONSTRAINT "drawing_parts_drawing_id_drawings_id_fk" FOREIGN KEY ("drawing_id") REFERENCES "public"."drawings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drawing_vaults" ADD CONSTRAINT "drawing_vaults_home_id_homes_id_fk" FOREIGN KEY ("home_id") REFERENCES "public"."homes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drawings" ADD CONSTRAINT "drawings_home_id_homes_id_fk" FOREIGN KEY ("home_id") REFERENCES "public"."homes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "drawings_home_idx" ON "drawings" USING btree ("home_id");