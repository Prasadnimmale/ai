import fs from 'fs';
import { BACKEND_ENV_PATH, env } from '../config/env';
import { AppError } from '../middleware/errorHandler';

function upsertEnvVariable(content: string, key: string, value: string): string {
  // Sanitize newlines to prevent env file injection and remove any duplicate lines for the same key
  const safeValue = value.replace(/[\r\n]/g, '').trim();
  const line = `${key}=${safeValue}`;
  const lines = content.split(/\r?\n/);
  let replaced = false;
  const result: string[] = [];

  for (const existing of lines) {
    if (new RegExp(`^\\s*${key}\\s*=`).test(existing)) {
      if (!replaced) {
        result.push(line);
        replaced = true;
      }
      // Drop any duplicate occurrences of the same key so old values can never shadow new ones
    } else {
      result.push(existing);
    }
  }

  if (!replaced) {
    if (result.length > 0 && result[result.length - 1] !== '') {
      result.push(line);
    } else {
      result.splice(result.length - 1, 0, line);
    }
  }

  return result.join('\n');
}

export function saveAiProviderEnvConfig(params: {
  provider: 'openai' | 'gemini' | 'local_rule_engine';
  model?: string;
  apiKey?: string;
}): void {
  const trimmedKey = params.apiKey?.trim().replace(/^["']+|["']+$/g, '').trim();
  const trimmedModel = params.model?.trim();

  // Reject mismatched or invalid provider key prefixes before touching backend/.env
  if (params.provider === 'openai' && trimmedKey) {
    if (!trimmedKey.startsWith('sk-') || trimmedKey.length < 20 || /\s/.test(trimmedKey)) {
      throw new AppError(
        'Invalid OpenAI API key format. OpenAI secret keys must start with "sk-" (from https://platform.openai.com/api-keys). Keys starting with "key_" or "AIza" are not valid OpenAI keys.',
        400
      );
    }
  }

  if (params.provider === 'gemini' && trimmedKey) {
    if (trimmedKey.startsWith('sk-') || trimmedKey.startsWith('key_') || trimmedKey.length < 20 || /\s/.test(trimmedKey)) {
      throw new AppError(
        'Invalid Google Gemini API key format. Gemini API keys start with "AIza" (from https://aistudio.google.com/apikey).',
        400
      );
    }
  }

  let content = fs.existsSync(BACKEND_ENV_PATH) ? fs.readFileSync(BACKEND_ENV_PATH, 'utf8') : '';

  content = upsertEnvVariable(content, 'AI_PROVIDER', params.provider);
  process.env.AI_PROVIDER = params.provider;
  env.ai.defaultProvider = params.provider;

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
