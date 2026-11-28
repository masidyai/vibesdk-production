CREATE TABLE `wallets` (
	`user_id` text PRIMARY KEY NOT NULL,
	`balance_micro_usd` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT CURRENT_TIMESTAMP,
	`updated_at` integer DEFAULT CURRENT_TIMESTAMP,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `wallet_transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`type` text NOT NULL,
	`amount_micro_usd` integer NOT NULL,
	`ai_cost_micro_usd` integer DEFAULT 0 NOT NULL,
	`model_id` text,
	`app_id` text,
	`source_key` text NOT NULL,
	`created_at` integer DEFAULT CURRENT_TIMESTAMP,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `wallet_transactions_source_key_idx` ON `wallet_transactions` (`source_key`);
--> statement-breakpoint
CREATE INDEX `wallet_transactions_user_created_idx` ON `wallet_transactions` (`user_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `wallet_transactions_app_idx` ON `wallet_transactions` (`app_id`);
