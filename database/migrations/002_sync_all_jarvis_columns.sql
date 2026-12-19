-- ============================================================================
-- Migration 002: Safe, Idempotent Full Schema Column Sync for `jarvis_ai`
-- ============================================================================
-- - Inspects INFORMATION_SCHEMA.COLUMNS before adding any missing column.
-- - Preserves ALL existing records, CHAR(36) primary keys, and foreign keys.
-- - Does NOT drop, truncate, or recreate any tables.
-- - Safe to run multiple times in MySQL Workbench or via `npm run db:migrate`.
-- ============================================================================

USE jarvis_ai;

DROP PROCEDURE IF EXISTS jarvis_add_column_if_missing;

CREATE PROCEDURE jarvis_add_column_if_missing(
  IN p_table VARCHAR(64),
  IN p_column VARCHAR(64),
  IN p_definition TEXT
)
BEGIN
  DECLARE v_table_exists INT DEFAULT 0;
  DECLARE v_col_exists INT DEFAULT 0;

  SELECT COUNT(*) INTO v_table_exists
  FROM INFORMATION_SCHEMA.TABLES
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = p_table;

  IF v_table_exists > 0 THEN
    SELECT COUNT(*) INTO v_col_exists
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = p_table
      AND COLUMN_NAME = p_column;

    IF v_col_exists = 0 THEN
      SET @ddl = CONCAT('ALTER TABLE `', p_table, '` ADD COLUMN `', p_column, '` ', p_definition);
      PREPARE stmt FROM @ddl;
      EXECUTE stmt;
      DEALLOCATE PREPARE stmt;
    END IF;
  END IF;
END;

-- 1. users
CALL jarvis_add_column_if_missing('users', 'role', "ENUM('user', 'admin') NOT NULL DEFAULT 'user'");

-- 2. approved_websites (used by seedDefaults, commandProcessor, settingsService, dashboardService)
CALL jarvis_add_column_if_missing('approved_websites', 'site_key', "VARCHAR(80) NOT NULL DEFAULT ''");
CALL jarvis_add_column_if_missing('approved_websites', 'display_name', "VARCHAR(120) NOT NULL DEFAULT ''");
CALL jarvis_add_column_if_missing('approved_websites', 'url', "VARCHAR(500) NOT NULL DEFAULT ''");
CALL jarvis_add_column_if_missing('approved_websites', 'search_url_template', "VARCHAR(500) NULL");
CALL jarvis_add_column_if_missing('approved_websites', 'category', "ENUM('video', 'social', 'search', 'email', 'developer', 'ai', 'other') NOT NULL DEFAULT 'other'");
CALL jarvis_add_column_if_missing('approved_websites', 'is_enabled', "BOOLEAN NOT NULL DEFAULT TRUE");

-- 3. approved_applications (used by seedDefaults, commandProcessor, settingsService, dashboardService)
CALL jarvis_add_column_if_missing('approved_applications', 'app_key', "VARCHAR(80) NOT NULL DEFAULT ''");
CALL jarvis_add_column_if_missing('approved_applications', 'display_name', "VARCHAR(120) NOT NULL DEFAULT ''");
CALL jarvis_add_column_if_missing('approved_applications', 'executable_path', "VARCHAR(500) NOT NULL DEFAULT ''");
CALL jarvis_add_column_if_missing('approved_applications', 'launch_args', "VARCHAR(500) NULL");
CALL jarvis_add_column_if_missing('approved_applications', 'process_name', "VARCHAR(120) NULL");
CALL jarvis_add_column_if_missing('approved_applications', 'category', "ENUM('editor', 'utility', 'folder', 'browser', 'productivity') NOT NULL DEFAULT 'utility'");
CALL jarvis_add_column_if_missing('approved_applications', 'is_enabled', "BOOLEAN NOT NULL DEFAULT TRUE");
CALL jarvis_add_column_if_missing('approved_applications', 'requires_confirmation', "BOOLEAN NOT NULL DEFAULT FALSE");

-- 4. user_settings (used by seedDefaults, commandProcessor, settingsService)
CALL jarvis_add_column_if_missing('user_settings', 'assistant_name', "VARCHAR(64) NOT NULL DEFAULT 'JARVIS'");
CALL jarvis_add_column_if_missing('user_settings', 'ai_provider', "ENUM('local_rule_engine', 'openai', 'gemini') NOT NULL DEFAULT 'local_rule_engine'");
CALL jarvis_add_column_if_missing('user_settings', 'ai_model', "VARCHAR(100) NOT NULL DEFAULT 'gpt-4o-mini'");
CALL jarvis_add_column_if_missing('user_settings', 'voice_enabled', "BOOLEAN NOT NULL DEFAULT TRUE");
CALL jarvis_add_column_if_missing('user_settings', 'voice_rate', "DECIMAL(3,2) NOT NULL DEFAULT 1.00");
CALL jarvis_add_column_if_missing('user_settings', 'voice_pitch', "DECIMAL(3,2) NOT NULL DEFAULT 1.00");
CALL jarvis_add_column_if_missing('user_settings', 'voice_name', "VARCHAR(120) NULL");
CALL jarvis_add_column_if_missing('user_settings', 'language', "ENUM('en-US', 'te-IN', 'te-en') NOT NULL DEFAULT 'te-en'");
CALL jarvis_add_column_if_missing('user_settings', 'theme', "ENUM('jarvis-dark', 'cyan-core', 'obsidian') NOT NULL DEFAULT 'jarvis-dark'");
CALL jarvis_add_column_if_missing('user_settings', 'allow_browser_automation', "BOOLEAN NOT NULL DEFAULT TRUE");
CALL jarvis_add_column_if_missing('user_settings', 'allow_desktop_automation', "BOOLEAN NOT NULL DEFAULT TRUE");
CALL jarvis_add_column_if_missing('user_settings', 'require_confirmation_sensitive', "BOOLEAN NOT NULL DEFAULT TRUE");
CALL jarvis_add_column_if_missing('user_settings', 'allow_screen_capture', "BOOLEAN NOT NULL DEFAULT FALSE");

-- 5. conversations (used by chatService, commandProcessor)
CALL jarvis_add_column_if_missing('conversations', 'title', "VARCHAR(255) NOT NULL DEFAULT 'New Conversation'");
CALL jarvis_add_column_if_missing('conversations', 'language_mode', "ENUM('en-US', 'te-IN', 'te-en') NOT NULL DEFAULT 'te-en'");

-- 6. messages (used by chatService, commandProcessor)
CALL jarvis_add_column_if_missing('messages', 'input_mode', "ENUM('text', 'voice') NOT NULL DEFAULT 'text'");
CALL jarvis_add_column_if_missing('messages', 'intent_json', "JSON NULL");
CALL jarvis_add_column_if_missing('messages', 'execution_status', "VARCHAR(64) NULL");

-- 7. commands (used by commandProcessor, dashboardService)
CALL jarvis_add_column_if_missing('commands', 'conversation_id', "CHAR(36) NULL");
CALL jarvis_add_column_if_missing('commands', 'raw_command', "TEXT NOT NULL");
CALL jarvis_add_column_if_missing('commands', 'input_mode', "ENUM('text', 'voice') NOT NULL DEFAULT 'text'");
CALL jarvis_add_column_if_missing('commands', 'detected_language', "VARCHAR(32) NOT NULL DEFAULT 'en'");
CALL jarvis_add_column_if_missing('commands', 'intent', "VARCHAR(100) NOT NULL DEFAULT 'general_chat'");
CALL jarvis_add_column_if_missing('commands', 'action_type', "VARCHAR(100) NOT NULL DEFAULT 'chat_response'");
CALL jarvis_add_column_if_missing('commands', 'target', "VARCHAR(255) NULL");
CALL jarvis_add_column_if_missing('commands', 'parameters_json', "JSON NULL");
CALL jarvis_add_column_if_missing('commands', 'requires_confirmation', "BOOLEAN NOT NULL DEFAULT FALSE");
CALL jarvis_add_column_if_missing('commands', 'confirmation_status', "ENUM('not_required', 'pending', 'approved', 'rejected') NOT NULL DEFAULT 'not_required'");
CALL jarvis_add_column_if_missing('commands', 'status', "ENUM('pending', 'executing', 'success', 'failed', 'cancelled') NOT NULL DEFAULT 'pending'");
CALL jarvis_add_column_if_missing('commands', 'result_message', "TEXT NULL");
CALL jarvis_add_column_if_missing('commands', 'error_message', "TEXT NULL");
CALL jarvis_add_column_if_missing('commands', 'executed_by', "ENUM('backend', 'desktop_agent') NOT NULL DEFAULT 'backend'");
CALL jarvis_add_column_if_missing('commands', 'duration_ms', "INT UNSIGNED NULL");

-- 8. automation_logs (used by logService, dashboardService)
CALL jarvis_add_column_if_missing('automation_logs', 'command_id', "CHAR(36) NULL");
CALL jarvis_add_column_if_missing('automation_logs', 'level', "ENUM('info', 'warn', 'error', 'security') NOT NULL DEFAULT 'info'");
CALL jarvis_add_column_if_missing('automation_logs', 'source', "ENUM('backend', 'desktop_agent', 'browser', 'ai') NOT NULL DEFAULT 'backend'");
CALL jarvis_add_column_if_missing('automation_logs', 'metadata_json', "JSON NULL");

DROP PROCEDURE IF EXISTS jarvis_add_column_if_missing;
