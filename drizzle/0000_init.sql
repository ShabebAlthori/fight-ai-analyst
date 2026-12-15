CREATE TABLE "ai_analyses" (
	"id" serial PRIMARY KEY NOT NULL,
	"fight_id" integer,
	"fighter_a_id" integer NOT NULL,
	"fighter_b_id" integer NOT NULL,
	"locale" text NOT NULL,
	"model" text NOT NULL,
	"input_hash" text NOT NULL,
	"output" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "data_sources" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"homepage" text NOT NULL,
	"kind" text NOT NULL,
	"is_official" boolean DEFAULT false NOT NULL,
	"license_note" text,
	"last_attempt_at" timestamp with time zone,
	"last_success_at" timestamp with time zone,
	"last_error" text
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" serial PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"external_id" text NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"short_name" text,
	"search_text" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"status" text NOT NULL,
	"venue_id" integer,
	"poster_url" text,
	"broadcast" text,
	"source_url" text,
	"detail_level" text DEFAULT 'basic' NOT NULL,
	"source_updated_at" timestamp with time zone,
	"last_synced_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "favorites" (
	"user_id" uuid NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "favorites_user_id_entity_type_entity_id_pk" PRIMARY KEY("user_id","entity_type","entity_id")
);
--> statement-breakpoint
CREATE TABLE "fight_results" (
	"fight_id" integer PRIMARY KEY NOT NULL,
	"outcome" text NOT NULL,
	"winner_id" integer,
	"loser_id" integer,
	"method" text NOT NULL,
	"method_detail" text,
	"round" integer,
	"time" text,
	"scorecards" jsonb,
	"is_official" boolean DEFAULT true NOT NULL,
	"source" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fight_statistics" (
	"id" serial PRIMARY KEY NOT NULL,
	"fight_id" integer NOT NULL,
	"fighter_id" integer NOT NULL,
	"knockdowns" integer,
	"sig_strikes_landed" integer,
	"sig_strikes_attempted" integer,
	"total_strikes_landed" integer,
	"total_strikes_attempted" integer,
	"head_landed" integer,
	"head_attempted" integer,
	"body_landed" integer,
	"body_attempted" integer,
	"leg_landed" integer,
	"leg_attempted" integer,
	"takedowns_landed" integer,
	"takedowns_attempted" integer,
	"submission_attempts" integer,
	"control_seconds" integer,
	"source" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fighter_history" (
	"id" serial PRIMARY KEY NOT NULL,
	"fighter_id" integer NOT NULL,
	"external_fight_id" text NOT NULL,
	"event_external_id" text,
	"event_name" text NOT NULL,
	"league" text,
	"date" timestamp with time zone NOT NULL,
	"result" text,
	"opponent_external_id" text,
	"opponent_name" text,
	"method" text,
	"method_detail" text,
	"round" integer,
	"time" text,
	"title_fight" boolean
);
--> statement-breakpoint
CREATE TABLE "fighter_records" (
	"fighter_id" integer PRIMARY KEY NOT NULL,
	"wins" integer NOT NULL,
	"losses" integer NOT NULL,
	"draws" integer DEFAULT 0 NOT NULL,
	"no_contests" integer,
	"ko_tko_wins" integer,
	"submission_wins" integer,
	"decision_wins" integer,
	"ko_tko_losses" integer,
	"submission_losses" integer,
	"source" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fighter_stats" (
	"fighter_id" integer PRIMARY KEY NOT NULL,
	"sig_strikes_landed_per_min" real,
	"sig_strike_accuracy" real,
	"sig_strikes_absorbed_per_min" real,
	"sig_strike_defense" real,
	"takedown_avg" real,
	"takedown_accuracy" real,
	"takedown_defense" real,
	"submission_avg" real,
	"ko_percentage" real,
	"decision_percentage" real,
	"source" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fighters" (
	"id" serial PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"external_id" text NOT NULL,
	"slug" text NOT NULL,
	"full_name" text NOT NULL,
	"first_name" text,
	"last_name" text,
	"nickname" text,
	"search_name" text NOT NULL,
	"country" text,
	"country_code" text,
	"flag_url" text,
	"headshot_url" text,
	"body_image_url" text,
	"birth_date" date,
	"height_in" real,
	"reach_in" real,
	"weight_lbs" real,
	"stance" text,
	"weight_division_id" text,
	"gender" text,
	"association" text,
	"fighting_style" text,
	"active" boolean,
	"source_url" text,
	"profile_synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fights" (
	"id" serial PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"external_id" text NOT NULL,
	"event_id" integer NOT NULL,
	"weight_division_id" text,
	"weight_class_label" text,
	"card_segment" text,
	"bout_order" integer,
	"is_main_event" boolean DEFAULT false NOT NULL,
	"is_title_fight" boolean DEFAULT false NOT NULL,
	"scheduled_rounds" integer,
	"status" text NOT NULL,
	"confirmation" text DEFAULT 'listed' NOT NULL,
	"fighter_a_id" integer,
	"fighter_b_id" integer,
	"fighter_a_record" text,
	"fighter_b_record" text,
	"scheduled_at" timestamp with time zone,
	"note" text,
	"live_round" integer,
	"live_clock" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "news_articles" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" text NOT NULL,
	"external_id" text,
	"url" text NOT NULL,
	"headline" text NOT NULL,
	"summary" text,
	"image_url" text,
	"author" text,
	"published_at" timestamp with time zone NOT NULL,
	"category" text NOT NULL,
	"confirmation" text NOT NULL,
	"language" text DEFAULT 'en' NOT NULL,
	"search_text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "news_events" (
	"article_id" integer NOT NULL,
	"event_id" integer NOT NULL,
	CONSTRAINT "news_events_article_id_event_id_pk" PRIMARY KEY("article_id","event_id")
);
--> statement-breakpoint
CREATE TABLE "news_fighters" (
	"article_id" integer NOT NULL,
	"fighter_id" integer NOT NULL,
	CONSTRAINT "news_fighters_article_id_fighter_id_pk" PRIMARY KEY("article_id","fighter_id")
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"type" text NOT NULL,
	"dedupe_key" text NOT NULL,
	"params" jsonb NOT NULL,
	"href" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "ranking_snapshots" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" text NOT NULL,
	"released_on" date,
	"release_note" text,
	"content_hash" text NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rankings" (
	"id" serial PRIMARY KEY NOT NULL,
	"snapshot_id" integer NOT NULL,
	"division_key" text NOT NULL,
	"rank" integer NOT NULL,
	"is_champion" boolean DEFAULT false NOT NULL,
	"is_interim_champion" boolean DEFAULT false NOT NULL,
	"fighter_name" text NOT NULL,
	"fighter_id" integer,
	"record" text,
	"movement" text,
	"movement_by" integer,
	"previous_rank" integer,
	"country_name" text,
	"division_label" text
);
--> statement-breakpoint
CREATE TABLE "recently_viewed" (
	"user_id" uuid NOT NULL,
	"fighter_id" integer NOT NULL,
	"viewed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recently_viewed_user_id_fighter_id_pk" PRIMARY KEY("user_id","fighter_id")
);
--> statement-breakpoint
CREATE TABLE "sync_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" text NOT NULL,
	"job" text NOT NULL,
	"status" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"items_upserted" integer DEFAULT 0 NOT NULL,
	"message" text
);
--> statement-breakpoint
CREATE TABLE "user_preferences" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"locale" text DEFAULT 'en' NOT NULL,
	"time_zone" text DEFAULT 'Asia/Riyadh' NOT NULL,
	"favorite_divisions" text[] DEFAULT '{}'::text[] NOT NULL,
	"notify_event_reminders" boolean DEFAULT false NOT NULL,
	"notify_favorite_fighter_bookings" boolean DEFAULT false NOT NULL,
	"notify_cancellations" boolean DEFAULT false NOT NULL,
	"notify_results" boolean DEFAULT false NOT NULL,
	"notify_announcements" boolean DEFAULT false NOT NULL,
	"browser_notifications" boolean DEFAULT false NOT NULL,
	"reminder_lead_hours" integer DEFAULT 24 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"auth_user_id" text,
	"email" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "venues" (
	"id" serial PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"external_id" text NOT NULL,
	"name" text NOT NULL,
	"city" text,
	"state" text,
	"country" text
);
--> statement-breakpoint
CREATE TABLE "video_fighters" (
	"video_id" integer NOT NULL,
	"fighter_id" integer NOT NULL,
	CONSTRAINT "video_fighters_video_id_fighter_id_pk" PRIMARY KEY("video_id","fighter_id")
);
--> statement-breakpoint
CREATE TABLE "videos" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" text NOT NULL,
	"provider" text NOT NULL,
	"external_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"thumbnail_url" text,
	"url" text NOT NULL,
	"embed_url" text,
	"channel_name" text,
	"is_official" boolean DEFAULT false NOT NULL,
	"category" text NOT NULL,
	"published_at" timestamp with time zone NOT NULL,
	"duration_seconds" integer,
	"event_id" integer,
	"search_text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "watchlist" (
	"user_id" uuid NOT NULL,
	"fight_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "watchlist_user_id_fight_id_pk" PRIMARY KEY("user_id","fight_id")
);
--> statement-breakpoint
CREATE TABLE "weight_divisions" (
	"id" text PRIMARY KEY NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"limit_lbs" integer,
	"gender" text NOT NULL,
	"sort_order" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_analyses" ADD CONSTRAINT "ai_analyses_fight_id_fights_id_fk" FOREIGN KEY ("fight_id") REFERENCES "public"."fights"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_venue_id_venues_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fight_results" ADD CONSTRAINT "fight_results_fight_id_fights_id_fk" FOREIGN KEY ("fight_id") REFERENCES "public"."fights"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fight_results" ADD CONSTRAINT "fight_results_winner_id_fighters_id_fk" FOREIGN KEY ("winner_id") REFERENCES "public"."fighters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fight_results" ADD CONSTRAINT "fight_results_loser_id_fighters_id_fk" FOREIGN KEY ("loser_id") REFERENCES "public"."fighters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fight_statistics" ADD CONSTRAINT "fight_statistics_fight_id_fights_id_fk" FOREIGN KEY ("fight_id") REFERENCES "public"."fights"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fight_statistics" ADD CONSTRAINT "fight_statistics_fighter_id_fighters_id_fk" FOREIGN KEY ("fighter_id") REFERENCES "public"."fighters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fighter_history" ADD CONSTRAINT "fighter_history_fighter_id_fighters_id_fk" FOREIGN KEY ("fighter_id") REFERENCES "public"."fighters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fighter_records" ADD CONSTRAINT "fighter_records_fighter_id_fighters_id_fk" FOREIGN KEY ("fighter_id") REFERENCES "public"."fighters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fighter_stats" ADD CONSTRAINT "fighter_stats_fighter_id_fighters_id_fk" FOREIGN KEY ("fighter_id") REFERENCES "public"."fighters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fighters" ADD CONSTRAINT "fighters_weight_division_id_weight_divisions_id_fk" FOREIGN KEY ("weight_division_id") REFERENCES "public"."weight_divisions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fights" ADD CONSTRAINT "fights_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fights" ADD CONSTRAINT "fights_weight_division_id_weight_divisions_id_fk" FOREIGN KEY ("weight_division_id") REFERENCES "public"."weight_divisions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fights" ADD CONSTRAINT "fights_fighter_a_id_fighters_id_fk" FOREIGN KEY ("fighter_a_id") REFERENCES "public"."fighters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fights" ADD CONSTRAINT "fights_fighter_b_id_fighters_id_fk" FOREIGN KEY ("fighter_b_id") REFERENCES "public"."fighters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_articles" ADD CONSTRAINT "news_articles_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_events" ADD CONSTRAINT "news_events_article_id_news_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."news_articles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_events" ADD CONSTRAINT "news_events_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_fighters" ADD CONSTRAINT "news_fighters_article_id_news_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."news_articles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_fighters" ADD CONSTRAINT "news_fighters_fighter_id_fighters_id_fk" FOREIGN KEY ("fighter_id") REFERENCES "public"."fighters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ranking_snapshots" ADD CONSTRAINT "ranking_snapshots_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rankings" ADD CONSTRAINT "rankings_snapshot_id_ranking_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."ranking_snapshots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rankings" ADD CONSTRAINT "rankings_fighter_id_fighters_id_fk" FOREIGN KEY ("fighter_id") REFERENCES "public"."fighters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recently_viewed" ADD CONSTRAINT "recently_viewed_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recently_viewed" ADD CONSTRAINT "recently_viewed_fighter_id_fighters_id_fk" FOREIGN KEY ("fighter_id") REFERENCES "public"."fighters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_logs" ADD CONSTRAINT "sync_logs_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_fighters" ADD CONSTRAINT "video_fighters_video_id_videos_id_fk" FOREIGN KEY ("video_id") REFERENCES "public"."videos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_fighters" ADD CONSTRAINT "video_fighters_fighter_id_fighters_id_fk" FOREIGN KEY ("fighter_id") REFERENCES "public"."fighters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "videos" ADD CONSTRAINT "videos_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "videos" ADD CONSTRAINT "videos_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watchlist" ADD CONSTRAINT "watchlist_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watchlist" ADD CONSTRAINT "watchlist_fight_id_fights_id_fk" FOREIGN KEY ("fight_id") REFERENCES "public"."fights"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ai_analyses_hash_uq" ON "ai_analyses" USING btree ("input_hash","locale","model");--> statement-breakpoint
CREATE UNIQUE INDEX "events_source_ext_uq" ON "events" USING btree ("source","external_id");--> statement-breakpoint
CREATE UNIQUE INDEX "events_slug_uq" ON "events" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "events_starts_at_idx" ON "events" USING btree ("starts_at");--> statement-breakpoint
CREATE INDEX "events_status_idx" ON "events" USING btree ("status");--> statement-breakpoint
CREATE INDEX "fight_results_method_idx" ON "fight_results" USING btree ("method");--> statement-breakpoint
CREATE INDEX "fight_results_winner_idx" ON "fight_results" USING btree ("winner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fight_statistics_uq" ON "fight_statistics" USING btree ("fight_id","fighter_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fighter_history_uq" ON "fighter_history" USING btree ("fighter_id","external_fight_id");--> statement-breakpoint
CREATE INDEX "fighter_history_date_idx" ON "fighter_history" USING btree ("fighter_id","date");--> statement-breakpoint
CREATE UNIQUE INDEX "fighters_source_ext_uq" ON "fighters" USING btree ("source","external_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fighters_slug_uq" ON "fighters" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "fighters_search_idx" ON "fighters" USING btree ("search_name");--> statement-breakpoint
CREATE INDEX "fighters_division_idx" ON "fighters" USING btree ("weight_division_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fights_source_ext_uq" ON "fights" USING btree ("source","external_id");--> statement-breakpoint
CREATE INDEX "fights_event_idx" ON "fights" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "fights_fighter_a_idx" ON "fights" USING btree ("fighter_a_id");--> statement-breakpoint
CREATE INDEX "fights_fighter_b_idx" ON "fights" USING btree ("fighter_b_id");--> statement-breakpoint
CREATE INDEX "fights_division_idx" ON "fights" USING btree ("weight_division_id");--> statement-breakpoint
CREATE UNIQUE INDEX "news_url_uq" ON "news_articles" USING btree ("url");--> statement-breakpoint
CREATE INDEX "news_published_idx" ON "news_articles" USING btree ("published_at");--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_dedupe_uq" ON "notifications" USING btree ("user_id","dedupe_key");--> statement-breakpoint
CREATE INDEX "notifications_user_idx" ON "notifications" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ranking_snapshots_hash_uq" ON "ranking_snapshots" USING btree ("source_id","content_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "rankings_snapshot_div_rank_uq" ON "rankings" USING btree ("snapshot_id","division_key","rank","fighter_name");--> statement-breakpoint
CREATE INDEX "rankings_fighter_idx" ON "rankings" USING btree ("fighter_id");--> statement-breakpoint
CREATE INDEX "sync_logs_job_idx" ON "sync_logs" USING btree ("job","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "users_auth_uq" ON "users" USING btree ("auth_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "venues_source_ext_uq" ON "venues" USING btree ("source","external_id");--> statement-breakpoint
CREATE UNIQUE INDEX "videos_provider_ext_uq" ON "videos" USING btree ("provider","external_id");--> statement-breakpoint
CREATE INDEX "videos_published_idx" ON "videos" USING btree ("published_at");--> statement-breakpoint
CREATE INDEX "videos_category_idx" ON "videos" USING btree ("category");