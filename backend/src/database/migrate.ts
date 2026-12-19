import fs from 'fs';
import path from 'path';
import mysql from 'mysql2/promise';
import { env, validateDatabaseEnv } from '../config/env';

async function runMigrations() {
  validateDatabaseEnv();
  const migrationsDir = path.resolve(__dirname, '../../../database/migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  if (files.length === 0) {
    console.log('[DB Migrate] No SQL migrations found.');
    return;
  }

  console.log(`[DB Migrate] Connecting to MySQL database "${env.db.name}" at ${env.db.host}:${env.db.port}...`);
  const connection = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.name,
    multipleStatements: true,
  });

  try {
    for (const file of files) {
      const fullPath = path.join(migrationsDir, file);
      const sql = fs.readFileSync(fullPath, 'utf8');
      console.log(`[DB Migrate] Applying ${file}...`);
      await connection.query(sql);
      console.log(`[DB Migrate] Applied ${file} successfully.`);
    }
  } finally {
    await connection.end();
  }
}

runMigrations().catch((err) => {
  console.error('[DB Migrate] Migration failed:', err.message);
  process.exit(1);
});
