ALTER TABLE "parent_users" ADD COLUMN "theme_preference" varchar(16) DEFAULT 'pink' NOT NULL;--> statement-breakpoint
ALTER TABLE "parent_users" ADD COLUMN "daily_watch_limit_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "parent_users" ADD COLUMN "daily_watch_limit_minutes" integer DEFAULT 60 NOT NULL;--> statement-breakpoint
ALTER TABLE "parent_users" ADD COLUMN "daily_watch_reset_time" varchar(5) DEFAULT '00:00' NOT NULL;--> statement-breakpoint
ALTER TABLE "parent_users" ADD COLUMN "daily_watch_reset_timezone" varchar(64) DEFAULT 'UTC' NOT NULL;--> statement-breakpoint
ALTER TABLE "playback_sessions" ADD COLUMN "requested_time_limit_minutes" integer;--> statement-breakpoint
ALTER TABLE "playback_sessions" ADD COLUMN "time_limit_seconds" integer;--> statement-breakpoint
ALTER TABLE "playback_sessions" ADD COLUMN "daily_limit_override" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "playback_sessions" ADD COLUMN "daily_limit_window_started_at" timestamp;--> statement-breakpoint
ALTER TABLE "playback_sessions" ADD COLUMN "daily_limit_window_ends_at" timestamp;--> statement-breakpoint
ALTER TABLE "watch_sessions" ADD COLUMN "requested_time_limit_minutes" integer;--> statement-breakpoint
ALTER TABLE "watch_sessions" ADD COLUMN "time_limit_seconds" integer;--> statement-breakpoint
ALTER TABLE "watch_sessions" ADD COLUMN "daily_limit_override" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "watch_sessions" ADD COLUMN "daily_limit_window_started_at" timestamp;--> statement-breakpoint
ALTER TABLE "watch_sessions" ADD COLUMN "daily_limit_window_ends_at" timestamp;