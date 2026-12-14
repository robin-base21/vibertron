ALTER TABLE `events` ADD `bring` text;--> statement-breakpoint
ALTER TABLE `events` ADD `day_before_mail` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `signups` ADD `checkin_code` text;--> statement-breakpoint
ALTER TABLE `signups` ADD `checked_in_at` integer;--> statement-breakpoint
CREATE UNIQUE INDEX `signups_checkin_code_idx` ON `signups` (`checkin_code`);