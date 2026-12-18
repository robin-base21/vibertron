ALTER TABLE `events` ADD `coupon` text;--> statement-breakpoint
ALTER TABLE `events` ADD `fill_seat_text` text;--> statement-breakpoint
ALTER TABLE `events` ADD `fill_wait_text` text;--> statement-breakpoint
ALTER TABLE `signups` ADD `filled_at` integer;--> statement-breakpoint
ALTER TABLE `signups` ADD `coupon_used_at` integer;