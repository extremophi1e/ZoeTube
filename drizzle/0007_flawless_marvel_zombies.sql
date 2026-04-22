ALTER TABLE "parent_users" ALTER COLUMN "time_limit_end_behavior" SET DEFAULT 'sound';--> statement-breakpoint
ALTER TABLE "parent_users" ALTER COLUMN "time_limit_sound_repeat_seconds" SET DEFAULT 10;--> statement-breakpoint
ALTER TABLE "parent_users" ALTER COLUMN "daily_watch_limit_enabled" SET DEFAULT false;