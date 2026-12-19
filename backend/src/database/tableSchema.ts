import { RowDataPacket } from 'mysql2/promise';
import { pool } from './connection';

type SqlValue = string | number | boolean | null;

const ALLOWED_TABLES = new Set([
  'users',
  'conversations',
  'messages',
  'commands',
  'automation_logs',
  'user_settings',
  'approved_applications',
  'approved_websites',
]);

interface TableMeta {
  columns: Set<string>;
  enums: Map<string, string[]>;
  requiredColumns: Set<string>;
}

const tableMetaCache = new Map<string, TableMeta>();

const ENUM_SYNONYMS: Record<string, string[]> = {
  executing: ['executing', 'running', 'in_progress', 'processing', 'pending'],
  success: ['success', 'completed', 'done', 'succeeded', 'ok'],
  failed: ['failed', 'error', 'blocked', 'rejected'],
  cancelled: ['cancelled', 'canceled', 'rejected', 'aborted', 'failed'],
  pending: ['pending', 'awaiting_confirmation', 'queued', 'created'],
  security: ['security', 'warn', 'warning', 'error', 'info'],
  warn: ['warn', 'warning', 'info'],
  desktop_agent: ['desktop_agent', 'agent', 'local_agent', 'desktop', 'system'],
  backend: ['backend', 'server', 'api', 'system'],
  'te-en': ['te-en', 'en-IN', 'en-US', 'en', 'te-IN'],
};

function parseEnumValues(colType: string): string[] | null {
  const trimmed = colType.trim();
  if (!/^enum\(/i.test(trimmed)) return null;
  const inner = trimmed.slice(trimmed.indexOf('(') + 1, trimmed.lastIndexOf(')'));
  const matches = [...inner.matchAll(/'((?:\\'|[^'])*)'/g)];
  if (matches.length === 0) return null;
  return matches.map((m) => m[1].replace(/\\'/g, "'"));
}

function coerceEnumValue(allowed: string[], rawValue: SqlValue): SqlValue {
  if (rawValue === null || typeof rawValue !== 'string') return rawValue;
  if (allowed.includes(rawValue)) return rawValue;

  const lowerAllowed = new Map(allowed.map((v) => [v.toLowerCase(), v]));
  const directLower = lowerAllowed.get(rawValue.toLowerCase());
  if (directLower) return directLower;

  const candidates = ENUM_SYNONYMS[rawValue.toLowerCase()] || [];
  for (const candidate of candidates) {
    const match = lowerAllowed.get(candidate.toLowerCase());
    if (match) return match;
  }

  return allowed[0] ?? rawValue;
}

export function clearTableColumnCache(): void {
  tableMetaCache.clear();
}

async function getTableMeta(tableName: string): Promise<TableMeta> {
  if (!ALLOWED_TABLES.has(tableName)) {
    throw new Error(`Unsupported table name: ${tableName}`);
  }

  const cached = tableMetaCache.get(tableName);
  if (cached) {
    return cached;
  }

  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT COLUMN_NAME AS col_name, COLUMN_TYPE AS col_type, IS_NULLABLE AS is_nullable, COLUMN_DEFAULT AS col_default
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [tableName]
  );

  const columns = new Set<string>();
  const enums = new Map<string, string[]>();
  const requiredColumns = new Set<string>();

  for (const r of rows) {
    const colName = String(r.col_name ?? r.COLUMN_NAME ?? r.column_name ?? '').toLowerCase();
    const colType = String(r.col_type ?? r.COLUMN_TYPE ?? r.column_type ?? '');
    const isNullable = String(r.is_nullable ?? r.IS_NULLABLE ?? 'YES').toUpperCase();
    const colDefault = r.col_default ?? r.COLUMN_DEFAULT ?? null;
    if (!colName) continue;
    columns.add(colName);
    if (isNullable === 'NO' && colDefault === null) {
      requiredColumns.add(colName);
    }
    const enumVals = parseEnumValues(colType);
    if (enumVals) {
      enums.set(colName, enumVals);
    }
  }

  const meta: TableMeta = { columns, enums, requiredColumns };
  if (columns.size > 0) {
    tableMetaCache.set(tableName, meta);
  }
  return meta;
}

export async function getTableColumns(tableName: string): Promise<Set<string>> {
  const meta = await getTableMeta(tableName);
  return meta.columns;
}

export async function isColumnRequired(tableName: string, columnName: string): Promise<boolean> {
  const meta = await getTableMeta(tableName);
  return meta.requiredColumns.has(columnName.toLowerCase());
}

function normalizeValueForColumn(meta: TableMeta, col: string, val: SqlValue): SqlValue {
  const allowed = meta.enums.get(col.toLowerCase());
  if (!allowed) return val;
  return coerceEnumValue(allowed, val);
}

export async function buildSchemaAwareInsert(
  tableName: string,
  record: Record<string, SqlValue | undefined>,
  options?: { ignore?: boolean }
): Promise<{ sql: string; values: SqlValue[] }> {
  const meta = await getTableMeta(tableName);

  const entries = Object.entries(record).filter(([col, val]) => {
    if (val === undefined) return false;
    if (meta.columns.size === 0) return true;
    return meta.columns.has(col.toLowerCase());
  }) as Array<[string, SqlValue]>;

  if (entries.length === 0) {
    throw new Error(`No matching columns found for INSERT into ${tableName}.`);
  }

  const colNames = entries.map(([col]) => `\`${col}\``).join(', ');
  const placeholders = entries.map(() => '?').join(', ');
  const verb = options?.ignore ? 'INSERT IGNORE INTO' : 'INSERT INTO';

  return {
    sql: `${verb} \`${tableName}\` (${colNames}) VALUES (${placeholders})`,
    values: entries.map(([col, val]) => normalizeValueForColumn(meta, col, val)),
  };
}

export async function buildSchemaAwareUpdate(
  tableName: string,
  updates: Record<string, SqlValue | undefined>,
  whereClause: string,
  whereValues: SqlValue[]
): Promise<{ sql: string; values: SqlValue[] } | null> {
  const meta = await getTableMeta(tableName);

  const entries = Object.entries(updates).filter(([col, val]) => {
    if (val === undefined) return false;
    if (meta.columns.size === 0) return true;
    return meta.columns.has(col.toLowerCase());
  }) as Array<[string, SqlValue]>;

  if (entries.length === 0) {
    return null;
  }

  const setClause = entries.map(([col]) => `\`${col}\` = ?`).join(', ');
  return {
    sql: `UPDATE \`${tableName}\` SET ${setClause} WHERE ${whereClause}`,
    values: [...entries.map(([col, val]) => normalizeValueForColumn(meta, col, val)), ...whereValues],
  };
}
