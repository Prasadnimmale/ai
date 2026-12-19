import fs from 'fs';
import { BACKEND_ENV_PATH, env } from '../config/env';

function upsertEnvVariable(content: string, key: string, value: string): string {
  // Sanitize newlines to prevent env file injection
  const safeValue = value.replace(/[\r\n]/g, '').trim();
  const line = `${key}=${safeValue}`;
  const regex = new RegExp(`^${key}=.*$`, 'm');

  if (regex.test(content)) {
    return content.replace(regex, line);
  }
  const suffix = content.length > 0 && !content.endsWith('\n') ? '\n' : '';
  return `${content}${suffix}${line}\n`;
}

export function saveAiProviderEnvConfig(params: {
  provider: 'openai' | 'gemini' | 'local_rule_engine';
  model?: string;
  apiKey?: string;
}): void {
  let content = fs.existsSync(BACKEND_ENV_PATH) ? fs.readFileSync(BACKEND_ENV_PATH, 'utf8') : '';

  content = upsertEnvVariable(content, 'AI_PROVIDER', params.provider);
  process.env.AI_PROVIDER = params.provider;
  env.ai.defaultProvider = params.provider;

  const trimmedKey = params.apiKey?.trim();
  const trimmedModel = params.model?.trim();

  if (params.provider === 'openai') {
    if (trimmedKey) {
      content = upsertEnvVariable(content, 'OPENAI_API_KEY', trimmedKey);
      process.env.OPENAI_API_KEY = trimmedKey;
      env.ai.openaiApiKey = trimmedKey;
    }
    if (trimmedModel) {
      content = upsertEnvVariable(content, 'OPENAI_MODEL', trimmedModel);
      process.env.OPENAI_MODEL = trimmedModel;
      env.ai.openaiModel = trimmedModel;
    }
  } else if (params.provider === 'gemini') {
    if (trimmedKey) {
      content = upsertEnvVariable(content, 'GEMINI_API_KEY', trimmedKey);
      process.env.GEMINI_API_KEY = trimmedKey;
      env.ai.geminiApiKey = trimmedKey;
    }
    if (trimmedModel) {
      content = upsertEnvVariable(content, 'GEMINI_MODEL', trimmedModel);
      process.env.GEMINI_MODEL = trimmedModel;
      env.ai.geminiModel = trimmedModel;
    }
  }

  fs.writeFileSync(BACKEND_ENV_PATH, content, { encoding: 'utf8', mode: 0o600 });
}
