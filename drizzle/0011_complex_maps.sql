CREATE TABLE "complex_maps" (
	"id" text PRIMARY KEY NOT NULL,
	"complex_id" text NOT NULL,
	"data" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "complex_maps_complex_id_unique" UNIQUE("complex_id")
);
--> statement-breakpoint
ALTER TABLE "complex_maps" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "complex_units" ADD COLUMN "confirmed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "complex_maps" ADD CONSTRAINT "complex_maps_complex_id_complexes_id_fk" FOREIGN KEY ("complex_id") REFERENCES "public"."complexes"("id") ON DELETE cascade ON UPDATE no action;