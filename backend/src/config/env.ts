import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

export const BACKEND_ENV_PATH = path.resolve(__dirname, '../../.env');
export const ROOT_ENV_PATH = path.resolve(__dirname, '../../../.env');

const backendEnvExists = fs.existsSync(BACKEND_ENV_PATH);
const rootEnvExists = fs.existsSync(ROOT_ENV_PATH);

// Load backend/.env first with override: true so it always takes precedence over stale shell env vars,
// then load root .env only for variables not already defined in backend/.env.
if (backendEnvExists) {
  dotenv.config({ path: BACKEND_ENV_PATH, override: true });
}
if (rootEnvExists) {
  dotenv.config({ path: ROOT_ENV_PATH, override: false });
}

export const envMeta = {
  backendEnvPath: BACKEND_ENV_PATH,
  backendEnvExists,
  rootEnvExists,
};

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
  jwtSecret: process.env.JWT_SECRET || 'jarvis-dev-jwt-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  agentSecretToken: process.env.AGENT_SECRET_TOKEN || 'jarvis-dev-agent-secret-change-in-production',
  db: {
    host: (process.env.DB_HOST || process.env.MYSQL_HOST || '127.0.0.1').trim(),
    port: Number(process.env.DB_PORT || process.env.MYSQL_PORT || 3306),
    user: (process.env.DB_USER || process.env.MYSQL_USER || 'root').trim(),
    password: process.env.DB_PASSWORD ?? process.env.MYSQL_PASSWORD ?? process.env.DB_PASS ?? '',
    name: (process.env.DB_NAME || process.env.MYSQL_DATABASE || 'jarvis_ai').trim(),
    allowEmptyPassword: process.env.DB_ALLOW_EMPTY_PASSWORD === 'true',
    ssl: process.env.DB_SSL === 'true',
    sslRejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
    serverPublicKeyPath: (process.env.DB_SERVER_PUBLIC_KEY_PATH || '').trim(),
    allowPublicKeyRetrieval:
      process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL !== undefined
        ? process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true'
        : (process.env.NODE_ENV || 'development') !== 'production',
  },
  ai: {
    defaultProvider: (process.env.AI_PROVIDER || 'local_rule_engine') as 'openai' | 'gemini' | 'local_rule_engine',
    openaiApiKey: process.env.OPENAI_API_KEY || '',
    openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    geminiModel: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
  },
  approvedProjectDir: process.env.APPROVED_PROJECT_DIR || process.cwd(),
};

export function validateDatabaseEnv(): void {
  const passwordSet = env.db.password.length > 0;
  console.log(
    `[Config] MySQL target: ${env.db.user}@${env.db.host}:${env.db.port}/${env.db.name} | backend/.env=${
      envMeta.backendEnvExists ? 'FOUND' : 'MISSING'
    } | DB_PASSWORD=${passwordSet ? 'SET' : 'MISSING'}`
  );

  if (!passwordSet && !env.db.allowEmptyPassword) {
    throw new Error(
      [
        'Missing required MySQL password (DB_PASSWORD).',
        `Expected environment file: ${BACKEND_ENV_PATH}`,
        'Required variables: DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME',
        'Copy .env.example to backend/.env and set DB_PASSWORD to your MySQL password, then restart the backend.',
        '(If your local MySQL account intentionally has an empty password, set DB_ALLOW_EMPTY_PASSWORD=true in backend/.env.)',
      ].join('\n  ')
    );
  }
}

export function logAiProviderStartupStatus(): void {
  const openaiKey = (process.env.OPENAI_API_KEY || '').trim();
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();

  const openaiState = !openaiKey
    ? 'NOT_SET'
    : openaiKey.startsWith('sk-') && openaiKey.length >= 20
    ? 'CONFIGURED'
    : 'INVALID_FORMAT (must start with sk-)';

  const geminiState = !geminiKey
    ? 'NOT_SET'
    : geminiKey.startsWith('AIza') && geminiKey.length >= 20
    ? 'CONFIGURED'
    : 'INVALID_FORMAT (must start with AIza)';

  console.log(
    `[Config] AI Providers: AI_PROVIDER=${process.env.AI_PROVIDER || env.ai.defaultProvider} | OPENAI_API_KEY=${openaiState} | GEMINI_API_KEY=${geminiState}`
  );
}
