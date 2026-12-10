-- Easy CMS migration 20261210100514_analytics_views (sqlite)
-- Generated from the config; review before deploying.
CREATE TABLE `ecms_analytics_views` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`key` text,
	`collection` text,
	`doc` text,
	`locale` text,
	`day` text,
	`views` real,
	`uniques` real,
	`seconds` real,
	`timed` real
);

--> statement-breakpoint
CREATE INDEX `ecms_analytics_views_created_at_idx` ON `ecms_analytics_views` (`created_at`);
--> statement-breakpoint
CREATE UNIQUE INDEX `ecms_analytics_views_key_unique` ON `ecms_analytics_views` (`key`);
--> statement-breakpoint
CREATE INDEX `ecms_analytics_views_collection_idx` ON `ecms_analytics_views` (`collection`);
--> statement-breakpoint
CREATE INDEX `ecms_analytics_views_doc_idx` ON `ecms_analytics_views` (`doc`);
--> statement-breakpoint
CREATE INDEX `ecms_analytics_views_day_idx` ON `ecms_analytics_views` (`day`);
--> statement-breakpoint
CREATE TABLE `ecms_analytics_visitors` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`key` text,
	`day` text,
	`last_at` text
);

--> statement-breakpoint
CREATE INDEX `ecms_analytics_visitors_created_at_idx` ON `ecms_analytics_visitors` (`created_at`);
--> statement-breakpoint
CREATE UNIQUE INDEX `ecms_analytics_visitors_key_unique` ON `ecms_analytics_visitors` (`key`);
--> statement-breakpoint
CREATE INDEX `ecms_analytics_visitors_day_idx` ON `ecms_analytics_visitors` (`day`);
--> statement-breakpoint
CREATE TABLE `ecms_analytics_salts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`day` text,
	`salt` text
);

--> statement-breakpoint
CREATE INDEX `ecms_analytics_salts_created_at_idx` ON `ecms_analytics_salts` (`created_at`);
--> statement-breakpoint
CREATE UNIQUE INDEX `ecms_analytics_salts_day_unique` ON `ecms_analytics_salts` (`day`);
--> statement-breakpoint
CREATE TABLE `ecms_analytics_audience_counts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`key` text,
	`collection` text,
	`locale` text,
	`day` text,
	`dimension` text,
	`value` text,
	`views` real,
	`uniques` real
);

--> statement-breakpoint
CREATE INDEX `ecms_analytics_audience_counts_created_at_idx` ON `ecms_analytics_audience_counts` (`created_at`);
--> statement-breakpoint
CREATE UNIQUE INDEX `ecms_analytics_audience_counts_key_unique` ON `ecms_analytics_audience_counts` (`key`);
--> statement-breakpoint
CREATE INDEX `ecms_analytics_audience_counts_collection_idx` ON `ecms_analytics_audience_counts` (`collection`);
--> statement-breakpoint
CREATE INDEX `ecms_analytics_audience_counts_day_idx` ON `ecms_analytics_audience_counts` (`day`);
--> statement-breakpoint
CREATE INDEX `ecms_analytics_audience_counts_dimension_idx` ON `ecms_analytics_audience_counts` (`dimension`);
--> statement-breakpoint
ALTER TABLE `ecms_posts` ADD `views` real;
--> statement-breakpoint
CREATE INDEX `ecms_posts_views_status_idx` ON `ecms_posts` (`views`,`status`);
