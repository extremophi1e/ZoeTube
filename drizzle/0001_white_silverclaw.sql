CREATE TABLE "watch_playback_intervals" (
	"id" uuid PRIMARY KEY NOT NULL,
	"watch_session_id" uuid NOT NULL,
	"household_id" uuid NOT NULL,
	"playlist_id" uuid NOT NULL,
	"playlist_name" varchar(80) NOT NULL,
	"playlist_video_id" uuid NOT NULL,
	"youtube_video_id" varchar(32) NOT NULL,
	"thumbnail_url" varchar(512) NOT NULL,
	"started_at" timestamp NOT NULL,
	"last_heartbeat_at" timestamp NOT NULL,
	"ended_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "watch_sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"household_id" uuid NOT NULL,
	"playlist_id" uuid NOT NULL,
	"playlist_name" varchar(80) NOT NULL,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"ended_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "playback_sessions" ADD COLUMN "watch_session_id" uuid;--> statement-breakpoint
CREATE INDEX "watch_playback_intervals_session_active_idx" ON "watch_playback_intervals" USING btree ("watch_session_id","ended_at");--> statement-breakpoint
CREATE INDEX "watch_playback_intervals_household_started_at_idx" ON "watch_playback_intervals" USING btree ("household_id","started_at");--> statement-breakpoint
CREATE INDEX "watch_sessions_household_started_at_idx" ON "watch_sessions" USING btree ("household_id","started_at");