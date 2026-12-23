-- Easy CMS migration 20261223115101_easy_cms_1_69 (sqlite)
-- Generated from the config; review before deploying.
ALTER TABLE `ecms_sessions` ADD `last_used_at` text;
--> statement-breakpoint
ALTER TABLE `ecms_sessions` ADD `confirmed_at` text;
--> statement-breakpoint
ALTER TABLE `ecms_sessions` ADD `user_agent` text;
