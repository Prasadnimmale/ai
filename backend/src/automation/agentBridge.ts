import { Server as SocketIOServer, Socket } from 'socket.io';
import { env } from '../config/env';
import { AgentStatusSnapshot, AgentTaskPayload, AgentTaskResult } from '../types';

interface PendingTask {
  resolve: (result: AgentTaskResult) => void;
  reject: (err: Error) => void;
  timeout: NodeJS.Timeout;
}

class AgentBridge {
  private io: SocketIOServer | null = null;
  private agentSocket: Socket | null = null;
  private pendingTasks = new Map<string, PendingTask>();
  private status: AgentStatusSnapshot = {
    connected: false,
    agentId: null,
    hostname: null,
    platform: null,
    browserActive: false,
    busy: false,
    lastHeartbeat: null,
  };

  public initialize(io: SocketIOServer): void {
    this.io = io;

    const agentNs = io.of('/agent');
    agentNs.use((socket, next) => {
      const token = socket.handshake.auth?.token;
      if (token !== env.agentSecretToken) {
        return next(new Error('Unauthorized desktop agent token'));
      }
      return next();
    });

    agentNs.on('connection', (socket) => {
      const meta = socket.handshake.auth || {};
      this.agentSocket = socket;
      this.status = {
        connected: true,
        agentId: String(meta.agentId || 'windows-local-primary'),
        hostname: String(meta.hostname || 'Windows-PC'),
        platform: String(meta.platform || 'win32'),
        browserActive: false,
        busy: false,
        lastHeartbeat: new Date().toISOString(),
      };

      console.log(`[AgentBridge] Local Desktop Agent connected: ${this.status.agentId} (${this.status.hostname})`);
      this.broadcastAgentStatus();

      socket.on('agent:heartbeat', (payload: { browserActive?: boolean; busy?: boolean }) => {
        this.status = {
          ...this.status,
          connected: true,
          browserActive: Boolean(payload?.browserActive),
          busy: Boolean(payload?.busy),
          lastHeartbeat: new Date().toISOString(),
        };
        this.broadcastAgentStatus();
      });

      socket.on('agent:task_result', (result: AgentTaskResult) => {
        const pending = this.pendingTasks.get(result.commandId);
        if (pending) {
          clearTimeout(pending.timeout);
          this.pendingTasks.delete(result.commandId);
          pending.resolve(result);
        }
        this.status.busy = false;
        this.broadcastAgentStatus();
      });

      socket.on('disconnect', (reason) => {
        console.log(`[AgentBridge] Desktop Agent disconnected: ${reason}`);
        if (this.agentSocket?.id === socket.id) {
          this.agentSocket = null;
          this.status = {
            ...this.status,
            connected: false,
            busy: false,
            browserActive: false,
          };
          // Reject any in-flight tasks cleanly
          for (const [cmdId, pending] of this.pendingTasks.entries()) {
            clearTimeout(pending.timeout);
            pending.reject(new Error('Local Windows Desktop Agent disconnected during execution.'));
            this.pendingTasks.delete(cmdId);
          }
          this.broadcastAgentStatus();
        }
      });
    });
  }

  public getStatus(): AgentStatusSnapshot {
    return { ...this.status };
  }

  public broadcastAgentStatus(): void {
    this.io?.emit('system:agent_status', this.getStatus());
  }

  public emitActivity(userId: string, event: Record<string, unknown>): void {
    this.io?.to(`user:${userId}`).emit('jarvis:activity', event);
  }

  public async executeTask(payload: AgentTaskPayload, timeoutMs = 45000): Promise<AgentTaskResult> {
    if (!this.agentSocket || !this.status.connected) {
      throw new Error(
        'Local Windows Desktop Agent is not connected. Start the desktop agent locally (npm run dev:agent) to execute desktop and browser automations.'
      );
    }

    this.status.busy = true;
    this.broadcastAgentStatus();

    return new Promise<AgentTaskResult>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pendingTasks.delete(payload.commandId);
        this.status.busy = false;
        this.broadcastAgentStatus();
        reject(new Error('Desktop agent execution timed out.'));
      }, timeoutMs);

      this.pendingTasks.set(payload.commandId, { resolve, reject, timeout });
      this.agentSocket!.emit('agent:execute_task', payload);
    });
  }

  public emergencyStop(): { sent: boolean; message: string } {
    if (!this.agentSocket || !this.status.connected) {
      return { sent: false, message: 'Local Windows Desktop Agent is not connected.' };
    }

    this.agentSocket.emit('agent:emergency_stop', { timestamp: new Date().toISOString() });
    for (const [cmdId, pending] of this.pendingTasks.entries()) {
      clearTimeout(pending.timeout);
      pending.reject(new Error('Automation stopped immediately by Emergency Stop.'));
      this.pendingTasks.delete(cmdId);
    }
    this.status.busy = false;
    this.broadcastAgentStatus();
    return { sent: true, message: 'Emergency stop signal delivered to local Windows Desktop Agent.' };
  }
}

export const agentBridge = new AgentBridge();
