DROP INDEX "watch_playback_intervals_household_started_at_idx";--> statement-breakpoint
DROP INDEX "watch_sessions_household_started_at_idx";--> statement-breakpoint
CREATE INDEX "playlists_household_child_sort_order_idx" ON "playlists" USING btree ("household_id","child_id","sort_order");--> statement-breakpoint
CREATE INDEX "watch_playback_intervals_household_child_started_at_idx" ON "watch_playback_intervals" USING btree ("household_id","child_id","started_at");--> statement-breakpoint
CREATE INDEX "watch_sessions_household_child_started_at_idx" ON "watch_sessions" USING btree ("household_id","child_id","started_at");