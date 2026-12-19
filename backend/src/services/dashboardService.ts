import { RowDataPacket } from 'mysql2/promise';
import { pool, testDatabaseConnection } from '../database/connection';
import { agentBridge } from '../automation/agentBridge';
import { getAiServiceStatus } from '../ai/llmService';

export async function getDashboardOverview(userId: string) {
  const [commandRows] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM commands WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`,
    [userId]
  );

  const [siteRows] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM approved_websites WHERE user_id = ?`,
    [userId]
  );

  const [appRows] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM approved_applications WHERE user_id = ?`,
    [userId]
  );

  const totalCommands = commandRows.length;
  const successfulCommands = commandRows.filter((c) => c.status === 'success').length;
  const failedCommands = commandRows.filter((c) => c.status === 'failed').length;
  const pendingCommands = commandRows.filter((c) => c.status === 'pending').length;
  const voiceCommands = commandRows.filter((c) => c.input_mode === 'voice').length;

  const enabledWebsites = siteRows.filter((s) =>
    s.is_enabled !== undefined ? Boolean(s.is_enabled) : s.enabled !== undefined ? Boolean(s.enabled) : true
  ).length;

  const enabledApplications = appRows.filter((a) =>
    a.is_enabled !== undefined ? Boolean(a.is_enabled) : a.enabled !== undefined ? Boolean(a.enabled) : true
  ).length;

  const recentActivities = commandRows.slice(0, 15).map((c) => ({
    id: c.id,
    raw_command: c.raw_command || '',
    input_mode: c.input_mode || 'text',
    detected_language: c.detected_language || 'en',
    intent: c.intent || 'general_chat',
    action_type: c.action_type || c.tool_name || 'chat_response',
    target: c.target ?? null,
    status: c.status || 'success',
    result_message: c.result_message ?? null,
    executed_by: c.executed_by || 'backend',
    duration_ms: c.duration_ms ?? null,
    created_at: c.created_at,
  }));

  const voiceHistory = commandRows
    .filter((c) => c.input_mode === 'voice')
    .slice(0, 10)
    .map((c) => ({
      id: c.id,
      raw_command: c.raw_command || '',
      detected_language: c.detected_language || 'en',
      intent: c.intent || 'general_chat',
      status: c.status || 'success',
      result_message: c.result_message ?? null,
      created_at: c.created_at,
    }));

  const dbStatus = await testDatabaseConnection();

  return {
    metrics: {
      totalCommands,
      successfulCommands,
      failedCommands,
      pendingCommands,
      voiceCommands,
      enabledWebsites,
      enabledApplications,
    },
    recentActivities,
    voiceHistory,
    agentStatus: agentBridge.getStatus(),
    aiStatus: getAiServiceStatus(),
    databaseStatus: dbStatus,
  };
}

export async function getAutomationLogs(userId: string, level?: string, limit = 50) {
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM automation_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`,
    [userId, safeLimit]
  );

  const normalized = rows.map((r) => ({
    id: r.id,
    command_id: r.command_id ?? null,
    level: r.level || 'info',
    source: r.source || 'backend',
    message: r.message || '',
    metadata_json: typeof r.metadata_json === 'string' ? JSON.parse(r.metadata_json) : r.metadata_json ?? null,
    created_at: r.created_at,
  }));

  if (level && ['info', 'warn', 'error', 'security'].includes(level)) {
    return normalized.filter((l) => l.level === level);
  }
  return normalized;
}
