import OpenAI from 'openai';
import { env } from '../config/env';
import { StructuredActionPlan } from '../types';
import { ApprovedAppRecord, ApprovedSiteRecord, parseCommandLocally } from './intentEngine';

interface ConversationTurn {
  role: 'user' | 'assistant';
  content: string;
}

function buildSystemPrompt(
  assistantName: string,
  language: string,
  sites: ApprovedSiteRecord[],
  apps: ApprovedAppRecord[]
): string {
  const siteKeys = sites
    .filter((s) => s.is_enabled)
    .map((s) => `${s.site_key} (${s.display_name})`)
    .join(', ');
  const appKeys = apps
    .filter((a) => a.is_enabled)
    .map((a) => `${a.app_key} (${a.display_name})`)
    .join(', ');

  return `You are ${assistantName}, a secure personal AI voice and Windows desktop automation assistant.
You fluently understand and respond in English, Telugu, Hindi, and mixed-language conversations (Telugu-English / Tenglish and Hindi-English / Hinglish).
Preferred user language mode: ${language}.

CAPABILITIES:
- Answer general questions, have natural conversations, and perform direct translations between English, Telugu, Hindi, and mixed languages.
- When the user asks to translate text (e.g., "hi na name prasadnimmale translate hindi"), provide the direct, accurate translation immediately in "assistantReply" (include both native script and readable transliteration when helpful) with "actionType": "chat_response".
- When the user asks to open/search an approved website or launch/close an approved Windows app, select the matching allowlisted tool.

SECURITY RULES:
- Never generate arbitrary shell, PowerShell, bash, or OS commands.
- You may ONLY return a strict JSON object with one of these actionTypes:
  "chat_response", "system_info", "open_website", "search_website", "browser_read_page", "launch_app", "open_folder", "universal_launch", "close_app", "stop_automation", "blocked_action"
- Allowed website targets: ${siteKeys || 'none'}
- Allowed application targets: ${appKeys || 'none'}
- For "close_app" or any sensitive action, set "requiresConfirmation": true.

Return ONLY valid JSON matching:
{
  "detectedLanguage": "en" | "te-en" | "te" | "hi" | "hi-en",
  "intent": "string",
  "actionType": "one of the allowed actionTypes",
  "target": "site_key or app_key or url or null",
  "parameters": { "query": "optional search query" },
  "requiresConfirmation": false,
  "confirmationReason": "optional string",
  "assistantReply": "direct, natural, helpful response",
  "confidence": 0.95
}`;
}

function parseJsonPlan(rawText: string): StructuredActionPlan | null {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned) as StructuredActionPlan;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as StructuredActionPlan;
    }
    return null;
  }
}

function cleanApiKey(raw?: string): string {
  return (raw || '').trim().replace(/^["']+|["']+$/g, '').trim();
}

function getOpenAIApiKey(): string {
  return cleanApiKey(process.env.OPENAI_API_KEY);
}

function getGeminiApiKey(): string {
  return cleanApiKey(process.env.GEMINI_API_KEY);
}

function isLikelyValidOpenAIKey(key: string): boolean {
  return key.startsWith('sk-') && key.length >= 20 && !/\s/.test(key);
}

function resolveOpenAIModel(requestedModel?: string): string {
  if (requestedModel && /^(gpt-|o1|o3|o4)/i.test(requestedModel.trim())) {
    return requestedModel.trim();
  }
  return (process.env.OPENAI_MODEL || env.ai.openaiModel || 'gpt-4o-mini').trim();
}

function resolveGeminiModel(requestedModel?: string): string {
  if (requestedModel && /^gemini-/i.test(requestedModel.trim())) {
    return requestedModel.trim();
  }
  return (process.env.GEMINI_MODEL || env.ai.geminiModel || 'gemini-2.0-flash').trim();
}

function sanitizeProviderError(err: unknown): string {
  const status = (err as { status?: number })?.status;
  const raw = err instanceof Error ? err.message : 'AI provider request failed';
  // Redact anything resembling an API key or partial key fragment
  const redacted = raw.replace(/(sk-[a-zA-Z0-9_.*-]+|AIza[a-zA-Z0-9_.*-]+|key_[a-zA-Z0-9_.*-]+)/gi, '[REDACTED]');
  if (status === 401 || /\b401\b|incorrect api key|invalid api key/i.test(redacted)) {
    return '401 Unauthorized — Invalid OpenAI API key. Please set a valid secret key starting with "sk-" in backend/.env.';
  }
  return redacted;
}

async function callOpenAI(
  prompt: string,
  history: ConversationTurn[],
  systemPrompt: string,
  model: string
): Promise<StructuredActionPlan | null> {
  const apiKey = getOpenAIApiKey();
  if (!apiKey) return null;
  if (!isLikelyValidOpenAIKey(apiKey)) {
    throw new Error('401 Invalid OpenAI API key format (expected a valid OpenAI key starting with "sk-").');
  }

  const client = new OpenAI({ apiKey });
  const targetModel = resolveOpenAIModel(model);

  const completion = await client.chat.completions.create({
    model: targetModel,
    temperature: 0.3,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: systemPrompt },
      ...history.slice(-8),
      { role: 'user', content: prompt },
    ],
  });

  const content = completion.choices?.[0]?.message?.content;
  if (!content) return null;
  return parseJsonPlan(content);
}

async function callGemini(
  prompt: string,
  history: ConversationTurn[],
  systemPrompt: string,
  model: string
): Promise<StructuredActionPlan | null> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;

  const targetModel = resolveGeminiModel(model);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent`;

  const contents = [
    ...history.slice(-8).map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.content }],
    })),
    { role: 'user', parts: [{ text: prompt }] },
  ];

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: {
        temperature: 0.3,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Gemini API request failed with HTTP ${response.status}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) return null;
  return parseJsonPlan(text);
}

function resolveEffectiveProvider(
  preferred: 'local_rule_engine' | 'openai' | 'gemini'
): 'openai' | 'gemini' | 'local_rule_engine' {
  const hasOpenAI = Boolean(getOpenAIApiKey());
  const hasGemini = Boolean(getGeminiApiKey());

  if (preferred === 'openai') {
    if (hasOpenAI) return 'openai';
    if (hasGemini) return 'gemini';
    return 'local_rule_engine';
  }
  if (preferred === 'gemini') {
    if (hasGemini) return 'gemini';
    if (hasOpenAI) return 'openai';
    return 'local_rule_engine';
  }
  if (env.ai.defaultProvider === 'openai' && hasOpenAI) return 'openai';
  if (env.ai.defaultProvider === 'gemini' && hasGemini) return 'gemini';
  if (hasGemini) return 'gemini';
  if (hasOpenAI) return 'openai';
  return 'local_rule_engine';
}

export async function testAiProviderConnection(
  provider: 'openai' | 'gemini',
  requestedModel?: string
): Promise<{
  connected: boolean;
  provider: 'openai' | 'gemini';
  model: string;
  latencyMs: number;
  message: string;
  error?: string;
}> {
  const start = Date.now();

  if (provider === 'openai') {
    const model = resolveOpenAIModel(requestedModel);
    const apiKey = getOpenAIApiKey();
    if (!apiKey) {
      return {
        connected: false,
        provider,
        model,
        latencyMs: Date.now() - start,
        message: 'OPENAI_API_KEY is not configured in backend/.env.',
        error: 'Missing OPENAI_API_KEY',
      };
    }
    if (!isLikelyValidOpenAIKey(apiKey)) {
      return {
        connected: false,
        provider,
        model,
        latencyMs: Date.now() - start,
        message:
          'Invalid OPENAI_API_KEY format in backend/.env. Valid OpenAI secret keys start with "sk-" (from https://platform.openai.com/api-keys).',
        error: 'Invalid OPENAI_API_KEY format',
      };
    }

    try {
      const client = new OpenAI({ apiKey });
      const res = await client.chat.completions.create({
        model,
        max_tokens: 12,
        messages: [{ role: 'user', content: 'Reply with OK' }],
      });
      const reply = res.choices?.[0]?.message?.content?.trim() || 'OK';
      return {
        connected: true,
        provider,
        model,
        latencyMs: Date.now() - start,
        message: `OpenAI (${model}) connected successfully. Response: "${reply}"`,
      };
    } catch (err) {
      const safeErr = sanitizeProviderError(err);
      return {
        connected: false,
        provider,
        model,
        latencyMs: Date.now() - start,
        message: `OpenAI connection failed: ${safeErr}`,
        error: safeErr,
      };
    }
  }

  // Google Gemini live test
  const model = resolveGeminiModel(requestedModel);
  const geminiKey = getGeminiApiKey();
  if (!geminiKey) {
    return {
      connected: false,
      provider,
      model,
      latencyMs: Date.now() - start,
      message: 'GEMINI_API_KEY is not configured in backend/.env.',
      error: 'Missing GEMINI_API_KEY',
    };
  }

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': geminiKey,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: 'Reply with OK' }] }],
        generationConfig: { maxOutputTokens: 12 },
      }),
    });

    if (!response.ok) {
      throw new Error(`Gemini API returned HTTP ${response.status}`);
    }

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const reply = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || 'OK';
    return {
      connected: true,
      provider,
      model,
      latencyMs: Date.now() - start,
      message: `Google Gemini (${model}) connected successfully. Response: "${reply}"`,
    };
  } catch (err) {
    const safeErr = sanitizeProviderError(err);
    return {
      connected: false,
      provider,
      model,
      latencyMs: Date.now() - start,
      message: `Gemini connection failed: ${safeErr}`,
      error: safeErr,
    };
  }
}

export async function planUserCommand(options: {
  message: string;
  history: ConversationTurn[];
  provider: 'local_rule_engine' | 'openai' | 'gemini';
  model: string;
  assistantName: string;
  language: string;
  sites: ApprovedSiteRecord[];
  apps: ApprovedAppRecord[];
}): Promise<{ plan: StructuredActionPlan; usedProvider: string }> {
  const localPlan = parseCommandLocally(options.message, options.sites, options.apps, options.language);

  if (localPlan.actionType === 'blocked_action' || localPlan.actionType === 'stop_automation') {
    return { plan: localPlan, usedProvider: 'security_guardrail' };
  }

  // Exact local automation commands (Open YouTube, Open VS Code, Search YouTube, Date/Time) run offline immediately
  const isDirectLocalCommand =
    localPlan.actionType !== 'chat_response' && localPlan.confidence >= 0.85;
  if (isDirectLocalCommand) {
    return { plan: localPlan, usedProvider: 'local_rule_engine' };
  }

  const effectiveProvider = resolveEffectiveProvider(options.provider);

  if (effectiveProvider !== 'local_rule_engine') {
    const systemPrompt = buildSystemPrompt(
      options.assistantName,
      options.language,
      options.sites,
      options.apps
    );

    try {
      const llmPlan =
        effectiveProvider === 'openai'
          ? await callOpenAI(options.message, options.history, systemPrompt, options.model)
          : await callGemini(options.message, options.history, systemPrompt, options.model);

      if (llmPlan && llmPlan.actionType && llmPlan.assistantReply) {
        const normalizedLang = (['en', 'te-en', 'te'].includes(llmPlan.detectedLanguage)
          ? llmPlan.detectedLanguage
          : localPlan.detectedLanguage) as 'en' | 'te-en' | 'te';

        return {
          plan: {
            detectedLanguage: normalizedLang,
            intent: llmPlan.intent || 'llm_response',
            actionType: llmPlan.actionType,
            target: llmPlan.target ?? null,
            parameters: llmPlan.parameters || {},
            requiresConfirmation: Boolean(llmPlan.requiresConfirmation || llmPlan.actionType === 'close_app'),
            confirmationReason: llmPlan.confirmationReason,
            assistantReply: llmPlan.assistantReply,
            confidence: typeof llmPlan.confidence === 'number' ? llmPlan.confidence : 0.9,
          },
          usedProvider: effectiveProvider,
        };
      }
    } catch (err) {
      const safeErr = sanitizeProviderError(err);
      console.warn(`[LLMService] ${effectiveProvider} error: ${safeErr}`);

      if (localPlan.parameters.needsLlm) {
        return {
          plan: {
            ...localPlan,
            parameters: { ...localPlan.parameters, aiError: true },
            assistantReply: `Unable to reach ${effectiveProvider.toUpperCase()} right now (${safeErr}). Please verify your API key and quota in Settings or backend/.env. Basic website and Windows app commands remain available offline.`,
          },
          usedProvider: `${effectiveProvider}_error`,
        };
      }
    }
  }

  if (localPlan.parameters.needsLlm) {
    return {
      plan: {
        ...localPlan,
        parameters: { ...localPlan.parameters, setupRequired: true },
        assistantReply:
          'AI Provider Setup Required: No OPENAI_API_KEY or GEMINI_API_KEY is configured in backend/.env yet, so I cannot complete live multilingual translation or open-ended AI conversation. Add your API key in Settings → AI Provider Configuration (or backend/.env) to enable OpenAI/Gemini. Offline commands like "Open YouTube" and "Open VS Code" still work.',
      },
      usedProvider: 'setup_required',
    };
  }

  return { plan: localPlan, usedProvider: 'local_rule_engine' };
}

export function getAiServiceStatus() {
  const openaiKey = getOpenAIApiKey();
  const geminiKey = getGeminiApiKey();
  const openaiConfigured = Boolean(openaiKey);
  const openaiKeyValidFormat = isLikelyValidOpenAIKey(openaiKey);
  const geminiConfigured = Boolean(geminiKey);
  const geminiKeyValidFormat = geminiKey.startsWith('AIza') && geminiKey.length >= 20;
  return {
    localEngineAvailable: true,
    openaiConfigured,
    openaiKeyValidFormat,
    geminiConfigured,
    geminiKeyValidFormat,
    activeDefaultProvider:
      env.ai.defaultProvider === 'openai' && openaiKeyValidFormat
        ? 'openai'
        : env.ai.defaultProvider === 'gemini' && geminiKeyValidFormat
        ? 'gemini'
        : geminiKeyValidFormat
        ? 'gemini'
        : openaiKeyValidFormat
        ? 'openai'
        : 'local_rule_engine',
    defaultOpenaiModel: resolveOpenAIModel(),
    defaultGeminiModel: resolveGeminiModel(),
  };
}
