'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  Cpu,
  Laptop,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  OctagonAlert,
  Plus,
  ScrollText,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { api, getStoredToken, setStoredToken } from '@/services/api';
import { ChatMessage, Conversation, SettingsBundle, User } from '@/types';
import { useJarvisSocket } from '@/hooks/useJarvisSocket';
import { useVoiceAssistant } from '@/hooks/useVoiceAssistant';
import { AuthPortal } from '@/components/AuthPortal';
import { ChatWorkspace } from '@/components/ChatWorkspace';
import { DashboardView } from '@/components/DashboardView';
import { ActivityLogsView } from '@/components/ActivityLogsView';
import { SettingsView } from '@/components/SettingsView';
import { CoreState } from '@/components/JarvisCoreVisualizer';

type Tab = 'chat' | 'dashboard' | 'logs' | 'settings';

export default function JarvisAppPage() {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [activeTab, setActiveTab] = useState<Tab>('chat');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [settingsBundle, setSettingsBundle] = useState<SettingsBundle | null>(null);
  const [stopFeedback, setStopFeedback] = useState<string | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState<{
    commandId: string;
    message: string;
  } | null>(null);

  const { socketConnected, agentStatus, liveActivities } = useJarvisSocket(token);

  const language = settingsBundle?.settings?.language || 'te-en';
  const assistantName = settingsBundle?.settings?.assistant_name || 'JARVIS';

  // Restore session on mount
  useEffect(() => {
    const existingToken = getStoredToken();
    if (!existingToken) {
      setAuthChecked(true);
      return;
    }
    setToken(existingToken);
    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => {
        setStoredToken(null);
        setToken(null);
      })
      .finally(() => setAuthChecked(true));
  }, []);

  const refreshConversations = useCallback(async () => {
    const res = await api.getConversations();
    setConversations(res.conversations);
    return res.conversations;
  }, []);

  const loadConversation = useCallback(async (id: string) => {
    setActiveConvId(id);
    const data = await api.getConversationMessages(id);
    setMessages(data.messages);
  }, []);

  // Load initial user data after auth
  useEffect(() => {
    if (!user) return;
    api
      .getSettings()
      .then(setSettingsBundle)
      .catch(() => undefined);

    refreshConversations()
      .then((list) => {
        if (list.length > 0) {
          loadConversation(list[0].id);
        }
      })
      .catch(() => undefined);
  }, [user, refreshConversations, loadConversation]);

  const handleSendMessage = useCallback(
    async (text: string, inputMode: 'text' | 'voice') => {
      if (!text.trim()) return;
      setSending(true);
      const optimisticUserMsg: ChatMessage = {
        id: `temp-user-${Date.now()}`,
        conversation_id: activeConvId || '',
        role: 'user',
        content: text,
        input_mode: inputMode,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimisticUserMsg]);

      try {
        const res = await api.sendMessage({
          conversationId: activeConvId,
          message: text,
          inputMode,
        });

        setActiveConvId(res.conversationId);
        if (res.requiresConfirmation && res.commandId) {
          setPendingConfirmation({
            commandId: res.commandId,
            message: res.confirmationReason || res.assistantReply,
          });
        } else {
          setPendingConfirmation(null);
        }
        await loadConversation(res.conversationId);
        await refreshConversations();

        // Speak response using Web Speech Synthesis
        speakRef.current(res.assistantReply);
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Failed to process command.';
        setMessages((prev) => [
          ...prev,
          {
            id: `temp-err-${Date.now()}`,
            conversation_id: activeConvId || '',
            role: 'assistant',
            content: `Error: ${errMsg}`,
            input_mode: 'text',
            execution_status: 'failed',
            created_at: new Date().toISOString(),
          },
        ]);
      } finally {
        setSending(false);
      }
    },
    [activeConvId, loadConversation, refreshConversations]
  );

  const voice = useVoiceAssistant({
    language,
    voiceEnabled: Boolean(settingsBundle?.settings?.voice_enabled ?? true),
    voiceRate: Number(settingsBundle?.settings?.voice_rate ?? 1),
    voicePitch: Number(settingsBundle?.settings?.voice_pitch ?? 1),
    voiceName: settingsBundle?.settings?.voice_name ?? null,
    onFinalTranscript: (transcript) => {
      handleSendMessage(transcript, 'voice');
    },
  });

  const speakRef = { current: voice.speak };

  async function handleConfirmCommand(commandId: string, approved: boolean) {
    setPendingConfirmation(null);
    const res = await api.confirmCommand(commandId, approved);
    if (activeConvId) {
      await loadConversation(activeConvId);
    }
    voice.speak(res.reply);
  }

  async function handleEmergencyStop() {
    try {
      const res = await api.emergencyStop();
      setStopFeedback(res.message);
      setTimeout(() => setStopFeedback(null), 4000);
    } catch (err) {
      setStopFeedback(err instanceof Error ? err.message : 'Emergency stop failed.');
      setTimeout(() => setStopFeedback(null), 4000);
    }
  }

  async function handleLanguageChange(newLang: 'en-US' | 'te-IN' | 'te-en') {
    if (!settingsBundle) return;
    const updated = await api.updateSettings({ language: newLang });
    setSettingsBundle(updated);
  }

  function handleLogout() {
    voice.stopSpeaking();
    voice.stopListening();
    setStoredToken(null);
    setToken(null);
    setUser(null);
    setConversations([]);
    setMessages([]);
    setActiveConvId(undefined);
  }

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm tracking-widest text-cyan-300">
        INITIALIZING JARVIS CORE...
      </div>
    );
  }

  if (!user || !token) {
    return (
      <AuthPortal
        onAuthenticated={(authUser, authToken) => {
          setUser(authUser);
          setToken(authToken);
        }}
      />
    );
  }

  const coreState: CoreState = voice.isListening
    ? 'listening'
    : sending
    ? agentStatus.busy
      ? 'executing'
      : 'thinking'
    : voice.isSpeaking
    ? 'speaking'
    : 'idle';

  return (
    <div className="flex h-screen w-full overflow-hidden">
      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-cyan-500/15 bg-slate-950/95 backdrop-blur-xl transition-transform lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between border-b border-cyan-500/15 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/15 shadow-cyan-glow">
              <Bot className="h-5 w-5 text-cyan-300" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-[0.18em] text-white">{assistantName}</h1>
              <p className="text-[10px] text-cyan-300/80">AI Desktop Assistant</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="text-slate-400 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Live Status Indicators */}
        <div className="border-b border-cyan-500/10 px-4 py-3 space-y-2 text-[11px]">
          <div className="flex items-center justify-between rounded-lg bg-slate-900/70 px-3 py-1.5">
            <span className="flex items-center gap-1.5 text-slate-300">
              <Cpu className="h-3.5 w-3.5 text-cyan-400" /> Backend Hub
            </span>
            <span className={`font-semibold ${socketConnected ? 'text-emerald-400' : 'text-amber-400'}`}>
              {socketConnected ? 'ONLINE' : 'CONNECTING'}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-slate-900/70 px-3 py-1.5">
            <span className="flex items-center gap-1.5 text-slate-300">
              <Laptop className="h-3.5 w-3.5 text-blue-400" /> Windows Agent
            </span>
            <span className={`font-semibold ${agentStatus.connected ? 'text-emerald-400' : 'text-amber-400'}`}>
              {agentStatus.connected ? 'LINKED' : 'OFFLINE'}
            </span>
          </div>
        </div>

        {/* Primary Navigation */}
        <nav className="px-3 py-3 space-y-1">
          {[
            { id: 'chat' as Tab, label: 'Command Center', icon: MessageSquare },
            { id: 'dashboard' as Tab, label: 'Telemetry Dashboard', icon: LayoutDashboard },
            { id: 'logs' as Tab, label: 'Activity Logs', icon: ScrollText },
            { id: 'settings' as Tab, label: 'Settings & Allowlists', icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-medium transition ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-200 border border-cyan-400/30 shadow-cyan-glow'
                    : 'text-slate-400 hover:bg-slate-900/70 hover:text-slate-100'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Conversations List */}
        <div className="flex flex-1 flex-col overflow-hidden border-t border-cyan-500/10 px-3 py-3">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Conversations
            </span>
            <button
              type="button"
              onClick={() => {
                setActiveConvId(undefined);
                setMessages([]);
                setActiveTab('chat');
              }}
              className="flex items-center gap-1 rounded-md bg-cyan-500/15 px-2 py-1 text-[10px] font-semibold text-cyan-300 hover:bg-cyan-500/25"
            >
              <Plus className="h-3 w-3" /> New
            </button>
          </div>
          <div className="flex-1 overflow-y-auto space-y-1">
            {conversations.map((conv) => (
              <div
                key={conv.id}
                className={`group flex items-center justify-between rounded-lg px-2.5 py-2 text-xs transition ${
                  activeConvId === conv.id && activeTab === 'chat'
                    ? 'bg-slate-800/90 text-cyan-200'
                    : 'text-slate-400 hover:bg-slate-900/70 hover:text-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    loadConversation(conv.id);
                    setActiveTab('chat');
                    setMobileMenuOpen(false);
                  }}
                  className="flex-1 truncate text-left"
                >
                  {conv.title}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await api.deleteConversation(conv.id);
                    if (activeConvId === conv.id) {
                      setActiveConvId(undefined);
                      setMessages([]);
                    }
                    await refreshConversations();
                  }}
                  className="ml-2 opacity-0 transition group-hover:opacity-100 text-slate-500 hover:text-rose-400"
                  title="Delete conversation"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Emergency Stop & User Footer */}
        <div className="border-t border-cyan-500/15 p-3 space-y-2.5">
          <button
            type="button"
            onClick={handleEmergencyStop}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/25"
          >
            <OctagonAlert className="h-4 w-4" />
            Emergency Stop Automation
          </button>

          {stopFeedback && <p className="text-center text-[10px] text-amber-300">{stopFeedback}</p>}

          <div className="flex items-center justify-between rounded-xl bg-slate-900/70 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">{user.name}</p>
              <p className="truncate text-[10px] text-slate-400">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-300"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Container */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Mobile Header */}
        <header className="flex items-center justify-between border-b border-cyan-500/15 bg-slate-950/80 px-4 py-3 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="rounded-lg border border-cyan-500/25 p-2 text-cyan-300"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-bold tracking-[0.2em] text-cyan-300">{assistantName}</span>
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              agentStatus.connected ? 'bg-emerald-400 shadow-[0_0_10px_#34d399]' : 'bg-amber-400'
            }`}
          />
        </header>

        <div className="flex flex-1 overflow-hidden">
          {/* Primary Center Panel */}
          <main className="flex-1 overflow-hidden">
            {activeTab === 'chat' && (
              <ChatWorkspace
                assistantName={assistantName}
                messages={messages}
                loading={sending}
                coreState={coreState}
                isListening={voice.isListening}
                isSpeaking={voice.isSpeaking}
                interimTranscript={voice.interimTranscript}
                voiceSupported={voice.supported}
                voiceError={voice.error}
                language={language}
                onChangeLanguage={handleLanguageChange}
                onSendMessage={handleSendMessage}
                onConfirmCommand={handleConfirmCommand}
                pendingConfirmation={pendingConfirmation}
                onToggleListening={() => (voice.isListening ? voice.stopListening() : voice.startListening())}
                onStopSpeaking={voice.stopSpeaking}
                onClearVoiceError={voice.clearError}
              />
            )}
            {activeTab === 'dashboard' && <DashboardView liveAgentStatus={agentStatus} />}
            {activeTab === 'logs' && <ActivityLogsView />}
            {activeTab === 'settings' && (
              <SettingsView
                availableVoices={voice.availableVoices}
                onSettingsChanged={setSettingsBundle}
              />
            )}
          </main>

          {/* Right Live Telemetry & Recent Activity Panel (Desktop XL) */}
          {activeTab === 'chat' && (
            <aside className="hidden w-80 flex-col border-l border-cyan-500/15 bg-slate-950/55 p-4 xl:flex">
              <div className="mb-3 flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">
                  <Activity className="h-4 w-4" /> Live Automation Feed
                </span>
                <span
                  className={`h-2 w-2 rounded-full ${
                    agentStatus.connected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                  }`}
                />
              </div>

              <div className="glass-subtle mb-4 rounded-xl p-3 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-400">Agent Host</span>
                  <span className="font-mono text-slate-200">{agentStatus.hostname || 'Not connected'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Playwright Browser</span>
                  <span className={agentStatus.browserActive ? 'text-emerald-300' : 'text-slate-400'}>
                    {agentStatus.browserActive ? 'Active' : 'Standby'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Approved Sites</span>
                  <span className="text-cyan-300">
                    {settingsBundle?.approvedWebsites.filter((w) => w.is_enabled).length ?? 0}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Approved Apps</span>
                  <span className="text-cyan-300">
                    {settingsBundle?.approvedApplications.filter((a) => a.is_enabled).length ?? 0}
                  </span>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2.5">
                {liveActivities.length === 0 ? (
                  <p className="py-8 text-center text-[11px] text-slate-500">
                    Real-time command executions and security events will stream here.
                  </p>
                ) : (
                  liveActivities.map((ev, i) => (
                    <div
                      key={`${ev.commandId}-${i}`}
                      className="rounded-xl border border-slate-800/80 bg-slate-900/60 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] text-cyan-300">{ev.actionType}</span>
                        <span
                          className={`text-[10px] font-semibold uppercase ${
                            ev.status === 'success'
                              ? 'text-emerald-400'
                              : ev.status === 'failed'
                              ? 'text-rose-400'
                              : 'text-amber-300'
                          }`}
                        >
                          {ev.status}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-300 line-clamp-2">{ev.message}</p>
                      <p className="mt-1 text-[10px] text-slate-500">
                        {new Date(ev.timestamp).toLocaleTimeString()}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
