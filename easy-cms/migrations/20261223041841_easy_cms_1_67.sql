-- Easy CMS migration 20261223041841_easy_cms_1_67 (sqlite)
-- Generated from the config; review before deploying.
CREATE TABLE `ecms_user_totp` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`user` integer,
	`secret` text,
	`last_step` real,
	`recovery_salt` text,
	`recovery_codes` text,
	`last_used_at` text,
	`revision` real
);

--> statement-breakpoint
CREATE INDEX `ecms_user_totp_created_at_id_idx` ON `ecms_user_totp` (`created_at`,`id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `ecms_user_totp_user_unique` ON `ecms_user_totp` (`user`);
