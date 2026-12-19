-- JARVIS Personal AI Voice & Desktop Automation Assistant
-- MySQL 8.0+ Schema (UUID CHAR(36) Primary & Foreign Keys)

CREATE DATABASE IF NOT EXISTS jarvis_ai
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE jarvis_ai;

-- 1. Users Table
CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(191) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Conversations Table
CREATE TABLE IF NOT EXISTS conversations (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  title VARCHAR(255) NOT NULL DEFAULT 'New Conversation',
  language_mode ENUM('en-US', 'te-IN', 'te-en') NOT NULL DEFAULT 'te-en',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_conversations_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_conversations_user_updated (user_id, updated_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Messages Table
CREATE TABLE IF NOT EXISTS messages (
  id CHAR(36) PRIMARY KEY,
  conversation_id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  role ENUM('user', 'assistant', 'system') NOT NULL,
  content TEXT NOT NULL,
  input_mode ENUM('text', 'voice') NOT NULL DEFAULT 'text',
  intent_json JSON NULL,
  execution_status VARCHAR(64) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_messages_conversation
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  CONSTRAINT fk_messages_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_messages_conversation_created (conversation_id, created_at ASC),
  INDEX idx_messages_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Commands Table
CREATE TABLE IF NOT EXISTS commands (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  conversation_id CHAR(36) NULL,
  raw_command TEXT NOT NULL,
  input_mode ENUM('text', 'voice') NOT NULL DEFAULT 'text',
  detected_language VARCHAR(32) NOT NULL DEFAULT 'en',
  intent VARCHAR(100) NOT NULL,
  action_type VARCHAR(100) NOT NULL,
  target VARCHAR(255) NULL,
  parameters_json JSON NULL,
  requires_confirmation BOOLEAN NOT NULL DEFAULT FALSE,
  confirmation_status ENUM('not_required', 'pending', 'approved', 'rejected') NOT NULL DEFAULT 'not_required',
  status ENUM('pending', 'executing', 'success', 'failed', 'cancelled') NOT NULL DEFAULT 'pending',
  result_message TEXT NULL,
  error_message TEXT NULL,
  executed_by ENUM('backend', 'desktop_agent') NOT NULL DEFAULT 'backend',
  duration_ms INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_commands_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_commands_conversation
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE SET NULL,
  INDEX idx_commands_user_created (user_id, created_at DESC),
  INDEX idx_commands_status (status),
  INDEX idx_commands_input_mode (user_id, input_mode)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Automation Logs Table
CREATE TABLE IF NOT EXISTS automation_logs (
  id CHAR(36) PRIMARY KEY,
  command_id CHAR(36) NULL,
  user_id CHAR(36) NOT NULL,
  level ENUM('info', 'warn', 'error', 'security') NOT NULL DEFAULT 'info',
  source ENUM('backend', 'desktop_agent', 'browser', 'ai') NOT NULL DEFAULT 'backend',
  message TEXT NOT NULL,
  metadata_json JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_logs_command
    FOREIGN KEY (command_id) REFERENCES commands(id) ON DELETE SET NULL,
  CONSTRAINT fk_logs_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_logs_user_created (user_id, created_at DESC),
  INDEX idx_logs_level (level)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. User Settings Table
CREATE TABLE IF NOT EXISTS user_settings (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL UNIQUE,
  assistant_name VARCHAR(64) NOT NULL DEFAULT 'JARVIS',
  ai_provider ENUM('local_rule_engine', 'openai', 'gemini') NOT NULL DEFAULT 'local_rule_engine',
  ai_model VARCHAR(100) NOT NULL DEFAULT 'gpt-4o-mini',
  voice_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  voice_rate DECIMAL(3,2) NOT NULL DEFAULT 1.00,
  voice_pitch DECIMAL(3,2) NOT NULL DEFAULT 1.00,
  voice_name VARCHAR(120) NULL,
  language ENUM('en-US', 'te-IN', 'te-en') NOT NULL DEFAULT 'te-en',
  theme ENUM('jarvis-dark', 'cyan-core', 'obsidian') NOT NULL DEFAULT 'jarvis-dark',
  allow_browser_automation BOOLEAN NOT NULL DEFAULT TRUE,
  allow_desktop_automation BOOLEAN NOT NULL DEFAULT TRUE,
  require_confirmation_sensitive BOOLEAN NOT NULL DEFAULT TRUE,
  allow_screen_capture BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_settings_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Approved Applications Table
CREATE TABLE IF NOT EXISTS approved_applications (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  app_key VARCHAR(80) NOT NULL,
  display_name VARCHAR(120) NOT NULL,
  executable_path VARCHAR(500) NOT NULL,
  launch_args VARCHAR(500) NULL,
  process_name VARCHAR(120) NULL,
  category ENUM('editor', 'utility', 'folder', 'browser', 'productivity') NOT NULL DEFAULT 'utility',
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  requires_confirmation BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_approved_apps_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uq_user_app_key (user_id, app_key),
  INDEX idx_approved_apps_user (user_id, is_enabled)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Approved Websites Table
CREATE TABLE IF NOT EXISTS approved_websites (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  site_key VARCHAR(80) NOT NULL,
  display_name VARCHAR(120) NOT NULL,
  url VARCHAR(500) NOT NULL,
  search_url_template VARCHAR(500) NULL,
  category ENUM('video', 'social', 'search', 'email', 'developer', 'ai', 'other') NOT NULL DEFAULT 'other',
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_approved_sites_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uq_user_site_key (user_id, site_key),
  INDEX idx_approved_sites_user (user_id, is_enabled)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
