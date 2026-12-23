export interface User {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  created_at?: string;
}

export interface Conversation {
  id: string;
  title: string;
  language_mode: 'en-US' | 'te-IN' | 'te-en';
  created_at: string;
  updated_at: string;
}

export interface StructuredPlan {
  commandId?: string;
  detectedLanguage: string;
  intent: string;
  actionType: string;
  target: string | null;
  parameters: Record<string, unknown>;
  requiresConfirmation: boolean;
  confirmationReason?: string;
  assistantReply: string;
  confidence: number;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  input_mode: 'text' | 'voice';
  intent_json?: StructuredPlan | null;
  execution_status?: string | null;
  created_at: string;
}

export interface AgentStatus {
  connected: boolean;
  agentId: string | null;
  hostname: string | null;
  platform: string | null;
  browserActive: boolean;
  busy: boolean;
  lastHeartbeat: string | null;
}

export interface AiServiceStatus {
  localEngineAvailable: boolean;
  openaiConfigured: boolean;
  openaiKeyValidFormat?: boolean;
  geminiConfigured: boolean;
  geminiKeyValidFormat?: boolean;
  defaultOpenaiModel: string;
  defaultGeminiModel: string;
}

export interface DashboardOverview {
  metrics: {
    totalCommands: number;
    successfulCommands: number;
    failedCommands: number;
    pendingCommands: number;
    voiceCommands: number;
    enabledWebsites: number;
    enabledApplications: number;
  };
  recentActivities: Array<{
    id: string;
    raw_command: string;
    input_mode: 'text' | 'voice';
    detected_language: string;
    intent: string;
    action_type: string;
    target: string | null;
    status: string;
    result_message: string | null;
    executed_by: string;
    duration_ms: number | null;
    created_at: string;
  }>;
  voiceHistory: Array<{
    id: string;
    raw_command: string;
    detected_language: string;
    intent: string;
    status: string;
    result_message: string | null;
    created_at: string;
  }>;
  agentStatus: AgentStatus;
  aiStatus: AiServiceStatus;
  databaseStatus: { connected: boolean; error?: string };
}

export interface AutomationLog {
  id: string;
  command_id: string | null;
  level: 'info' | 'warn' | 'error' | 'security';
  source: 'backend' | 'desktop_agent' | 'browser' | 'ai';
  message: string;
  metadata_json: Record<string, unknown> | null;
  created_at: string;
}

export interface UserSettings {
  assistant_name: string;
  ai_provider: 'local_rule_engine' | 'openai' | 'gemini';
  ai_model: string;
  voice_enabled: boolean | number;
  voice_rate: number;
  voice_pitch: number;
  voice_name: string | null;
  language: 'en-US' | 'te-IN' | 'te-en';
  theme: 'jarvis-dark' | 'cyan-core' | 'obsidian';
  allow_browser_automation: boolean | number;
  allow_desktop_automation: boolean | number;
  require_confirmation_sensitive: boolean | number;
  allow_screen_capture: boolean | number;
}

export interface ApprovedWebsite {
  id: string;
  site_key: string;
  display_name: string;
  url: string;
  search_url_template: string | null;
  category: string;
  is_enabled: boolean | number;
}

export interface ApprovedApplication {
  id: string;
  app_key: string;
  display_name: string;
  executable_path: string;
  launch_args: string | null;
  process_name: string | null;
  category: string;
  is_enabled: boolean | number;
  requires_confirmation: boolean | number;
}

export interface SettingsBundle {
  settings: UserSettings;
  approvedWebsites: ApprovedWebsite[];
  approvedApplications: ApprovedApplication[];
  aiServiceStatus: AiServiceStatus;
}

export interface LiveActivityEvent {
  commandId: string;
  intent: string;
  actionType: string;
  status: string;
  message: string;
  timestamp: string;
}
