-- Easy CMS migration 20261226060826_task_queue (sqlite)
-- Generated from the config; review before deploying.
CREATE TABLE `ecms_task_queue` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`name` text,
	`payload` text,
	`status` text,
	`attempts` real,
	`run_at` text,
	`idempotency_key` text,
	`error` text,
	`finished_at` text
);

--> statement-breakpoint
CREATE INDEX `ecms_task_queue_created_at_id_idx` ON `ecms_task_queue` (`created_at`,`id`);
--> statement-breakpoint
CREATE INDEX `ecms_task_queue_name_idx` ON `ecms_task_queue` (`name`);
--> statement-breakpoint
CREATE INDEX `ecms_task_queue_status_idx` ON `ecms_task_queue` (`status`);
--> statement-breakpoint
CREATE INDEX `ecms_task_queue_run_at_idx` ON `ecms_task_queue` (`run_at`);
--> statement-breakpoint
CREATE INDEX `ecms_task_queue_idempotency_key_idx` ON `ecms_task_queue` (`idempotency_key`);
--> statement-breakpoint
CREATE INDEX `ecms_task_queue_finished_at_idx` ON `ecms_task_queue` (`finished_at`);
