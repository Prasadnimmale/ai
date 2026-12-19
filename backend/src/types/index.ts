import { Request } from 'express';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

export type ActionType =
  | 'chat_response'
  | 'system_info'
  | 'open_website'
  | 'close_website'
  | 'search_website'
  | 'browser_read_page'
  | 'launch_app'
  | 'open_folder'
  | 'universal_launch'
  | 'close_app'
  | 'stop_automation'
  | 'blocked_action';

export interface StructuredActionPlan {
  detectedLanguage: 'en' | 'te-en' | 'te';
  intent: string;
  actionType: ActionType;
  target: string | null;
  parameters: Record<string, unknown>;
  requiresConfirmation: boolean;
  confirmationReason?: string;
  assistantReply: string;
  confidence: number;
}

export interface AgentTaskPayload {
  commandId: string;
  userId: string;
  actionType: ActionType;
  target: string | null;
  parameters: Record<string, unknown>;
}

export interface AgentTaskResult {
  commandId: string;
  success: boolean;
  message: string;
  data?: Record<string, unknown>;
  error?: string;
  durationMs: number;
}

export interface AgentStatusSnapshot {
  connected: boolean;
  agentId: string | null;
  hostname: string | null;
  platform: string | null;
  browserActive: boolean;
  busy: boolean;
  lastHeartbeat: string | null;
}
