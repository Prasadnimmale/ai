'use client';

import { useEffect, useState } from 'react';
import { RefreshCw, Shield, TerminalSquare } from 'lucide-react';
import { api } from '@/services/api';
import { AutomationLog } from '@/types';

const LEVELS = ['all', 'info', 'warn', 'error', 'security'] as const;

export function ActivityLogsView() {
  const [logs, setLogs] = useState<AutomationLog[]>([]);
  const [level, setLevel] = useState<(typeof LEVELS)[number]>('all');
  const [loading, setLoading] = useState(true);

  async function fetchLogs(selectedLevel: string) {
    setLoading(true);
    try {
      const res = await api.getLogs(selectedLevel);
      setLogs(res.logs);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchLogs(level);
  }, [level]);

  return (
    <div className="h-full overflow-y-auto p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Automation &amp; Security Audit Logs</h1>
          <p className="text-xs text-slate-400">
            Every AI action plan, allowlist check, and desktop agent execution is persisted in MySQL.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {LEVELS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setLevel(lvl)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition ${
                level === lvl
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40'
                  : 'bg-slate-900/70 text-slate-400 border border-slate-800 hover:text-white'
              }`}
            >
              {lvl}
            </button>
          ))}
          <button
            type="button"
            onClick={() => fetchLogs(level)}
            className="rounded-lg border border-cyan-500/25 bg-slate-900/80 p-2 text-cyan-300 hover:bg-cyan-500/15"
            title="Refresh logs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="glass-card rounded-2xl p-4">
        {logs.length === 0 ? (
          <div className="flex flex-col items-center py-12 text-slate-500">
            <TerminalSquare className="h-8 w-8 mb-2 opacity-50" />
            <p className="text-xs">No logs found for this filter.</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {logs.map((log) => (
              <div
                key={log.id}
                className="flex flex-col gap-1.5 rounded-xl border border-slate-800/80 bg-slate-950/70 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`mt-0.5 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      log.level === 'security'
                        ? 'bg-amber-500/20 text-amber-300'
                        : log.level === 'error'
                        ? 'bg-rose-500/20 text-rose-300'
                        : log.level === 'warn'
                        ? 'bg-yellow-500/20 text-yellow-300'
                        : 'bg-cyan-500/15 text-cyan-300'
                    }`}
                  >
                    {log.level === 'security' && <Shield className="h-3 w-3" />}
                    {log.level}
                  </span>
                  <div>
                    <p className="text-xs text-slate-100">{log.message}</p>
                    <p className="mt-0.5 text-[10px] text-slate-500">
                      source: <span className="text-slate-300">{log.source}</span>
                      {log.command_id ? ` • command #${log.command_id}` : ''}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 text-[11px] text-slate-500">
                  {new Date(log.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
