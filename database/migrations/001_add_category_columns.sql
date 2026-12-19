-- Safe, idempotent migration: Add `category` column to `approved_websites` and `approved_applications`
-- Preserves all existing records, CHAR(36) primary keys, and foreign keys.
-- Does NOT drop or recreate any tables.

USE jarvis_ai;

-- 1. Add `category` to `approved_websites` if it does not already exist
SET @has_websites_category := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'approved_websites'
    AND COLUMN_NAME = 'category'
);

SET @sql_websites_category := IF(
  @has_websites_category = 0,
  "ALTER TABLE approved_websites ADD COLUMN category ENUM('video', 'social', 'search', 'email', 'developer', 'ai', 'other') NOT NULL DEFAULT 'other'",
  'SELECT "approved_websites.category already exists" AS migration_status'
);

PREPARE stmt_websites FROM @sql_websites_category;
EXECUTE stmt_websites;
DEALLOCATE PREPARE stmt_websites;

-- 2. Add `category` to `approved_applications` if it does not already exist
SET @has_apps_category := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'approved_applications'
    AND COLUMN_NAME = 'category'
);

SET @sql_apps_category := IF(
  @has_apps_category = 0,
  "ALTER TABLE approved_applications ADD COLUMN category ENUM('editor', 'utility', 'folder', 'browser', 'productivity') NOT NULL DEFAULT 'utility'",
  'SELECT "approved_applications.category already exists" AS migration_status'
);

PREPARE stmt_apps FROM @sql_apps_category;
EXECUTE stmt_apps;
DEALLOCATE PREPARE stmt_apps;
