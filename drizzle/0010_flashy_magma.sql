ALTER TABLE "children" ADD COLUMN "avatar_data" "bytea";--> statement-breakpoint
ALTER TABLE "children" ADD COLUMN "avatar_mime_type" varchar(64);--> statement-breakpoint
ALTER TABLE "children" ADD COLUMN "avatar_updated_at" timestamp;