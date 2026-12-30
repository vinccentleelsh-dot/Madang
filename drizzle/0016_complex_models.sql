CREATE TABLE "complex_models" (
	"id" text PRIMARY KEY NOT NULL,
	"complex_id" text NOT NULL,
	"data" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "complex_models_complex_id_unique" UNIQUE("complex_id")
);
--> statement-breakpoint
ALTER TABLE "complex_models" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "complex_models" ADD CONSTRAINT "complex_models_complex_id_complexes_id_fk" FOREIGN KEY ("complex_id") REFERENCES "public"."complexes"("id") ON DELETE cascade ON UPDATE no action;