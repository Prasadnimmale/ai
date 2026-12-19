import {
  AutomationLog,
  ChatMessage,
  Conversation,
  DashboardOverview,
  SettingsBundle,
  StructuredPlan,
  User,
} from '@/types';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
const TOKEN_KEY = 'jarvis_auth_token';

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed with status ${response.status}`);
  }
  return data as T;
}

export const api = {
  health: () =>
    apiRequest<{
      status: string;
      database: { connected: boolean; error?: string };
      desktopAgent: { connected: boolean };
    }>('/health'),

  register: (payload: { name: string; email: string; password: string }) =>
    apiRequest<{ user: User; token: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    apiRequest<{ user: User; token: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  me: () => apiRequest<{ user: User }>('/auth/me'),

  getConversations: () => apiRequest<{ conversations: Conversation[] }>('/chat/conversations'),

  createConversation: (title = 'New Conversation', languageMode = 'te-en') =>
    apiRequest<{ conversation: Conversation }>('/chat/conversations', {
      method: 'POST',
      body: JSON.stringify({ title, languageMode }),
    }),

  getConversationMessages: (id: string) =>
    apiRequest<{ conversation: Conversation; messages: ChatMessage[] }>(`/chat/conversations/${id}/messages`),

  deleteConversation: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/chat/conversations/${id}`, { method: 'DELETE' }),

  sendMessage: (payload: { conversationId?: string; message: string; inputMode: 'text' | 'voice' }) =>
    apiRequest<{
      conversationId: string;
      commandId: string | null;
      userMessageId: string;
      assistantMessageId: string;
      plan: StructuredPlan;
      status: string;
      requiresConfirmation: boolean;
      confirmationReason?: string;
      assistantReply: string;
      usedProvider: string;
    }>('/chat/message', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  confirmCommand: (commandId: string, approved: boolean) =>
    apiRequest<{ commandId: string; status: string; reply: string }>(`/chat/commands/${commandId}/confirm`, {
      method: 'POST',
      body: JSON.stringify({ approved }),
    }),

  getDashboardOverview: () => apiRequest<DashboardOverview>('/dashboard/overview'),

  getLogs: (level?: string) =>
    apiRequest<{ logs: AutomationLog[] }>(`/dashboard/logs${level && level !== 'all' ? `?level=${level}` : ''}`),

  emergencyStop: () =>
    apiRequest<{ sent: boolean; message: string }>('/dashboard/emergency-stop', { method: 'POST' }),

  getSettings: () => apiRequest<SettingsBundle>('/settings'),

  updateSettings: (updates: Record<string, unknown>) =>
    apiRequest<SettingsBundle>('/settings', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }),

  saveAiProvider: (payload: {
    provider: 'openai' | 'gemini' | 'local_rule_engine';
    model?: string;
    apiKey?: string;
  }) =>
    apiRequest<{
      saved: boolean;
      settings: SettingsBundle['settings'];
      aiServiceStatus: SettingsBundle['aiServiceStatus'];
    }>('/settings/ai-provider', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  testAiProvider: (payload: { provider: 'openai' | 'gemini'; model?: string }) =>
    apiRequest<{
      connected: boolean;
      provider: 'openai' | 'gemini';
      model: string;
      latencyMs: number;
      message: string;
      error?: string;
    }>('/settings/ai-provider/test', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  addWebsite: (payload: {
    site_key: string;
    display_name: string;
    url: string;
    search_url_template?: string | null;
    category: string;
  }) =>
    apiRequest<{ id: string }>('/settings/websites', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleWebsite: (id: string, is_enabled: boolean) =>
    apiRequest<{ updated: boolean }>(`/settings/websites/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_enabled }),
    }),

  deleteWebsite: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/settings/websites/${id}`, { method: 'DELETE' }),

  addApplication: (payload: {
    app_key: string;
    display_name: string;
    executable_path: string;
    launch_args?: string | null;
    process_name?: string | null;
    category: string;
    requires_confirmation: boolean;
  }) =>
    apiRequest<{ id: string }>('/settings/applications', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleApplication: (id: string, is_enabled: boolean) =>
    apiRequest<{ updated: boolean }>(`/settings/applications/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_enabled }),
    }),

  deleteApplication: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/settings/applications/${id}`, { method: 'DELETE' }),
};
