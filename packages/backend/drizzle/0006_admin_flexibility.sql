ALTER TABLE `events` ADD `paused_at` integer;--> statement-breakpoint
ALTER TABLE `events` ADD `group_auto_close` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `participants` ADD `skips_group_vote` integer DEFAULT false NOT NULL;