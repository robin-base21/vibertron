CREATE TABLE `reviews` (
	`event_id` text PRIMARY KEY NOT NULL,
	`body` text DEFAULT '' NOT NULL,
	`published_at` integer,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade
);
