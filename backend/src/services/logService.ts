import { randomUUID } from 'crypto';
import { pool } from '../database/connection';
import { buildSchemaAwareInsert } from '../database/tableSchema';

export type LogLevel = 'info' | 'warn' | 'error' | 'security';
export type LogSource = 'backend' | 'desktop_agent' | 'browser' | 'ai';

export async function recordAutomationLog(params: {
  userId: string;
  commandId?: string | null;
  level: LogLevel;
  source: LogSource;
  message: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const ins = await buildSchemaAwareInsert('automation_logs', {
      id: randomUUID(),
      command_id: params.commandId ?? null,
      user_id: params.userId,
      level: params.level,
      source: params.source,
      message: params.message,
      metadata_json: params.metadata ? JSON.stringify(params.metadata) : null,
    });
    await pool.execute(ins.sql, ins.values);
  } catch (err) {
    console.error('[LogService] Failed to persist automation log:', err);
  }
}
