ALTER TABLE `sponsors` ADD `slug` text;--> statement-breakpoint
CREATE UNIQUE INDEX `sponsors_slug_unique` ON `sponsors` (`slug`);