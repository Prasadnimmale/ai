import fs from 'fs';
import mysql, { ConnectionOptions, PoolOptions } from 'mysql2/promise';
import { env } from '../config/env';

type ExtendedMySqlOptions = ConnectionOptions & {
  allowPublicKeyRetrieval?: boolean;
  serverPublicKey?: Buffer;
};

/**
 * Shared MySQL connection options for `mysql2/promise` (supporting MySQL 8 `caching_sha2_password`).
 * - Production: prefers TLS (`DB_SSL=true`) or a pinned server RSA public key (`DB_SERVER_PUBLIC_KEY_PATH`).
 * - Local development: enables `allowPublicKeyRetrieval: true` when TLS is not configured.
 */
export function buildMySqlConnectionOptions(
  overrides: { includeDatabase?: boolean; multipleStatements?: boolean } = {}
): ExtendedMySqlOptions {
  const { includeDatabase = true, multipleStatements = false } = overrides;
  const isLocalHost = env.db.host === '127.0.0.1' || env.db.host === 'localhost';

  const options: ExtendedMySqlOptions = {
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    charset: 'utf8mb4',
    multipleStatements,
  };

  if (includeDatabase) {
    options.database = env.db.name;
  }

  if (env.db.ssl) {
    options.ssl = { rejectUnauthorized: env.db.sslRejectUnauthorized };
  } else if (env.db.serverPublicKeyPath && fs.existsSync(env.db.serverPublicKeyPath)) {
    options.serverPublicKey = fs.readFileSync(env.db.serverPublicKeyPath);
  } else if (env.db.allowPublicKeyRetrieval && (isLocalHost || process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true')) {
    options.allowPublicKeyRetrieval = true;
  }

  return options;
}

const poolOptions: PoolOptions & { allowPublicKeyRetrieval?: boolean; serverPublicKey?: Buffer } = {
  ...buildMySqlConnectionOptions({ includeDatabase: true }),
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
};

export const pool = mysql.createPool(poolOptions);

export async function testDatabaseConnection(): Promise<{ connected: boolean; error?: string }> {
  try {
    const conn = await pool.getConnection();
    await conn.ping();
    conn.release();
    return { connected: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown database error';
    return { connected: false, error: message };
  }
}
