CREATE TABLE "children" (
	"id" uuid PRIMARY KEY NOT NULL,
	"household_id" uuid NOT NULL,
	"name" varchar(80) NOT NULL,
	"theme_preference" varchar(16) DEFAULT 'pink' NOT NULL,
	"time_limit_end_behavior" varchar(16) DEFAULT 'sound' NOT NULL,
	"time_limit_sound_repeat_seconds" integer DEFAULT 10 NOT NULL,
	"daily_watch_limit_enabled" boolean DEFAULT false NOT NULL,
	"daily_watch_limit_minutes" integer DEFAULT 60 NOT NULL,
	"daily_watch_reset_time" varchar(5) DEFAULT '00:00' NOT NULL,
	"daily_watch_reset_timezone" varchar(64) DEFAULT 'UTC' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "parent_users" ADD COLUMN "selected_child_id" uuid;--> statement-breakpoint
ALTER TABLE "playback_sessions" ADD COLUMN "child_id" uuid;--> statement-breakpoint
ALTER TABLE "playlists" ADD COLUMN "child_id" uuid;--> statement-breakpoint
ALTER TABLE "watch_playback_intervals" ADD COLUMN "child_id" uuid;--> statement-breakpoint
ALTER TABLE "watch_sessions" ADD COLUMN "child_id" uuid;--> statement-breakpoint
INSERT INTO "children" (
	"id",
	"household_id",
	"name",
	"theme_preference",
	"time_limit_end_behavior",
	"time_limit_sound_repeat_seconds",
	"daily_watch_limit_enabled",
	"daily_watch_limit_minutes",
	"daily_watch_reset_time",
	"daily_watch_reset_timezone",
	"sort_order",
	"created_at",
	"updated_at"
)
SELECT
	md5(households."id"::text || ':zoetube-child')::uuid,
	households."id",
	COALESCE(NULLIF(households."child_name", ''), 'Child'),
	COALESCE(parent_settings."theme_preference", 'pink'),
	COALESCE(parent_settings."time_limit_end_behavior", 'sound'),
	COALESCE(parent_settings."time_limit_sound_repeat_seconds", 10),
	COALESCE(parent_settings."daily_watch_limit_enabled", false),
	COALESCE(parent_settings."daily_watch_limit_minutes", 60),
	COALESCE(parent_settings."daily_watch_reset_time", '00:00'),
	COALESCE(parent_settings."daily_watch_reset_timezone", 'UTC'),
	0,
	NOW(),
	NOW()
FROM "households" households
LEFT JOIN LATERAL (
	SELECT
		"theme_preference",
		"time_limit_end_behavior",
		"time_limit_sound_repeat_seconds",
		"daily_watch_limit_enabled",
		"daily_watch_limit_minutes",
		"daily_watch_reset_time",
		"daily_watch_reset_timezone"
	FROM "parent_users"
	WHERE "parent_users"."household_id" = households."id"
	ORDER BY "parent_users"."created_at" ASC
	LIMIT 1
) parent_settings ON true
WHERE NOT EXISTS (
	SELECT 1
	FROM "children"
	WHERE "children"."household_id" = households."id"
);
--> statement-breakpoint
UPDATE "parent_users"
SET "selected_child_id" = first_child."id"
FROM "children" first_child
WHERE first_child."household_id" = "parent_users"."household_id"
	AND first_child."sort_order" = 0
	AND "parent_users"."selected_child_id" IS NULL;
--> statement-breakpoint
UPDATE "playlists"
SET "child_id" = first_child."id"
FROM "children" first_child
WHERE first_child."household_id" = "playlists"."household_id"
	AND first_child."sort_order" = 0
	AND "playlists"."child_id" IS NULL;
--> statement-breakpoint
UPDATE "playback_sessions"
SET "child_id" = first_child."id"
FROM "children" first_child
WHERE first_child."household_id" = "playback_sessions"."household_id"
	AND first_child."sort_order" = 0
	AND "playback_sessions"."child_id" IS NULL;
--> statement-breakpoint
UPDATE "watch_sessions"
SET "child_id" = first_child."id"
FROM "children" first_child
WHERE first_child."household_id" = "watch_sessions"."household_id"
	AND first_child."sort_order" = 0
	AND "watch_sessions"."child_id" IS NULL;
--> statement-breakpoint
UPDATE "watch_playback_intervals"
SET "child_id" = watch_session."child_id"
FROM "watch_sessions" watch_session
WHERE watch_session."id" = "watch_playback_intervals"."watch_session_id"
	AND "watch_playback_intervals"."child_id" IS NULL;
--> statement-breakpoint
ALTER TABLE "playback_sessions" ALTER COLUMN "child_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "playlists" ALTER COLUMN "child_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "watch_playback_intervals" ALTER COLUMN "child_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "watch_sessions" ALTER COLUMN "child_id" SET NOT NULL;--> statement-breakpoint
CREATE INDEX "children_household_sort_order_idx" ON "children" USING btree ("household_id","sort_order");
