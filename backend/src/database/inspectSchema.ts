import mysql from 'mysql2/promise';
import { env, validateDatabaseEnv } from '../config/env';

const EXPECTED_COLUMNS: Record<string, string[]> = {
  users: ['id', 'name', 'email', 'password_hash', 'role', 'created_at', 'updated_at'],
  conversations: ['id', 'user_id', 'title', 'language_mode', 'created_at', 'updated_at'],
  messages: ['id', 'conversation_id', 'role', 'content', 'input_mode', 'intent_json', 'execution_status', 'created_at'],
  commands: [
    'id',
    'user_id',
    'conversation_id',
    'raw_command',
    'input_mode',
    'detected_language',
    'intent',
    'action_type',
    'target',
    'parameters_json',
    'requires_confirmation',
    'confirmation_status',
    'status',
    'result_message',
    'error_message',
    'executed_by',
    'duration_ms',
    'created_at',
    'updated_at',
  ],
  automation_logs: ['id', 'command_id', 'user_id', 'level', 'source', 'message', 'metadata_json', 'created_at'],
  user_settings: [
    'id',
    'user_id',
    'assistant_name',
    'ai_provider',
    'ai_model',
    'voice_enabled',
    'voice_rate',
    'voice_pitch',
    'voice_name',
    'language',
    'theme',
    'allow_browser_automation',
    'allow_desktop_automation',
    'require_confirmation_sensitive',
    'allow_screen_capture',
  ],
  approved_websites: ['id', 'user_id', 'site_key', 'display_name', 'url', 'search_url_template', 'category', 'is_enabled'],
  approved_applications: [
    'id',
    'user_id',
    'app_key',
    'display_name',
    'executable_path',
    'launch_args',
    'process_name',
    'category',
    'is_enabled',
    'requires_confirmation',
  ],
};

async function inspectSchema() {
  validateDatabaseEnv();
  const conn = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.name,
  });

  try {
    const [rows] = await conn.query<mysql.RowDataPacket[]>(
      `SELECT TABLE_NAME AS tbl, COLUMN_NAME AS col, COLUMN_TYPE AS col_type
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
       ORDER BY TABLE_NAME, ORDINAL_POSITION`
    );

    const actual = new Map<string, Map<string, string>>();
    for (const r of rows) {
      const tbl = String(r.tbl).toLowerCase();
      if (!actual.has(tbl)) actual.set(tbl, new Map());
      actual.get(tbl)!.set(String(r.col).toLowerCase(), String(r.col_type));
    }

    let missingCount = 0;
    for (const [tbl, expectedCols] of Object.entries(EXPECTED_COLUMNS)) {
      const cols = actual.get(tbl);
      if (!cols) {
        console.log(`[MISSING TABLE] ${tbl}`);
        missingCount += expectedCols.length;
        continue;
      }
      const missing = expectedCols.filter((c) => !cols.has(c));
      if (missing.length === 0) {
        console.log(`[OK] ${tbl} (${cols.size} columns)`);
      } else {
        missingCount += missing.length;
        console.log(`[DRIFT] ${tbl} is missing columns: ${missing.join(', ')}`);
      }
    }

    if (missingCount > 0) {
      console.log(`\nRun "npm run db:migrate" to safely add missing columns without dropping any tables.`);
    } else {
      console.log(`\nAll 8 JARVIS tables match expected backend columns.`);
    }
  } finally {
    await conn.end();
  }
}

inspectSchema().catch((err) => {
  console.error('[DB Inspect] Error:', err.message);
  process.exit(1);
});
