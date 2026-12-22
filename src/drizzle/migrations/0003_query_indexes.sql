CREATE INDEX "idx_attendance_session" ON "attendance" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "idx_attendance_date" ON "attendance" USING btree ("date");--> statement-breakpoint
CREATE INDEX "idx_match_player_stats_player" ON "match_player_stats" USING btree ("player_id");--> statement-breakpoint
CREATE INDEX "idx_match_home_team_date" ON "match" USING btree ("home_team","date");--> statement-breakpoint
CREATE INDEX "idx_test_result_date" ON "test_result" USING btree ("date");--> statement-breakpoint
CREATE INDEX "idx_test_result_player_type_date" ON "test_result" USING btree ("player_id","type_id","date");--> statement-breakpoint
CREATE INDEX "idx_training_session_team_date" ON "training_session" USING btree ("team_id","date");