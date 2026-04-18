CREATE TABLE "ai_search_candidates" (
	"id" uuid PRIMARY KEY NOT NULL,
	"ai_search_run_id" uuid NOT NULL,
	"youtube_video_id" varchar(32) NOT NULL,
	"title" varchar(255) NOT NULL,
	"channel_title" varchar(255) NOT NULL,
	"description" text NOT NULL,
	"thumbnail_url" varchar(512) NOT NULL,
	"duration_seconds" integer,
	"model_score" double precision DEFAULT 0 NOT NULL,
	"reason" text NOT NULL,
	"rank_order" integer NOT NULL,
	"made_for_kids" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_search_runs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"household_id" uuid NOT NULL,
	"query" varchar(120) NOT NULL,
	"status" varchar(32) DEFAULT 'pending' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"completed_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "auth_sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"parent_user_id" uuid NOT NULL,
	"token_hash" varchar(128) NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "households" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" varchar(80) NOT NULL,
	"child_name" varchar(80) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "parent_users" (
	"id" uuid PRIMARY KEY NOT NULL,
	"household_id" uuid NOT NULL,
	"email" varchar(191) NOT NULL,
	"password_hash" varchar(255) NOT NULL,
	"passcode_hash" varchar(255) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "passcode_unlock_sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"parent_user_id" uuid NOT NULL,
	"token_hash" varchar(128) NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "playback_sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"household_id" uuid NOT NULL,
	"playlist_id" uuid NOT NULL,
	"current_video_id" uuid NOT NULL,
	"current_index" integer DEFAULT 0 NOT NULL,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "playlist_videos" (
	"id" uuid PRIMARY KEY NOT NULL,
	"playlist_id" uuid NOT NULL,
	"youtube_video_id" varchar(32) NOT NULL,
	"title" varchar(255) NOT NULL,
	"channel_title" varchar(255) NOT NULL,
	"description" text NOT NULL,
	"thumbnail_url" varchar(512) NOT NULL,
	"duration_seconds" integer,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"approved_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "playlists" (
	"id" uuid PRIMARY KEY NOT NULL,
	"household_id" uuid NOT NULL,
	"name" varchar(80) NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "ai_search_candidates_run_youtube_unique" ON "ai_search_candidates" USING btree ("ai_search_run_id","youtube_video_id");--> statement-breakpoint
CREATE UNIQUE INDEX "auth_sessions_token_hash_unique" ON "auth_sessions" USING btree ("token_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "parent_users_email_unique" ON "parent_users" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "passcode_unlock_sessions_token_hash_unique" ON "passcode_unlock_sessions" USING btree ("token_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "playback_sessions_household_unique" ON "playback_sessions" USING btree ("household_id");--> statement-breakpoint
CREATE UNIQUE INDEX "playlist_videos_playlist_youtube_unique" ON "playlist_videos" USING btree ("playlist_id","youtube_video_id");