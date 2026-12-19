import fs from 'fs';
import path from 'path';
import mysql from 'mysql2/promise';
import { env, validateDatabaseEnv } from '../config/env';

async function initializeDatabase() {
  validateDatabaseEnv();
  const schemaPath = path.resolve(__dirname, '../../../database/schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  console.log(`[DB Init] Connecting to MySQL at ${env.db.host}:${env.db.port} as ${env.db.user}...`);
  const connection = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    multipleStatements: true,
  });

  try {
    await connection.query(sql);
    console.log(`[DB Init] Schema applied successfully to database "${env.db.name}".`);
  } finally {
    await connection.end();
  }
}

initializeDatabase().catch((err) => {
  console.error('[DB Init] Failed to initialize MySQL schema:', err.message);
  process.exit(1);
});
