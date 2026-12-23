import { io, Socket } from 'socket.io-client';
import { agentConfig } from '../config';
import {
  closeApprovedApplication,
  launchApprovedApplication,
  openApprovedFolder,
} from '../applications/appController';
import { executeUniversalLaunch } from '../applications/universalLauncher';
import { playwrightController } from '../browser/playwrightController';

interface AgentTaskPayload {
  commandId: string;
  userId: string;
  actionType: string;
  target: string | null;
  parameters: Record<string, unknown>;
}

export function startDesktopAgent(): Socket {
  const socket = io(`${agentConfig.backendUrl}/agent`, {
    auth: {
      token: agentConfig.agentSecretToken,
      agentId: agentConfig.agentId,
      hostname: agentConfig.hostname,
      platform: agentConfig.platform,
    },
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 2000,
    reconnectionDelayMax: 10000,
  });

  let busy = false;

  const heartbeatInterval = setInterval(() => {
    if (socket.connected) {
      socket.emit('agent:heartbeat', {
        browserActive: playwrightController.isBrowserActive(),
        busy,
      });
    }
  }, 5000);

  socket.on('connect', () => {
    console.log(
      `[JARVIS Desktop Agent] Connected to ${agentConfig.backendUrl}/agent as "${agentConfig.agentId}" (${agentConfig.hostname})`
    );
    socket.emit('agent:heartbeat', {
      browserActive: playwrightController.isBrowserActive(),
      busy,
    });
  });

  socket.on('connect_error', (err) => {
    console.error(`[JARVIS Desktop Agent] Connection error: ${err.message}`);
  });

  socket.on('disconnect', (reason) => {
    console.warn(`[JARVIS Desktop Agent] Disconnected (${reason}). Reconnecting...`);
  });

  socket.on('agent:emergency_stop', async () => {
    console.warn('[JARVIS Desktop Agent] EMERGENCY STOP received! Aborting active browser automation.');
    await playwrightController.emergencyStop();
    busy = false;
    socket.emit('agent:heartbeat', { browserActive: false, busy: false });
  });

  socket.on('agent:execute_task', async (task: AgentTaskPayload) => {
    const start = Date.now();
    busy = true;
    console.log(`[JARVIS Desktop Agent] Executing task #${task.commandId}: ${task.actionType} -> ${task.target}`);

    let outcome: { success: boolean; message: string; data?: Record<string, unknown>; error?: string };

    try {
      switch (task.actionType) {
        case 'open_website':
          outcome = await playwrightController.openWebsite({
            displayName: String(task.parameters.displayName || task.target || 'Website'),
            url: String(task.parameters.url || ''),
          });
          break;

        case 'close_website':
          outcome = await playwrightController.closeWebsite({
            siteKey: String(task.parameters.siteKey || task.target || 'browser'),
            displayName: String(task.parameters.displayName || task.target || 'Website'),
            url: task.parameters.url ? String(task.parameters.url) : undefined,
          });
          break;

        case 'search_website':
          outcome = await playwrightController.searchWebsite({
            displayName: String(task.parameters.displayName || task.target || 'Website'),
            url: String(task.parameters.url || ''),
            searchUrlTemplate: task.parameters.searchUrlTemplate
              ? String(task.parameters.searchUrlTemplate)
              : null,
            query: String(task.parameters.query || ''),
          });
          break;

        case 'browser_read_page':
          outcome = await playwrightController.readPublicPage({
            url: String(task.parameters.url || task.target || ''),
          });
          break;

        case 'launch_app':
          outcome = await launchApprovedApplication({
            displayName: String(task.parameters.displayName || task.target || 'Application'),
            executablePath: String(task.parameters.executablePath || ''),
            launchArgs: task.parameters.launchArgs ? String(task.parameters.launchArgs) : null,
          });
          break;

        case 'open_folder':
          outcome = await openApprovedFolder({
            displayName: String(task.parameters.displayName || 'Project Folder'),
            folderPath: task.parameters.launchArgs ? String(task.parameters.launchArgs) : null,
          });
          break;

        case 'universal_launch':
          outcome = await executeUniversalLaunch({
            query: String(task.parameters.query || task.target || ''),
            webFallbackUrl: task.parameters.webFallbackUrl ? String(task.parameters.webFallbackUrl) : null,
            webFallbackName: task.parameters.webFallbackName ? String(task.parameters.webFallbackName) : null,
            suggestedWebsites: Array.isArray(task.parameters.suggestedWebsites)
              ? task.parameters.suggestedWebsites.map(String)
              : undefined,
          });
          break;

        case 'close_app':
          outcome = await closeApprovedApplication({
            displayName: String(task.parameters.displayName || task.target || 'Application'),
            processName: task.parameters.processName ? String(task.parameters.processName) : null,
          });
          break;

        default:
          outcome = {
            success: false,
            message: `Unsupported desktop agent action: ${task.actionType}`,
            error: 'Unsupported actionType',
          };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected desktop agent error';
      outcome = { success: false, message: msg, error: msg };
    } finally {
      busy = false;
    }

    socket.emit('agent:task_result', {
      commandId: task.commandId,
      success: outcome.success,
      message: outcome.message,
      data: outcome.data,
      error: outcome.error,
      durationMs: Date.now() - start,
    });
  });

  process.on('SIGINT', async () => {
    clearInterval(heartbeatInterval);
    await playwrightController.emergencyStop();
    socket.disconnect();
    process.exit(0);
  });

  return socket;
}
