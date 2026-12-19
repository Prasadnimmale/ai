'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle2,
  Cpu,
  Loader2,
  Mic,
  MicOff,
  Send,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { ChatMessage } from '@/types';
import { CoreState, JarvisCoreVisualizer } from './JarvisCoreVisualizer';

const QUICK_COMMANDS = [
  'Open YouTube',
  'YouTube lo Java tutorials search cheyi',
  'Search React tutorials on YouTube',
  'Open VS Code',
  'Open Notepad',
  'Open my project folder',
  "Tell me today's date",
  'What is JavaScript?',
];

interface Props {
  assistantName: string;
  messages: ChatMessage[];
  loading: boolean;
  coreState: CoreState;
  isListening: boolean;
  isSpeaking: boolean;
  interimTranscript: string;
  voiceSupported: boolean;
  voiceError: string | null;
  language: 'en-US' | 'te-IN' | 'te-en';
  onChangeLanguage: (lang: 'en-US' | 'te-IN' | 'te-en') => void;
  onSendMessage: (text: string, inputMode: 'text' | 'voice') => Promise<void>;
  onConfirmCommand: (commandId: string, approved: boolean) => Promise<void>;
  pendingConfirmation?: { commandId: string; message: string } | null;
  onToggleListening: () => void;
  onStopSpeaking: () => void;
  onClearVoiceError: () => void;
}

export function ChatWorkspace({
  assistantName,
  messages,
  loading,
  coreState,
  isListening,
  isSpeaking,
  interimTranscript,
  voiceSupported,
  voiceError,
  language,
  onChangeLanguage,
  onSendMessage,
  onConfirmCommand,
  pendingConfirmation,
  onToggleListening,
  onStopSpeaking,
  onClearVoiceError,
}: Props) {
  const [input, setInput] = useState('');
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || loading) return;
    setInput('');
    await onSendMessage(trimmed, 'text');
  }

  async function handleConfirm(commandId: string, approved: boolean) {
    setConfirmingId(commandId);
    try {
      await onConfirmCommand(commandId, approved);
    } finally {
      setConfirmingId(null);
    }
  }

  return (
    <div className="flex h-full flex-col">
      {/* Top Visualizer Strip */}
      <div className="border-b border-cyan-500/15 px-6 py-4">
        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex items-center gap-4">
            <JarvisCoreVisualizer state={coreState} assistantName={assistantName} compact />
            <div className="hidden sm:block">
              <div className="flex items-center gap-2">
                <span className="rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-cyan-300">
                  BILINGUAL AI ENGINE
                </span>
                <span className="text-xs text-slate-400">English &amp; Telugu-English</span>
              </div>
              <p className="mt-1.5 max-w-md text-xs text-slate-400">
                Speak or type natural commands to open approved websites, search YouTube/Google via Playwright, or launch Windows desktop apps.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value as 'en-US' | 'te-IN' | 'te-en')}
              aria-label="Voice Language Mode"
              className="rounded-xl border border-cyan-500/25 bg-slate-950/80 px-3 py-1.5 text-xs text-cyan-200 outline-none focus:border-cyan-400"
            >
              <option value="te-en">Telugu + English (Tenglish)</option>
              <option value="en-US">English (US)</option>
              <option value="te-IN">Telugu (IN)</option>
            </select>

            {isSpeaking && (
              <button
                type="button"
                onClick={onStopSpeaking}
                className="flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 text-xs text-cyan-200 hover:bg-cyan-500/25"
              >
                <VolumeX className="h-3.5 w-3.5" />
                Mute
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        {messages.length === 0 ? (
          <div className="mx-auto flex max-w-2xl flex-col items-center justify-center py-8 text-center">
            <Sparkles className="h-7 w-7 text-cyan-400" />
            <h2 className="mt-3 text-lg font-semibold text-white">
              Welcome back. How can {assistantName} assist you today?
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Try clicking any command below or press the microphone button to speak in English or Telugu-English.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {QUICK_COMMANDS.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  disabled={loading}
                  onClick={() => onSendMessage(cmd, 'text')}
                  className="rounded-full border border-cyan-500/25 bg-slate-900/70 px-3.5 py-1.5 text-xs text-cyan-200 transition hover:border-cyan-400 hover:bg-cyan-500/15"
                >
                  {cmd}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-4">
            <AnimatePresence initial={false}>
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                const awaitingConfirm =
                  !isUser &&
                  msg.execution_status === 'awaiting_confirmation' &&
                  typeof msg.intent_json?.commandId === 'string';

                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                        isUser
                          ? 'bg-gradient-to-br from-cyan-600/80 to-blue-700/80 text-white shadow-blue-glow'
                          : 'glass-subtle text-slate-100'
                      }`}
                    >
                      <div className="mb-1 flex items-center justify-between gap-4 text-[10px] opacity-75">
                        <span className="flex items-center gap-1 font-semibold uppercase tracking-wider">
                          {isUser ? (
                            <>
                              {msg.input_mode === 'voice' && <Mic className="h-3 w-3 text-emerald-300" />}
                              You
                            </>
                          ) : (
                            <>
                              <Cpu className="h-3 w-3 text-cyan-400" />
                              {assistantName}
                            </>
                          )}
                        </span>
                        <span>
                          {new Date(msg.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>

                      <p className="whitespace-pre-wrap text-sm leading-relaxed">{msg.content}</p>

                      {/* Structured Action Plan Metadata */}
                      {!isUser && msg.intent_json && msg.intent_json.actionType !== 'chat_response' && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-cyan-500/15 pt-2 text-[11px]">
                          <span className="rounded-md bg-slate-950/80 px-2 py-0.5 font-mono text-cyan-300">
                            {msg.intent_json.actionType}
                          </span>
                          {msg.intent_json.target && (
                            <span className="rounded-md bg-slate-950/80 px-2 py-0.5 text-slate-300">
                              target: {msg.intent_json.target}
                            </span>
                          )}
                          {msg.execution_status && (
                            <span
                              className={`flex items-center gap-1 rounded-md px-2 py-0.5 font-medium ${
                                msg.execution_status === 'success'
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : msg.execution_status === 'failed'
                                  ? 'bg-rose-500/15 text-rose-300'
                                  : msg.execution_status === 'awaiting_confirmation'
                                  ? 'bg-amber-500/15 text-amber-300'
                                  : 'bg-slate-800 text-slate-300'
                              }`}
                            >
                              {msg.execution_status === 'success' && <CheckCircle2 className="h-3 w-3" />}
                              {msg.execution_status === 'failed' && <XCircle className="h-3 w-3" />}
                              {msg.execution_status === 'awaiting_confirmation' && (
                                <ShieldAlert className="h-3 w-3" />
                              )}
                              {msg.execution_status}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Confirmation Controls */}
                      {awaitingConfirm && (
                        <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-950/30 p-2.5">
                          <button
                            type="button"
                            disabled={confirmingId === msg.intent_json?.commandId}
                            onClick={() => handleConfirm(msg.intent_json!.commandId!, true)}
                            className="flex items-center gap-1.5 rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-300 border border-emerald-400/40 hover:bg-emerald-500/30 disabled:opacity-50"
                          >
                            {confirmingId === msg.intent_json?.commandId ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            )}
                            Approve &amp; Execute
                          </button>
                          <button
                            type="button"
                            disabled={confirmingId === msg.intent_json?.commandId}
                            onClick={() => handleConfirm(msg.intent_json!.commandId!, false)}
                            className="flex items-center gap-1.5 rounded-lg bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-300 border border-rose-400/40 hover:bg-rose-500/30 disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>

            {loading && (
              <div className="flex justify-start">
                <div className="glass-subtle flex items-center gap-2.5 rounded-2xl px-4 py-3 text-xs text-cyan-300">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Processing command &amp; coordinating automation...</span>
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Pending Confirmation Bar (always visible even if DB messages table omits intent_json) */}
      {pendingConfirmation && (
        <div className="mx-4 mb-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/40 bg-amber-950/50 px-4 py-2.5 sm:mx-6">
          <div className="flex items-center gap-2 text-xs text-amber-200">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
            <span>{pendingConfirmation.message}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={confirmingId === pendingConfirmation.commandId}
              onClick={() => handleConfirm(pendingConfirmation.commandId, true)}
              className="flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-50"
            >
              {confirmingId === pendingConfirmation.commandId ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              Approve &amp; Execute
            </button>
            <button
              type="button"
              disabled={confirmingId === pendingConfirmation.commandId}
              onClick={() => handleConfirm(pendingConfirmation.commandId, false)}
              className="flex items-center gap-1.5 rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/30 disabled:opacity-50"
            >
              <XCircle className="h-3.5 w-3.5" />
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Voice Error / Live Interim Transcript */}
      <div className="px-4 sm:px-6">
        {voiceError && (
          <div className="mb-2 flex items-center justify-between rounded-xl border border-rose-500/40 bg-rose-950/50 px-3.5 py-2 text-xs text-rose-200">
            <span>{voiceError}</span>
            <button type="button" onClick={onClearVoiceError} className="ml-3 text-rose-300 hover:text-white">
              Dismiss
            </button>
          </div>
        )}

        {isListening && (
          <div className="mb-2 flex items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-950/40 px-3.5 py-2 text-xs text-emerald-200">
            <Volume2 className="h-4 w-4 animate-pulse text-emerald-400" />
            <span>{interimTranscript ? `Hearing: "${interimTranscript}"` : 'Listening... Speak your command now.'}</span>
          </div>
        )}
      </div>

      {/* Input & Voice Activation Bar */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-cyan-500/15 bg-slate-950/70 px-4 py-3.5 sm:px-6"
      >
        <div className="mx-auto flex max-w-3xl items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleListening}
            disabled={!voiceSupported || loading}
            title={voiceSupported ? 'Start / Stop Voice Recognition' : 'Voice recognition requires Chrome or Edge'}
            className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition ${
              isListening
                ? 'border-emerald-400 bg-emerald-500/25 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.4)]'
                : 'border-cyan-500/30 bg-slate-900/90 text-cyan-300 hover:border-cyan-400 hover:bg-cyan-500/15'
            } disabled:opacity-40`}
          >
            {isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ask ${assistantName} in English or Telugu-English (e.g., "YouTube lo Java tutorials search cheyi")...`}
            className="h-11 flex-1 rounded-xl border border-cyan-500/25 bg-slate-900/80 px-4 text-sm text-white placeholder-slate-500 outline-none transition focus:border-cyan-400"
          />

          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="flex h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 text-sm font-semibold text-white shadow-cyan-glow transition hover:brightness-110 disabled:opacity-45"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Execute</span>
          </button>
        </div>
      </form>
    </div>
  );
}
