CREATE TABLE "garden_photos" (
	"id" text PRIMARY KEY NOT NULL,
	"spot_id" text NOT NULL,
	"home_id" text NOT NULL,
	"image_id" text NOT NULL,
	"taken_on" date NOT NULL,
	"memo" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "garden_spots" (
	"id" text PRIMARY KEY NOT NULL,
	"home_id" text NOT NULL,
	"name" text NOT NULL,
	"memo" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "garden_photos" ADD CONSTRAINT "garden_photos_spot_id_garden_spots_id_fk" FOREIGN KEY ("spot_id") REFERENCES "public"."garden_spots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garden_photos" ADD CONSTRAINT "garden_photos_home_id_homes_id_fk" FOREIGN KEY ("home_id") REFERENCES "public"."homes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garden_spots" ADD CONSTRAINT "garden_spots_home_id_homes_id_fk" FOREIGN KEY ("home_id") REFERENCES "public"."homes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "garden_photos_spot_idx" ON "garden_photos" USING btree ("spot_id","taken_on");--> statement-breakpoint
CREATE INDEX "garden_photos_home_idx" ON "garden_photos" USING btree ("home_id");--> statement-breakpoint
CREATE INDEX "garden_spots_home_idx" ON "garden_spots" USING btree ("home_id");