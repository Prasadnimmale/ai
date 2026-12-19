'use client';

import { useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { AgentStatus, LiveActivityEvent } from '@/types';

const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:5000';

const DEFAULT_AGENT_STATUS: AgentStatus = {
  connected: false,
  agentId: null,
  hostname: null,
  platform: null,
  browserActive: false,
  busy: false,
  lastHeartbeat: null,
};

export function useJarvisSocket(token: string | null) {
  const [socketConnected, setSocketConnected] = useState(false);
  const [agentStatus, setAgentStatus] = useState<AgentStatus>(DEFAULT_AGENT_STATUS);
  const [liveActivities, setLiveActivities] = useState<LiveActivityEvent[]>([]);

  useEffect(() => {
    if (!token) return;

    const socket: Socket = io(SOCKET_URL, {
      auth: { token },
      reconnection: true,
      reconnectionDelay: 2000,
    });

    socket.on('connect', () => setSocketConnected(true));
    socket.on('disconnect', () => setSocketConnected(false));

    socket.on('system:agent_status', (status: AgentStatus) => {
      setAgentStatus(status);
    });

    socket.on('jarvis:activity', (event: LiveActivityEvent) => {
      setLiveActivities((prev) => [event, ...prev].slice(0, 20));
    });

    return () => {
      socket.disconnect();
    };
  }, [token]);

  return { socketConnected, agentStatus, liveActivities };
}
