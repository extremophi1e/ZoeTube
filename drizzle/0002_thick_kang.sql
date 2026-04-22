ALTER TABLE "playback_sessions" ADD COLUMN "time_limit_minutes" integer;--> statement-breakpoint
ALTER TABLE "playback_sessions" ADD COLUMN "time_limit_started_at" timestamp;--> statement-breakpoint
ALTER TABLE "playback_sessions" ADD COLUMN "time_limit_ends_at" timestamp;--> statement-breakpoint
ALTER TABLE "watch_sessions" ADD COLUMN "time_limit_ends_at" timestamp;