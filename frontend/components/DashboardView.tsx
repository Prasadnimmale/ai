'use client';

import { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Cpu,
  Database,
  Globe,
  Laptop,
  Mic,
  RefreshCw,
  Terminal,
  XCircle,
} from 'lucide-react';
import { api } from '@/services/api';
import { AgentStatus, DashboardOverview } from '@/types';

interface Props {
  liveAgentStatus: AgentStatus;
}

export function DashboardView({ liveAgentStatus }: Props) {
  const [data, setData] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadDashboard() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getDashboardOverview();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading && !data) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-cyan-300">
        Loading JARVIS telemetry...
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-4 text-sm text-rose-200">
          {error}
        </div>
      </div>
    );
  }

  const metrics = data!.metrics;
  const agent = liveAgentStatus.connected ? liveAgentStatus : data!.agentStatus;
  const successRate =
    metrics.totalCommands > 0
      ? Math.round((metrics.successfulCommands / metrics.totalCommands) * 100)
      : 100;

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Command Center Telemetry</h1>
          <p className="text-xs text-slate-400">
            Real-time metrics for AI commands, voice history, and local Windows automation health.
          </p>
        </div>
        <button
          type="button"
          onClick={loadDashboard}
          className="flex items-center gap-2 rounded-xl border border-cyan-500/30 bg-slate-900/80 px-3.5 py-2 text-xs font-medium text-cyan-300 hover:bg-cyan-500/15"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Commands</span>
            <Terminal className="h-4 w-4 text-cyan-400" />
          </div>
          <p className="mt-2 text-3xl font-bold text-white">{metrics.totalCommands}</p>
          <p className="mt-1 text-[11px] text-cyan-300/80">{metrics.voiceCommands} via Voice Assistant</p>
        </div>

        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Successful</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-3xl font-bold text-emerald-300">{metrics.successfulCommands}</p>
          <p className="mt-1 text-[11px] text-slate-400">{successRate}% execution reliability</p>
        </div>

        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Failed / Blocked</span>
            <XCircle className="h-4 w-4 text-rose-400" />
          </div>
          <p className="mt-2 text-3xl font-bold text-rose-300">{metrics.failedCommands}</p>
          <p className="mt-1 text-[11px] text-slate-400">{metrics.pendingCommands} awaiting confirmation</p>
        </div>

        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Allowlist Policy</span>
            <Globe className="h-4 w-4 text-blue-400" />
          </div>
          <p className="mt-2 text-3xl font-bold text-white">
            {metrics.enabledWebsites + metrics.enabledApplications}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {metrics.enabledWebsites} sites &bull; {metrics.enabledApplications} desktop apps
          </p>
        </div>
      </div>

      {/* System Status Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="glass-subtle rounded-2xl p-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                agent.connected ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'
              }`}
            >
              <Laptop className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-white">Local Windows Agent</p>
              <p className={`text-xs ${agent.connected ? 'text-emerald-300' : 'text-amber-300'}`}>
                {agent.connected ? `Connected (${agent.hostname || 'Windows'})` : 'Offline — run desktop-agent locally'}
              </p>
            </div>
          </div>
        </div>

        <div className="glass-subtle rounded-2xl p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-white">AI Command Engine</p>
              <p className="text-xs text-cyan-300">
                Bilingual Core Ready
                {data!.aiStatus.openaiConfigured ? ' • OpenAI Active' : ''}
                {data!.aiStatus.geminiConfigured ? ' • Gemini Active' : ''}
              </p>
            </div>
          </div>
        </div>

        <div className="glass-subtle rounded-2xl p-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                data!.databaseStatus.connected ? 'bg-blue-500/15 text-blue-400' : 'bg-rose-500/15 text-rose-400'
              }`}
            >
              <Database className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-white">MySQL Database</p>
              <p className={`text-xs ${data!.databaseStatus.connected ? 'text-blue-300' : 'text-rose-300'}`}>
                {data!.databaseStatus.connected ? 'Connected & Persisting' : 'Disconnected'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Activities + Voice Command History */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="glass-card rounded-2xl p-5 xl:col-span-2">
          <div className="mb-4 flex items-center gap-2">
            <Activity className="h-4 w-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-white">Recent Command Activities</h2>
          </div>

          {data!.recentActivities.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">No commands executed yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-cyan-500/15 text-slate-400">
                    <th className="pb-2.5 font-medium">Command</th>
                    <th className="pb-2.5 font-medium">Action</th>
                    <th className="pb-2.5 font-medium">Status</th>
                    <th className="pb-2.5 font-medium">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {data!.recentActivities.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-900/40">
                      <td className="py-2.5 pr-3 text-slate-200">
                        <div className="flex items-center gap-1.5">
                          {item.input_mode === 'voice' && <Mic className="h-3 w-3 shrink-0 text-emerald-400" />}
                          <span className="truncate max-w-[240px]">{item.raw_command}</span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-cyan-300">{item.action_type}</td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            item.status === 'success'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : item.status === 'failed'
                              ? 'bg-rose-500/15 text-rose-300'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-slate-400">
                        {new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="glass-card rounded-2xl p-5">
          <div className="mb-4 flex items-center gap-2">
            <Mic className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">Voice Command History</h2>
          </div>

          {data!.voiceHistory.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              No voice commands recorded yet. Use the microphone button in Chat.
            </p>
          ) : (
            <div className="space-y-3">
              {data!.voiceHistory.map((item) => (
                <div key={item.id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                  <p className="text-xs font-medium text-white">&ldquo;{item.raw_command}&rdquo;</p>
                  <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400">
                    <span className="uppercase text-cyan-300">{item.detected_language}</span>
                    <span>{new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
