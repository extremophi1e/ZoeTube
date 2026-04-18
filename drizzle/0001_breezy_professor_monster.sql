ALTER TABLE `households` ADD `child_name` varchar(80);--> statement-breakpoint
UPDATE `households`
INNER JOIN `parent_users` ON `parent_users`.`household_id` = `households`.`id`
SET `households`.`child_name` = `parent_users`.`name`;--> statement-breakpoint
ALTER TABLE `households` MODIFY `child_name` varchar(80) NOT NULL;--> statement-breakpoint
ALTER TABLE `parent_users` DROP COLUMN `name`;
