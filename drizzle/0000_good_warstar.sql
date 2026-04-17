CREATE TABLE `ai_search_candidates` (
	`id` char(36) NOT NULL,
	`ai_search_run_id` char(36) NOT NULL,
	`youtube_video_id` varchar(32) NOT NULL,
	`title` varchar(255) NOT NULL,
	`channel_title` varchar(255) NOT NULL,
	`description` text NOT NULL,
	`thumbnail_url` varchar(512) NOT NULL,
	`duration_seconds` int,
	`model_score` double NOT NULL DEFAULT 0,
	`reason` text NOT NULL,
	`rank_order` int NOT NULL,
	`made_for_kids` boolean NOT NULL DEFAULT false,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `ai_search_candidates_id` PRIMARY KEY(`id`),
	CONSTRAINT `ai_search_candidates_run_youtube_unique` UNIQUE(`ai_search_run_id`,`youtube_video_id`)
);
--> statement-breakpoint
CREATE TABLE `ai_search_runs` (
	`id` char(36) NOT NULL,
	`household_id` char(36) NOT NULL,
	`query` varchar(120) NOT NULL,
	`status` varchar(32) NOT NULL DEFAULT 'pending',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`completed_at` timestamp,
	CONSTRAINT `ai_search_runs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `auth_sessions` (
	`id` char(36) NOT NULL,
	`parent_user_id` char(36) NOT NULL,
	`token_hash` varchar(128) NOT NULL,
	`expires_at` timestamp NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `auth_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `auth_sessions_token_hash_unique` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `households` (
	`id` char(36) NOT NULL,
	`name` varchar(80) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `households_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `parent_users` (
	`id` char(36) NOT NULL,
	`household_id` char(36) NOT NULL,
	`name` varchar(80) NOT NULL,
	`email` varchar(191) NOT NULL,
	`password_hash` varchar(255) NOT NULL,
	`passcode_hash` varchar(255) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `parent_users_id` PRIMARY KEY(`id`),
	CONSTRAINT `parent_users_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `passcode_unlock_sessions` (
	`id` char(36) NOT NULL,
	`parent_user_id` char(36) NOT NULL,
	`token_hash` varchar(128) NOT NULL,
	`expires_at` timestamp NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `passcode_unlock_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `passcode_unlock_sessions_token_hash_unique` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `playback_sessions` (
	`id` char(36) NOT NULL,
	`household_id` char(36) NOT NULL,
	`playlist_id` char(36) NOT NULL,
	`current_video_id` char(36) NOT NULL,
	`current_index` int NOT NULL DEFAULT 0,
	`started_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `playback_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `playback_sessions_household_unique` UNIQUE(`household_id`)
);
--> statement-breakpoint
CREATE TABLE `playlist_videos` (
	`id` char(36) NOT NULL,
	`playlist_id` char(36) NOT NULL,
	`youtube_video_id` varchar(32) NOT NULL,
	`title` varchar(255) NOT NULL,
	`channel_title` varchar(255) NOT NULL,
	`description` text NOT NULL,
	`thumbnail_url` varchar(512) NOT NULL,
	`duration_seconds` int,
	`sort_order` int NOT NULL DEFAULT 0,
	`approved_at` timestamp NOT NULL DEFAULT (now()),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `playlist_videos_id` PRIMARY KEY(`id`),
	CONSTRAINT `playlist_videos_playlist_youtube_unique` UNIQUE(`playlist_id`,`youtube_video_id`)
);
--> statement-breakpoint
CREATE TABLE `playlists` (
	`id` char(36) NOT NULL,
	`household_id` char(36) NOT NULL,
	`name` varchar(80) NOT NULL,
	`sort_order` int NOT NULL DEFAULT 0,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `playlists_id` PRIMARY KEY(`id`)
);
