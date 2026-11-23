CREATE TABLE `design_asset_tags` (
	`asset_id` text NOT NULL,
	`facet` text NOT NULL,
	`value` text NOT NULL,
	PRIMARY KEY(`asset_id`, `facet`, `value`),
	FOREIGN KEY (`asset_id`) REFERENCES `design_assets`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `design_asset_tags_facet_value_idx` ON `design_asset_tags` (`facet`,`value`);--> statement-breakpoint
CREATE TABLE `design_asset_versions` (
	`asset_id` text NOT NULL,
	`version` text NOT NULL,
	`manifest_json` text NOT NULL,
	`created_at` integer DEFAULT CURRENT_TIMESTAMP,
	PRIMARY KEY(`asset_id`, `version`),
	FOREIGN KEY (`asset_id`) REFERENCES `design_assets`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `design_asset_versions_version_idx` ON `design_asset_versions` (`version`);--> statement-breakpoint
CREATE TABLE `design_assets` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`description` text NOT NULL,
	`status` text NOT NULL,
	`latest_version` text NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	`preview_url` text,
	`spec_fields` text DEFAULT '[]' NOT NULL,
	`created_at` integer DEFAULT CURRENT_TIMESTAMP,
	`updated_at` integer DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE UNIQUE INDEX `design_assets_slug_idx` ON `design_assets` (`slug`);--> statement-breakpoint
CREATE INDEX `design_assets_status_kind_idx` ON `design_assets` (`status`,`kind`);--> statement-breakpoint
CREATE INDEX `design_assets_name_idx` ON `design_assets` (`name`);--> statement-breakpoint
CREATE TABLE `generation_assets` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`app_id` text NOT NULL,
	`asset_id` text NOT NULL,
	`version` text NOT NULL,
	`applied_at` integer DEFAULT CURRENT_TIMESTAMP,
	FOREIGN KEY (`app_id`) REFERENCES `apps`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`asset_id`) REFERENCES `design_assets`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`asset_id`,`version`) REFERENCES `design_asset_versions`(`asset_id`,`version`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `generation_assets_app_idx` ON `generation_assets` (`app_id`,`applied_at`);--> statement-breakpoint
CREATE INDEX `generation_assets_asset_version_idx` ON `generation_assets` (`asset_id`,`version`);