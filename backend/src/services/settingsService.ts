import { randomUUID } from 'crypto';
import { RowDataPacket } from 'mysql2/promise';
import { pool } from '../database/connection';
import { seedUserDefaults } from '../database/seedDefaults';
import { buildSchemaAwareInsert, getTableColumns } from '../database/tableSchema';
import { getAiServiceStatus } from '../ai/llmService';

export async function getUserSettingsBundle(userId: string) {
  const [settingsRows] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM user_settings WHERE user_id = ? LIMIT 1`,
    [userId]
  );

  if (settingsRows.length === 0) {
    await seedUserDefaults(userId);
  }

  const [freshSettings] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM user_settings WHERE user_id = ? LIMIT 1`,
    [userId]
  );
  const [websites] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM approved_websites WHERE user_id = ?`,
    [userId]
  );
  const [applications] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM approved_applications WHERE user_id = ?`,
    [userId]
  );

  websites.sort((a, b) =>
    String(a.display_name || a.name || a.site_key || '').localeCompare(
      String(b.display_name || b.name || b.site_key || '')
    )
  );
  applications.sort((a, b) =>
    String(a.display_name || a.name || a.app_key || '').localeCompare(
      String(b.display_name || b.name || b.app_key || '')
    )
  );

  return {
    settings: freshSettings[0],
    approvedWebsites: websites,
    approvedApplications: applications,
    aiServiceStatus: getAiServiceStatus(),
  };
}

export async function updateUserSettings(userId: string, updates: Record<string, unknown>) {
  const allowedFields = [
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
  ];

  const existingCols = await getTableColumns('user_settings');
  const entries = Object.entries(updates).filter(
    ([key, val]) =>
      allowedFields.includes(key) &&
      val !== undefined &&
      (existingCols.size === 0 || existingCols.has(key.toLowerCase()))
  );
  if (entries.length === 0) {
    return getUserSettingsBundle(userId);
  }

  const setClause = entries.map(([key]) => `${key} = ?`).join(', ');
  const values = entries.map(([, val]) => val as string | number | boolean | null);

  await pool.execute(`UPDATE user_settings SET ${setClause} WHERE user_id = ?`, [...values, userId]);
  return getUserSettingsBundle(userId);
}

export async function addApprovedWebsite(
  userId: string,
  data: {
    site_key: string;
    display_name: string;
    url: string;
    search_url_template?: string | null;
    category?: string;
  }
) {
  const id = randomUUID();
  const insert = await buildSchemaAwareInsert('approved_websites', {
    id,
    user_id: userId,
    site_key: data.site_key.toLowerCase().replace(/[^a-z0-9_-]/g, ''),
    display_name: data.display_name.trim(),
    name: data.display_name.trim(),
    url: data.url.trim(),
    search_url_template: data.search_url_template?.trim() || null,
    category: data.category || 'other',
    is_enabled: true,
  });
  await pool.execute(insert.sql, insert.values);
  return { id };
}

export async function toggleApprovedWebsite(userId: string, id: string, isEnabled: boolean) {
  const cols = await getTableColumns('approved_websites');
  const toggleCol = cols.has('is_enabled') ? 'is_enabled' : cols.has('enabled') ? 'enabled' : null;
  if (!toggleCol) return;
  await pool.execute(`UPDATE approved_websites SET \`${toggleCol}\` = ? WHERE id = ? AND user_id = ?`, [
    isEnabled,
    id,
    userId,
  ]);
}

export async function deleteApprovedWebsite(userId: string, id: string) {
  await pool.execute(`DELETE FROM approved_websites WHERE id = ? AND user_id = ?`, [id, userId]);
}

export async function addApprovedApplication(
  userId: string,
  data: {
    app_key: string;
    display_name: string;
    executable_path: string;
    launch_args?: string | null;
    process_name?: string | null;
    category?: string;
    requires_confirmation?: boolean;
  }
) {
  const id = randomUUID();
  const insert = await buildSchemaAwareInsert('approved_applications', {
    id,
    user_id: userId,
    app_key: data.app_key.toLowerCase().replace(/[^a-z0-9_-]/g, ''),
    display_name: data.display_name.trim(),
    name: data.display_name.trim(),
    executable_path: data.executable_path.trim(),
    launch_args: data.launch_args?.trim() || null,
    process_name: data.process_name?.trim() || null,
    category: data.category || 'utility',
    is_enabled: true,
    requires_confirmation: Boolean(data.requires_confirmation),
  });
  await pool.execute(insert.sql, insert.values);
  return { id };
}

export async function toggleApprovedApplication(userId: string, id: string, isEnabled: boolean) {
  const cols = await getTableColumns('approved_applications');
  const toggleCol = cols.has('is_enabled') ? 'is_enabled' : cols.has('enabled') ? 'enabled' : null;
  if (!toggleCol) return;
  await pool.execute(`UPDATE approved_applications SET \`${toggleCol}\` = ? WHERE id = ? AND user_id = ?`, [
    isEnabled,
    id,
    userId,
  ]);
}

export async function deleteApprovedApplication(userId: string, id: string) {
  await pool.execute(`DELETE FROM approved_applications WHERE id = ? AND user_id = ?`, [id, userId]);
}
