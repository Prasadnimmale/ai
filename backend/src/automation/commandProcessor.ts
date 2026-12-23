import { randomUUID } from 'crypto';
import { RowDataPacket } from 'mysql2/promise';
import { pool } from '../database/connection';
import { seedUserDefaults } from '../database/seedDefaults';
import { buildSchemaAwareInsert, buildSchemaAwareUpdate, isColumnRequired } from '../database/tableSchema';
import { planUserCommand } from '../ai/llmService';
import { ApprovedAppRecord, ApprovedSiteRecord } from '../ai/intentEngine';
import { agentBridge } from './agentBridge';
import { recordAutomationLog } from '../services/logService';
import { AppError } from '../middleware/errorHandler';
import { ActionType, StructuredActionPlan } from '../types';

interface UserSettingsRow extends RowDataPacket {
  assistant_name: string;
  ai_provider: 'local_rule_engine' | 'openai' | 'gemini';
  ai_model: string;
  language: string;
  allow_browser_automation: number;
  allow_desktop_automation: number;
  require_confirmation_sensitive: number;
}

interface CommandRow extends RowDataPacket {
  id: string;
  user_id: string;
  conversation_id: string | null;
  raw_command: string;
  detected_language?: string;
  intent: string;
  action_type?: ActionType;
  tool_name?: ActionType;
  target?: string | null;
  parameters_json?: string | Record<string, unknown> | null;
  tool_args?: string | Record<string, unknown> | null;
  requires_confirmation: number;
  confirmation_status: string;
  status: string;
}

export interface CommandProcessResult {
  conversationId: string;
  commandId: string | null;
  userMessageId: string;
  assistantMessageId: string;
  plan: StructuredActionPlan;
  status: 'pending' | 'success' | 'failed' | 'cancelled';
  requiresConfirmation: boolean;
  confirmationReason?: string;
  assistantReply: string;
  executionData?: Record<string, unknown>;
  usedProvider: string;
}

function selectToolName(actionType: ActionType): string | null {
  if (actionType === 'chat_response') {
    return null;
  }
  return actionType;
}

function inferSiteKeyFromRow(r: RowDataPacket): string {
  const direct = String(r.site_key || r.name || r.display_name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
  if (direct) return direct;
  try {
    const host = new URL(String(r.url || '')).hostname.replace(/^www\./, '');
    return host.split('.')[0].toLowerCase();
  } catch {
    return '';
  }
}

async function loadUserContext(userId: string) {
  let [settingsRows] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM user_settings WHERE user_id = ? LIMIT 1`,
    [userId]
  );

  let [siteRows] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM approved_websites WHERE user_id = ?`,
    [userId]
  );

  let [appRows] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM approved_applications WHERE user_id = ?`,
    [userId]
  );

  // If an existing user has no seeded defaults yet, seed them once without overwriting existing rows
  if (siteRows.length === 0 || appRows.length === 0) {
    await seedUserDefaults(userId);
    [settingsRows] = await pool.execute<RowDataPacket[]>(
      `SELECT * FROM user_settings WHERE user_id = ? LIMIT 1`,
      [userId]
    );
    [siteRows] = await pool.execute<RowDataPacket[]>(
      `SELECT * FROM approved_websites WHERE user_id = ?`,
      [userId]
    );
    [appRows] = await pool.execute<RowDataPacket[]>(
      `SELECT * FROM approved_applications WHERE user_id = ?`,
      [userId]
    );
  }

  const rawSettings = settingsRows[0] || {};
  const settings: UserSettingsRow = {
    ...(rawSettings as UserSettingsRow),
    assistant_name: String(rawSettings.assistant_name || 'JARVIS'),
    ai_provider: (rawSettings.ai_provider || 'local_rule_engine') as 'local_rule_engine' | 'openai' | 'gemini',
    ai_model: String(rawSettings.ai_model || 'gpt-4o-mini'),
    language: String(rawSettings.language || 'te-en'),
    allow_browser_automation: Number(rawSettings.allow_browser_automation ?? 1),
    allow_desktop_automation: Number(rawSettings.allow_desktop_automation ?? 1),
    require_confirmation_sensitive: Number(rawSettings.require_confirmation_sensitive ?? 1),
  };

  const defaultSearchTemplates: Record<string, string> = {
    youtube: 'https://www.youtube.com/results?search_query={query}',
    google: 'https://www.google.com/search?q={query}',
    github: 'https://github.com/search?q={query}',
    linkedin: 'https://www.linkedin.com/search/results/all/?keywords={query}',
  };

  const sites: ApprovedSiteRecord[] = siteRows.map((r) => {
    const key = inferSiteKeyFromRow(r);
    return {
      site_key: key,
      display_name: String(r.display_name || r.name || key || ''),
      url: String(r.url || ''),
      search_url_template: r.search_url_template
        ? String(r.search_url_template)
        : defaultSearchTemplates[key] ?? null,
      is_enabled: r.is_enabled !== undefined ? Boolean(r.is_enabled) : r.enabled !== undefined ? Boolean(r.enabled) : true,
    };
  });

  const apps: ApprovedAppRecord[] = appRows.map((r) => {
    const key = String(r.app_key || r.name || r.display_name || '').trim().toLowerCase().replace(/\s+/g, '_');
    return {
      app_key: key,
      display_name: String(r.display_name || r.name || r.app_key || ''),
      executable_path: String(r.executable_path || ''),
      launch_args: r.launch_args ? String(r.launch_args) : null,
      process_name: r.process_name ? String(r.process_name) : null,
      category: String(r.category || (key === 'project_folder' ? 'folder' : 'utility')),
      is_enabled: r.is_enabled !== undefined ? Boolean(r.is_enabled) : r.enabled !== undefined ? Boolean(r.enabled) : true,
      requires_confirmation: Boolean(r.requires_confirmation ?? false),
    };
  });

  return { settings, sites, apps };
}

function validateAndEnrichPlan(
  plan: StructuredActionPlan,
  settings: UserSettingsRow,
  sites: ApprovedSiteRecord[],
  apps: ApprovedAppRecord[]
): { allowed: boolean; error?: string; enrichedParams: Record<string, unknown> } {
  const params = { ...(plan.parameters || {}) };

  if (
    plan.actionType === 'open_website' ||
    plan.actionType === 'close_website' ||
    plan.actionType === 'search_website' ||
    plan.actionType === 'browser_read_page'
  ) {
    if (!settings.allow_browser_automation) {
      return {
        allowed: false,
        error: 'Browser automation is currently disabled in your Settings.',
        enrichedParams: params,
      };
    }

    if (plan.actionType === 'close_website') {
      return {
        allowed: true,
        enrichedParams: {
          ...params,
          siteKey: String(params.siteKey || plan.target || 'browser'),
          displayName: String(params.displayName || plan.target || 'Website'),
        },
      };
    }

    if (plan.actionType === 'browser_read_page') {
      const targetUrl = String(params.url || plan.target || '');
      if (!/^https?:\/\//i.test(targetUrl)) {
        return { allowed: false, error: 'Invalid URL for page reading.', enrichedParams: params };
      }
      return { allowed: true, enrichedParams: { ...params, url: targetUrl } };
    }

    const siteKey = String(params.siteKey || plan.target || '').trim().toLowerCase();
    const site = sites.find(
      (s) =>
        (s.site_key.toLowerCase() === siteKey || s.display_name.toLowerCase() === siteKey) &&
        Boolean(s.is_enabled)
    );
    if (site && site.url) {
      return {
        allowed: true,
        enrichedParams: {
          ...params,
          siteKey: site.site_key,
          displayName: site.display_name,
          url: site.url,
          searchUrlTemplate: site.search_url_template,
        },
      };
    }

    // Allow verified known websites and explicit user-supplied domains/URLs when browser automation is enabled
    const candidateUrl = String(params.url || '');
    if ((params.isKnownWebsite || params.isExplicitDomain) && /^https?:\/\//i.test(candidateUrl)) {
      return {
        allowed: true,
        enrichedParams: {
          ...params,
          displayName: String(params.displayName || plan.target || candidateUrl),
          url: candidateUrl,
        },
      };
    }

    return {
      allowed: false,
      error: `Website "${siteKey || 'unknown'}" is not configured or enabled in your Approved Websites allowlist.`,
      enrichedParams: params,
    };
  }

  if (plan.actionType === 'universal_launch') {
    if (!settings.allow_desktop_automation) {
      return {
        allowed: false,
        error: 'Desktop automation is currently disabled in your Settings.',
        enrichedParams: params,
      };
    }
    const query = String(params.query || plan.target || '').trim();
    if (!query || /[;&|`$<>]/.test(query)) {
      return {
        allowed: false,
        error: 'Invalid or unsafe application name.',
        enrichedParams: params,
      };
    }
    return {
      allowed: true,
      enrichedParams: {
        ...params,
        query,
        displayName: query,
      },
    };
  }

  if (plan.actionType === 'launch_app' || plan.actionType === 'open_folder' || plan.actionType === 'close_app') {
    if (!settings.allow_desktop_automation) {
      return {
        allowed: false,
        error: 'Desktop automation is currently disabled in your Settings.',
        enrichedParams: params,
      };
    }

    const appKey = String(params.appKey || plan.target || '').toLowerCase();
    const app = apps.find((a) => a.app_key.toLowerCase() === appKey && Boolean(a.is_enabled));
    if (app) {
      return {
        allowed: true,
        enrichedParams: {
          ...params,
          appKey: app.app_key,
          displayName: app.display_name,
          executablePath: app.executable_path,
          launchArgs: app.launch_args,
          processName: app.process_name,
          category: app.category,
        },
      };
    }

    // For universal close_app (e.g. "Close Chrome", "Close MySQL Workbench"), allow desktop agent to resolve safe non-system process
    if (plan.actionType === 'close_app') {
      const targetName = String(params.displayName || params.query || plan.target || '').trim();
      if (targetName && !/[;&|`$<>]/.test(targetName)) {
        return {
          allowed: true,
          enrichedParams: {
            ...params,
            displayName: targetName,
            query: targetName,
          },
        };
      }
    }

    return {
      allowed: false,
      error: `Application "${appKey || 'unknown'}" is not in your enabled Approved Applications allowlist.`,
      enrichedParams: params,
    };
  }

  return { allowed: true, enrichedParams: params };
}

async function executeAllowedAction(
  userId: string,
  commandId: string,
  actionType: ActionType,
  target: string | null,
  parameters: Record<string, unknown>,
  defaultReply: string,
  lang: string
): Promise<{
  status: 'success' | 'failed';
  reply: string;
  error?: string;
  data?: Record<string, unknown>;
  executedBy: 'backend' | 'desktop_agent';
  durationMs: number;
}> {
  const start = Date.now();

  if (actionType === 'chat_response' || actionType === 'system_info') {
    const failed = Boolean(parameters.setupRequired || parameters.aiError);
    return {
      status: failed ? 'failed' : 'success',
      reply: defaultReply,
      error: failed ? defaultReply : undefined,
      executedBy: 'backend',
      durationMs: Date.now() - start,
    };
  }

  if (actionType === 'stop_automation') {
    const stopRes = agentBridge.emergencyStop();
    return {
      status: stopRes.sent ? 'success' : 'failed',
      reply: stopRes.message,
      error: stopRes.sent ? undefined : stopRes.message,
      executedBy: 'desktop_agent',
      durationMs: Date.now() - start,
    };
  }

  if (actionType === 'blocked_action') {
    return {
      status: 'failed',
      reply: defaultReply,
      error: 'Blocked by JARVIS security policy.',
      executedBy: 'backend',
      durationMs: Date.now() - start,
    };
  }

  try {
    const execUpd = await buildSchemaAwareUpdate(
      'commands',
      { status: 'executing', executed_by: 'desktop_agent' },
      'id = ?',
      [commandId]
    );
    if (execUpd) await pool.execute(execUpd.sql, execUpd.values);

    const result = await agentBridge.executeTask({
      commandId,
      userId,
      actionType,
      target,
      parameters,
    });

    if (result.success) {
      const displayName = String(parameters.displayName || target || 'Task');
      let reply = result.message;
      if (!reply) {
        reply =
          lang === 'en'
            ? `${displayName} completed successfully.`
            : `${displayName} successful ga complete aindi.`;
      }
      return {
        status: 'success',
        reply,
        data: result.data,
        executedBy: 'desktop_agent',
        durationMs: result.durationMs || Date.now() - start,
      };
    }

    return {
      status: 'failed',
      reply: result.message || `Execution failed: ${result.error || 'Unknown error'}`,
      error: result.error || result.message,
      data: result.data,
      executedBy: 'desktop_agent',
      durationMs: result.durationMs || Date.now() - start,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Desktop agent execution failed.';
    return {
      status: 'failed',
      reply: errMsg,
      error: errMsg,
      executedBy: 'desktop_agent',
      durationMs: Date.now() - start,
    };
  }
}

export async function processUserMessage(params: {
  userId: string;
  conversationId?: string;
  message: string;
  inputMode: 'text' | 'voice';
}): Promise<CommandProcessResult> {
  const { userId, message, inputMode } = params;
  const { settings, sites, apps } = await loadUserContext(userId);

  let conversationId = params.conversationId;
  if (!conversationId) {
    conversationId = randomUUID();
    const title = message.trim().slice(0, 60) || 'New Conversation';
    const convIns = await buildSchemaAwareInsert('conversations', {
      id: conversationId,
      user_id: userId,
      title,
      language_mode: settings.language || 'te-en',
    });
    await pool.execute(convIns.sql, convIns.values);
  } else {
    const [ownedConv] = await pool.execute<RowDataPacket[]>(
      `SELECT id FROM conversations WHERE id = ? AND user_id = ? LIMIT 1`,
      [conversationId, userId]
    );
    if (ownedConv.length === 0) {
      throw new AppError('Conversation not found for this authenticated user.', 404);
    }
    await pool.execute(`UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?`, [
      conversationId,
      userId,
    ]).catch(() => undefined);
  }

  const userMessageId = randomUUID();
  const userMsgIns = await buildSchemaAwareInsert('messages', {
    id: userMessageId,
    conversation_id: conversationId,
    user_id: userId,
    role: 'user',
    content: message,
    input_mode: inputMode,
  });
  await pool.execute(userMsgIns.sql, userMsgIns.values);

  // Check if user is confirming or rejecting a pending confirmation via natural language ("yes", "confirm", "yes confirm to close VS code", "no", "cancel")
  const normalizedMsg = message.trim().toLowerCase();
  const isConfirmReply = /^(yes|yeah|yep|yup|ok|okay|confirm|approved?|proceed|do it|avunu|haa|ha)(\b|\s)/i.test(normalizedMsg);
  const isRejectReply = /^(no|nope|cancel|abort|don't|dont|vaddu|nahi)(\b|\s)/i.test(normalizedMsg);

  if (isConfirmReply || isRejectReply) {
    const [pendingRows] = await pool.execute<CommandRow[]>(
      `SELECT * FROM commands
       WHERE user_id = ? AND requires_confirmation = 1 AND status IN ('pending', 'queued')
       ORDER BY created_at DESC LIMIT 1`,
      [userId]
    );
    const pendingCmd = pendingRows[0];
    if (pendingCmd) {
      const outcome = await confirmPendingCommand(userId, pendingCmd.id, isConfirmReply);
      return {
        conversationId,
        commandId: pendingCmd.id,
        userMessageId,
        assistantMessageId: randomUUID(),
        plan: {
          detectedLanguage: 'en',
          intent: pendingCmd.intent || 'confirm_command',
          actionType: (pendingCmd.action_type || pendingCmd.tool_name || 'close_app') as ActionType,
          target: pendingCmd.target ?? null,
          parameters: {},
          requiresConfirmation: false,
          assistantReply: outcome.reply,
          confidence: 1,
        },
        status: outcome.status,
        requiresConfirmation: false,
        assistantReply: outcome.reply,
        executionData: 'executionData' in outcome ? outcome.executionData : undefined,
        usedProvider: 'confirmation_handler',
      };
    }
  }

  const [historyRows] = await pool.execute<RowDataPacket[]>(
    `SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY created_at DESC LIMIT 10`,
    [conversationId]
  );
  const history = historyRows
    .reverse()
    .filter((r) => r.role === 'user' || r.role === 'assistant')
    .map((r) => ({ role: r.role as 'user' | 'assistant', content: String(r.content) }));

  const { plan, usedProvider } = await planUserCommand({
    message,
    history,
    provider: settings.ai_provider,
    model: settings.ai_model,
    assistantName: settings.assistant_name,
    language: settings.language,
    sites,
    apps,
  });

  const validation = validateAndEnrichPlan(plan, settings, sites, apps);
  const effectiveActionType: ActionType = validation.allowed ? plan.actionType : 'blocked_action';
  const selectedToolName = selectToolName(effectiveActionType);
  const effectiveParameters = validation.enrichedParams;
  const requiresConfirmation =
    validation.allowed &&
    Boolean(settings.require_confirmation_sensitive) &&
    (plan.requiresConfirmation || effectiveActionType === 'close_app');

  const isSetupOrAiFailure = Boolean(plan.parameters?.setupRequired || plan.parameters?.aiError);
  const chatExecStatus: 'success' | 'failed' = isSetupOrAiFailure ? 'failed' : 'success';

  // If no tool is selected (normal conversational chat) and `commands.tool_name` is mandatory (NOT NULL),
  // do not invent a fake tool name or insert a dummy command row — persist the conversation messages cleanly.
  const toolNameRequired = await isColumnRequired('commands', 'tool_name');
  if (selectedToolName === null && toolNameRequired) {
    const assistantMessageId = randomUUID();
    const chatMsgIns = await buildSchemaAwareInsert('messages', {
      id: assistantMessageId,
      conversation_id: conversationId,
      user_id: userId,
      role: 'assistant',
      content: plan.assistantReply,
      input_mode: 'text',
      intent_json: JSON.stringify(plan),
      execution_status: chatExecStatus,
    });
    await pool.execute(chatMsgIns.sql, chatMsgIns.values);

    return {
      conversationId,
      commandId: null,
      userMessageId,
      assistantMessageId,
      plan,
      status: chatExecStatus,
      requiresConfirmation: false,
      assistantReply: plan.assistantReply,
      usedProvider,
    };
  }

  const commandId = randomUUID();
  const serializedParams = JSON.stringify(effectiveParameters);
  const cmdIns = await buildSchemaAwareInsert('commands', {
    id: commandId,
    user_id: userId,
    conversation_id: conversationId,
    raw_command: message,
    input_mode: inputMode,
    detected_language: plan.detectedLanguage,
    intent: plan.intent,
    tool_name: selectedToolName,
    action_type: effectiveActionType,
    target: plan.target,
    parameters_json: serializedParams,
    tool_args: serializedParams,
    requires_confirmation: requiresConfirmation,
    confirmation_status: requiresConfirmation ? 'pending' : 'not_required',
    status: requiresConfirmation ? 'pending' : 'executing',
  });
  await pool.execute(cmdIns.sql, cmdIns.values);

  await recordAutomationLog({
    userId,
    commandId,
    level: validation.allowed ? 'info' : 'security',
    source: 'ai',
    message: validation.allowed
      ? `Planned intent "${plan.intent}" (${effectiveActionType}) via ${usedProvider}`
      : `Blocked action "${plan.actionType}": ${validation.error}`,
    metadata: { target: plan.target, inputMode, detectedLanguage: plan.detectedLanguage },
  });

  if (requiresConfirmation) {
    const confirmReply = plan.assistantReply;
    const assistantMessageId = randomUUID();
    const confirmMsgIns = await buildSchemaAwareInsert('messages', {
      id: assistantMessageId,
      conversation_id: conversationId,
      user_id: userId,
      role: 'assistant',
      content: confirmReply,
      input_mode: 'text',
      intent_json: JSON.stringify({ ...plan, commandId }),
      execution_status: 'awaiting_confirmation',
    });
    await pool.execute(confirmMsgIns.sql, confirmMsgIns.values);

    agentBridge.emitActivity(userId, {
      commandId,
      intent: plan.intent,
      actionType: effectiveActionType,
      status: 'pending',
      message: confirmReply,
      timestamp: new Date().toISOString(),
    });

    return {
      conversationId,
      commandId,
      userMessageId,
      assistantMessageId,
      plan,
      status: 'pending',
      requiresConfirmation: true,
      confirmationReason: plan.confirmationReason || 'Please confirm this action before execution.',
      assistantReply: confirmReply,
      usedProvider,
    };
  }

  if (!validation.allowed) {
    const blockedReply = validation.error || plan.assistantReply;
    const failUpd = await buildSchemaAwareUpdate(
      'commands',
      { status: 'failed', result_message: blockedReply, error_message: validation.error || 'Blocked', duration_ms: 0 },
      'id = ?',
      [commandId]
    );
    if (failUpd) await pool.execute(failUpd.sql, failUpd.values);
    const assistantMessageId = randomUUID();
    const failMsgIns = await buildSchemaAwareInsert('messages', {
      id: assistantMessageId,
      conversation_id: conversationId,
      user_id: userId,
      role: 'assistant',
      content: blockedReply,
      input_mode: 'text',
      intent_json: JSON.stringify({ ...plan, commandId }),
      execution_status: 'failed',
    });
    await pool.execute(failMsgIns.sql, failMsgIns.values);

    agentBridge.emitActivity(userId, {
      commandId,
      intent: plan.intent,
      actionType: effectiveActionType,
      status: 'failed',
      message: blockedReply,
      timestamp: new Date().toISOString(),
    });

    return {
      conversationId,
      commandId,
      userMessageId,
      assistantMessageId,
      plan: { ...plan, actionType: 'blocked_action' },
      status: 'failed',
      requiresConfirmation: false,
      assistantReply: blockedReply,
      usedProvider,
    };
  }

  const execResult = await executeAllowedAction(
    userId,
    commandId,
    effectiveActionType,
    plan.target,
    effectiveParameters,
    plan.assistantReply,
    plan.detectedLanguage
  );

  const doneUpd = await buildSchemaAwareUpdate(
    'commands',
    {
      status: execResult.status,
      result_message: execResult.reply,
      error_message: execResult.error ?? null,
      executed_by: execResult.executedBy,
      duration_ms: execResult.durationMs,
    },
    'id = ?',
    [commandId]
  );
  if (doneUpd) await pool.execute(doneUpd.sql, doneUpd.values);

  await recordAutomationLog({
    userId,
    commandId,
    level: execResult.status === 'success' ? 'info' : 'error',
    source: execResult.executedBy === 'desktop_agent' ? 'desktop_agent' : 'backend',
    message: execResult.reply,
    metadata: { actionType: effectiveActionType, durationMs: execResult.durationMs },
  });

  const assistantMessageId = randomUUID();
  const doneMsgIns = await buildSchemaAwareInsert('messages', {
    id: assistantMessageId,
    conversation_id: conversationId,
    user_id: userId,
    role: 'assistant',
    content: execResult.reply,
    input_mode: 'text',
    intent_json: JSON.stringify({ ...plan, commandId }),
    execution_status: execResult.status,
  });
  await pool.execute(doneMsgIns.sql, doneMsgIns.values);

  agentBridge.emitActivity(userId, {
    commandId,
    intent: plan.intent,
    actionType: effectiveActionType,
    status: execResult.status,
    message: execResult.reply,
    timestamp: new Date().toISOString(),
  });

  return {
    conversationId,
    commandId,
    userMessageId,
    assistantMessageId,
    plan,
    status: execResult.status,
    requiresConfirmation: false,
    assistantReply: execResult.reply,
    executionData: execResult.data,
    usedProvider,
  };
}

export async function confirmPendingCommand(userId: string, commandId: string, approved: boolean) {
  const [rows] = await pool.execute<CommandRow[]>(
    `SELECT * FROM commands WHERE id = ? AND user_id = ? LIMIT 1`,
    [commandId, userId]
  );
  const cmd = rows[0];
  if (!cmd) {
    throw new Error('Command not found.');
  }
  const currentState = String(cmd.confirmation_status || cmd.status || '').toLowerCase();
  if (!['pending', 'queued'].includes(currentState)) {
    throw new Error(`Command is no longer awaiting confirmation (current: ${currentState || 'unknown'}).`);
  }

  if (!approved) {
    const cancelMsg = 'Action cancelled by user.';
    const cancelUpd = await buildSchemaAwareUpdate(
      'commands',
      { confirmation_status: 'rejected', confirmed: 0, status: 'cancelled', result_message: cancelMsg, result_summary: cancelMsg },
      'id = ?',
      [commandId]
    );
    if (cancelUpd) await pool.execute(cancelUpd.sql, cancelUpd.values);
    if (cmd.conversation_id) {
      const msgIns = await buildSchemaAwareInsert('messages', {
        id: randomUUID(),
        conversation_id: cmd.conversation_id,
        user_id: userId,
        role: 'assistant',
        content: cancelMsg,
        input_mode: 'text',
        execution_status: 'cancelled',
      });
      await pool.execute(msgIns.sql, msgIns.values);
    }
    await recordAutomationLog({
      userId,
      commandId,
      level: 'info',
      source: 'backend',
      message: `User rejected confirmation for ${cmd.action_type} (${cmd.target})`,
    });
    return { commandId, status: 'cancelled' as const, reply: cancelMsg };
  }

  const approveUpd = await buildSchemaAwareUpdate(
    'commands',
    { confirmation_status: 'approved', confirmed: 1, status: 'executing' },
    'id = ?',
    [commandId]
  );
  if (approveUpd) await pool.execute(approveUpd.sql, approveUpd.values);

  const rawParams = cmd.parameters_json ?? cmd.tool_args ?? null;
  let parsedParams: Record<string, unknown> =
    typeof rawParams === 'string'
      ? (JSON.parse(rawParams) as Record<string, unknown>)
      : rawParams || {};

  const resolvedActionType = (cmd.action_type || cmd.tool_name || 'chat_response') as ActionType;

  // If the commands table did not store parameters_json/tool_args, re-resolve target parameters from raw_command
  if (Object.keys(parsedParams).length === 0 && cmd.raw_command) {
    const { settings, sites, apps } = await loadUserContext(userId);
    const { plan } = await planUserCommand({
      message: cmd.raw_command,
      history: [],
      provider: 'local_rule_engine',
      model: settings.ai_model,
      assistantName: settings.assistant_name,
      language: settings.language,
      sites,
      apps,
    });
    const revalidated = validateAndEnrichPlan(plan, settings, sites, apps);
    parsedParams = revalidated.enrichedParams;
  }

  const execResult = await executeAllowedAction(
    userId,
    commandId,
    resolvedActionType,
    cmd.target ?? (parsedParams.displayName ? String(parsedParams.displayName) : null),
    parsedParams,
    'Confirmed action executed.',
    cmd.detected_language || 'en'
  );

  const finalUpd = await buildSchemaAwareUpdate(
    'commands',
    {
      status: execResult.status,
      result_message: execResult.reply,
      error_message: execResult.error ?? null,
      executed_by: execResult.executedBy,
      duration_ms: execResult.durationMs,
    },
    'id = ?',
    [commandId]
  );
  if (finalUpd) await pool.execute(finalUpd.sql, finalUpd.values);

  if (cmd.conversation_id) {
    const finalMsgIns = await buildSchemaAwareInsert('messages', {
      id: randomUUID(),
      conversation_id: cmd.conversation_id,
      user_id: userId,
      role: 'assistant',
      content: execResult.reply,
      input_mode: 'text',
      execution_status: execResult.status,
    });
    await pool.execute(finalMsgIns.sql, finalMsgIns.values);
  }

  await recordAutomationLog({
    userId,
    commandId,
    level: execResult.status === 'success' ? 'info' : 'error',
    source: 'desktop_agent',
    message: `Confirmed action result: ${execResult.reply}`,
  });

  agentBridge.emitActivity(userId, {
    commandId,
    intent: cmd.intent,
    actionType: cmd.action_type,
    status: execResult.status,
    message: execResult.reply,
    timestamp: new Date().toISOString(),
  });

  return {
    commandId,
    status: execResult.status,
    reply: execResult.reply,
    executionData: execResult.data,
  };
}
