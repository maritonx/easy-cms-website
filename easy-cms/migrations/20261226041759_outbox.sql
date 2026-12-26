-- Easy CMS migration 20261226041759_outbox (sqlite)
-- Generated from the config; review before deploying.
CREATE TABLE `ecms_outbox` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`event` text,
	`target` text,
	`global` integer,
	`doc_id` text,
	`before` text,
	`doc` text,
	`previous_doc` text,
	`user` text,
	`done` text,
	`attempts` real,
	`next_attempt_at` text,
	`state` text,
	`error` text
);

--> statement-breakpoint
CREATE INDEX `ecms_outbox_created_at_id_idx` ON `ecms_outbox` (`created_at`,`id`);
--> statement-breakpoint
CREATE INDEX `ecms_outbox_next_attempt_at_idx` ON `ecms_outbox` (`next_attempt_at`);
--> statement-breakpoint
CREATE INDEX `ecms_outbox_state_idx` ON `ecms_outbox` (`state`);
