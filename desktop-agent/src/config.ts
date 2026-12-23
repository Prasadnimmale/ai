import dotenv from 'dotenv';
import os from 'os';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const agentConfig = {
  backendUrl: process.env.BACKEND_URL || 'http://localhost:5000',
  agentSecretToken: process.env.AGENT_SECRET_TOKEN || 'jarvis-dev-agent-secret-change-in-production',
  agentId: process.env.AGENT_ID || `windows-${os.hostname().toLowerCase()}`,
  hostname: os.hostname(),
  platform: process.platform,
  approvedProjectDir: path.resolve(process.env.APPROVED_PROJECT_DIR || path.resolve(__dirname, '../..')),
  playwrightHeadless: process.env.PLAYWRIGHT_HEADLESS === 'true',
  openInSystemBrowser: process.env.OPEN_IN_SYSTEM_BROWSER !== 'false',
};
