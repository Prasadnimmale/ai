'use client';

import { useEffect, useState } from 'react';
import {
  AppWindow,
  Check,
  Cpu,
  Globe,
  KeyRound,
  Loader2,
  PlugZap,
  Plus,
  Save,
  ShieldCheck,
  Sliders,
  Trash2,
  Volume2,
} from 'lucide-react';
import { api } from '@/services/api';
import { SettingsBundle } from '@/types';

interface Props {
  availableVoices: SpeechSynthesisVoice[];
  onSettingsChanged: (bundle: SettingsBundle) => void;
}

export function SettingsView({ availableVoices, onSettingsChanged }: Props) {
  const [bundle, setBundle] = useState<SettingsBundle | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Dedicated AI Provider Configuration state (API key is write-only, never returned from server)
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [savingAi, setSavingAi] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [aiStatusBanner, setAiStatusBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Add Website Form
  const [siteKey, setSiteKey] = useState('');
  const [siteName, setSiteName] = useState('');
  const [siteUrl, setSiteUrl] = useState('');
  const [siteSearch, setSiteSearch] = useState('');

  // Add Application Form
  const [appKey, setAppKey] = useState('');
  const [appName, setAppName] = useState('');
  const [appExec, setAppExec] = useState('');
  const [appProcess, setAppProcess] = useState('');
  const [appArgs, setAppArgs] = useState('');

  async function loadSettings() {
    try {
      const data = await api.getSettings();
      setBundle(data);
      onSettingsChanged(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settings.');
    }
  }

  useEffect(() => {
    loadSettings();
  }, []);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!bundle) return;
    setSaving(true);
    setError(null);
    try {
      const s = bundle.settings;
      const updated = await api.updateSettings({
        assistant_name: s.assistant_name,
        ai_provider: s.ai_provider,
        ai_model: s.ai_model,
        voice_enabled: Boolean(s.voice_enabled),
        voice_rate: Number(s.voice_rate),
        voice_pitch: Number(s.voice_pitch),
        voice_name: s.voice_name,
        language: s.language,
        theme: s.theme,
        allow_browser_automation: Boolean(s.allow_browser_automation),
        allow_desktop_automation: Boolean(s.allow_desktop_automation),
        require_confirmation_sensitive: Boolean(s.require_confirmation_sensitive),
        allow_screen_capture: Boolean(s.allow_screen_capture),
      });
      setBundle(updated);
      onSettingsChanged(updated);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAiProvider(e: React.FormEvent) {
    e.preventDefault();
    if (!bundle) return;
    setSavingAi(true);
    setAiStatusBanner(null);
    setError(null);
    try {
      const res = await api.saveAiProvider({
        provider: bundle.settings.ai_provider,
        model: bundle.settings.ai_model,
        apiKey: apiKeyInput.trim() || undefined,
      });
      setApiKeyInput('');
      const updatedBundle: SettingsBundle = {
        ...bundle,
        settings: res.settings,
        aiServiceStatus: res.aiServiceStatus,
      };
      setBundle(updatedBundle);
      onSettingsChanged(updatedBundle);
      setAiStatusBanner({
        type: 'success',
        text: `Saved ${bundle.settings.ai_provider.toUpperCase()} configuration securely to backend/.env.`,
      });
    } catch (err) {
      setAiStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save AI provider configuration.',
      });
    } finally {
      setSavingAi(false);
    }
  }

  async function handleTestAiConnection() {
    if (!bundle || bundle.settings.ai_provider === 'local_rule_engine') return;
    setTestingAi(true);
    setAiStatusBanner(null);
    try {
      const res = await api.testAiProvider({
        provider: bundle.settings.ai_provider,
        model: bundle.settings.ai_model,
      });
      setAiStatusBanner({
        type: res.connected ? 'success' : 'error',
        text: `${res.message} (${res.latencyMs}ms)`,
      });
    } catch (err) {
      setAiStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Connection test failed.',
      });
    } finally {
      setTestingAi(false);
    }
  }

  async function handleAddWebsite(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api.addWebsite({
        site_key: siteKey,
        display_name: siteName,
        url: siteUrl,
        search_url_template: siteSearch || null,
        category: 'other',
      });
      setSiteKey('');
      setSiteName('');
      setSiteUrl('');
      setSiteSearch('');
      await loadSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add website.');
    }
  }

  async function handleAddApp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api.addApplication({
        app_key: appKey,
        display_name: appName,
        executable_path: appExec,
        launch_args: appArgs || null,
        process_name: appProcess || null,
        category: 'utility',
        requires_confirmation: false,
      });
      setAppKey('');
      setAppName('');
      setAppExec('');
      setAppProcess('');
      setAppArgs('');
      await loadSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add application.');
    }
  }

  if (!bundle) {
    return <div className="p-6 text-sm text-cyan-300">Loading JARVIS settings...</div>;
  }

  const s = bundle.settings;

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Assistant &amp; Security Settings</h1>
        <p className="text-xs text-slate-400">
          Configure AI providers, voice synthesis, permissions, and strict website/application allowlists. API keys are kept strictly on the backend server.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Dedicated AI Provider Configuration Card */}
      <form onSubmit={handleSaveAiProvider} className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Cpu className="h-4 w-4 text-cyan-400" /> AI Provider Configuration (OpenAI &amp; Google Gemini)
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-400">
              API keys are written securely to <code className="text-cyan-300">backend/.env</code> and never returned to the browser.
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px]">
            <span
              className={`rounded-full px-2.5 py-0.5 font-semibold ${
                bundle.aiServiceStatus.openaiConfigured && bundle.aiServiceStatus.openaiKeyValidFormat !== false
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30'
                  : bundle.aiServiceStatus.openaiConfigured
                  ? 'bg-amber-500/15 text-amber-300 border border-amber-400/30'
                  : 'bg-slate-800 text-slate-400 border border-slate-700'
              }`}
            >
              OpenAI:{' '}
              {bundle.aiServiceStatus.openaiConfigured
                ? bundle.aiServiceStatus.openaiKeyValidFormat === false
                  ? 'Invalid Key (needs sk-...)'
                  : 'Configured'
                : 'Not Set'}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 font-semibold ${
                bundle.aiServiceStatus.geminiConfigured && bundle.aiServiceStatus.geminiKeyValidFormat !== false
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30'
                  : bundle.aiServiceStatus.geminiConfigured
                  ? 'bg-amber-500/15 text-amber-300 border border-amber-400/30'
                  : 'bg-slate-800 text-slate-400 border border-slate-700'
              }`}
            >
              Gemini:{' '}
              {bundle.aiServiceStatus.geminiConfigured
                ? bundle.aiServiceStatus.geminiKeyValidFormat === false
                  ? 'Invalid Key (needs AIza...)'
                  : 'Configured'
                : 'Not Set'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-cyan-300">Active AI Provider</label>
            <select
              value={s.ai_provider}
              onChange={(e) => {
                const nextProvider = e.target.value as 'local_rule_engine' | 'openai' | 'gemini';
                const nextModel =
                  nextProvider === 'gemini'
                    ? bundle.aiServiceStatus.defaultGeminiModel
                    : nextProvider === 'openai'
                    ? bundle.aiServiceStatus.defaultOpenaiModel
                    : s.ai_model;
                setBundle({
                  ...bundle,
                  settings: { ...s, ai_provider: nextProvider, ai_model: nextModel },
                });
                setAiStatusBanner(null);
              }}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2 text-sm text-white outline-none focus:border-cyan-400"
            >
              <option value="openai">OpenAI (Official SDK)</option>
              <option value="gemini">Google Gemini</option>
              <option value="local_rule_engine">Local Bilingual NLU (Offline Basic Commands)</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-cyan-300">Model</label>
            <input
              type="text"
              value={s.ai_model}
              onChange={(e) => setBundle({ ...bundle, settings: { ...s, ai_model: e.target.value } })}
              placeholder={s.ai_provider === 'gemini' ? 'gemini-2.0-flash' : 'gpt-4o-mini'}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2 text-sm text-white outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
              <KeyRound className="h-3.5 w-3.5" />
              {s.ai_provider === 'gemini' ? 'Gemini API Key' : s.ai_provider === 'openai' ? 'OpenAI API Key' : 'API Key (Optional)'}
            </label>
            <input
              type="password"
              autoComplete="off"
              disabled={s.ai_provider === 'local_rule_engine'}
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder={
                s.ai_provider === 'local_rule_engine'
                  ? 'Not required for local fallback'
                  : s.ai_provider === 'gemini'
                  ? 'Paste Gemini key starting with AIza...'
                  : 'Paste OpenAI secret key starting with sk-...'
              }
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-cyan-400 disabled:opacity-45"
            />
          </div>
        </div>

        {aiStatusBanner && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs ${
              aiStatusBanner.type === 'success'
                ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
                : 'border-rose-500/40 bg-rose-950/40 text-rose-200'
            }`}
          >
            {aiStatusBanner.text}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={savingAi}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-cyan-glow hover:brightness-110 disabled:opacity-50"
          >
            {savingAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save Provider &amp; Key
          </button>

          <button
            type="button"
            disabled={testingAi || s.ai_provider === 'local_rule_engine'}
            onClick={handleTestAiConnection}
            className="flex items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-45"
          >
            {testingAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlugZap className="h-3.5 w-3.5" />}
            Test Connection
          </button>
        </div>
      </form>

      {/* Core Settings Form */}
      <form onSubmit={handleSaveSettings} className="glass-card rounded-2xl p-5 space-y-6">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
              <Sliders className="h-3.5 w-3.5" /> Assistant Name
            </label>
            <input
              type="text"
              value={s.assistant_name}
              onChange={(e) => setBundle({ ...bundle, settings: { ...s, assistant_name: e.target.value } })}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2 text-sm text-white outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-cyan-300">Primary Language</label>
            <select
              value={s.language}
              onChange={(e) =>
                setBundle({
                  ...bundle,
                  settings: { ...s, language: e.target.value as 'en-US' | 'te-IN' | 'te-en' },
                })
              }
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2 text-sm text-white outline-none focus:border-cyan-400"
            >
              <option value="te-en">Telugu-English Mixed (Tenglish)</option>
              <option value="en-US">English (US)</option>
              <option value="te-IN">Telugu (India)</option>
            </select>
          </div>
        </div>

        {/* Voice Settings */}
        <div className="border-t border-cyan-500/15 pt-5">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
            <Volume2 className="h-4 w-4 text-cyan-400" /> Voice Synthesis Settings
          </h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <label className="flex items-center gap-2.5 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={Boolean(s.voice_enabled)}
                onChange={(e) => setBundle({ ...bundle, settings: { ...s, voice_enabled: e.target.checked } })}
                className="h-4 w-4 accent-cyan-400"
              />
              Enable Spoken Responses (TTS)
            </label>

            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Speech Speed ({s.voice_rate}x)</label>
              <input
                type="range"
                min={0.6}
                max={1.6}
                step={0.1}
                value={Number(s.voice_rate)}
                onChange={(e) => setBundle({ ...bundle, settings: { ...s, voice_rate: Number(e.target.value) } })}
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Browser Voice</label>
              <select
                value={s.voice_name || ''}
                onChange={(e) => setBundle({ ...bundle, settings: { ...s, voice_name: e.target.value || null } })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="">System Default</option>
                {availableVoices.map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Security & Permissions */}
        <div className="border-t border-cyan-500/15 pt-5">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
            <ShieldCheck className="h-4 w-4 text-emerald-400" /> Automation &amp; Security Permissions
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={Boolean(s.allow_browser_automation)}
                onChange={(e) =>
                  setBundle({ ...bundle, settings: { ...s, allow_browser_automation: e.target.checked } })
                }
                className="h-4 w-4 accent-cyan-400"
              />
              Allow Playwright Browser Automation
            </label>

            <label className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={Boolean(s.allow_desktop_automation)}
                onChange={(e) =>
                  setBundle({ ...bundle, settings: { ...s, allow_desktop_automation: e.target.checked } })
                }
                className="h-4 w-4 accent-cyan-400"
              />
              Allow Local Windows Desktop Automation
            </label>

            <label className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={Boolean(s.require_confirmation_sensitive)}
                onChange={(e) =>
                  setBundle({ ...bundle, settings: { ...s, require_confirmation_sensitive: e.target.checked } })
                }
                className="h-4 w-4 accent-cyan-400"
              />
              Require Confirmation for Sensitive Actions (Closing Apps)
            </label>

            <label className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={Boolean(s.allow_screen_capture)}
                onChange={(e) =>
                  setBundle({ ...bundle, settings: { ...s, allow_screen_capture: e.target.checked } })
                }
                className="h-4 w-4 accent-cyan-400"
              />
              Explicit Permission for Screen Capture (Off by Default)
            </label>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-xs font-semibold text-white shadow-cyan-glow hover:brightness-110 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Configuration'}
          </button>
          {savedNotice && (
            <span className="flex items-center gap-1 text-xs text-emerald-300">
              <Check className="h-4 w-4" /> Settings saved
            </span>
          )}
        </div>
      </form>

      {/* Approved Websites Allowlist */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
          <Globe className="h-4 w-4 text-cyan-400" /> Approved Websites Allowlist
        </h2>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {bundle.approvedWebsites.map((site) => (
            <div
              key={site.id}
              className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-white">{site.display_name}</p>
                <p className="truncate text-[10px] text-slate-400">{site.url}</p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(site.is_enabled)}
                  onChange={async (e) => {
                    await api.toggleWebsite(site.id, e.target.checked);
                    await loadSettings();
                  }}
                  className="h-4 w-4 accent-cyan-400"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await api.deleteWebsite(site.id);
                    await loadSettings();
                  }}
                  className="text-slate-500 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddWebsite} className="grid grid-cols-1 gap-2.5 pt-2 sm:grid-cols-5">
          <input
            required
            placeholder="Key (e.g. mdn)"
            value={siteKey}
            onChange={(e) => setSiteKey(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
          />
          <input
            required
            placeholder="Name (e.g. MDN Docs)"
            value={siteName}
            onChange={(e) => setSiteName(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
          />
          <input
            required
            type="url"
            placeholder="https://developer.mozilla.org"
            value={siteUrl}
            onChange={(e) => setSiteUrl(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
          />
          <input
            type="url"
            placeholder="Search template (optional, {query})"
            value={siteSearch}
            onChange={(e) => setSiteSearch(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
          />
          <button
            type="submit"
            className="flex items-center justify-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
          >
            <Plus className="h-3.5 w-3.5" /> Add Site
          </button>
        </form>
      </div>

      {/* Approved Desktop Applications Allowlist */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
          <AppWindow className="h-4 w-4 text-blue-400" /> Approved Windows Applications &amp; Folders
        </h2>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {bundle.approvedApplications.map((app) => (
            <div
              key={app.id}
              className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-white">{app.display_name}</p>
                <p className="truncate font-mono text-[10px] text-slate-400">
                  {app.executable_path} {app.launch_args || ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(app.is_enabled)}
                  onChange={async (e) => {
                    await api.toggleApplication(app.id, e.target.checked);
                    await loadSettings();
                  }}
                  className="h-4 w-4 accent-cyan-400"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await api.deleteApplication(app.id);
                    await loadSettings();
                  }}
                  className="text-slate-500 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddApp} className="grid grid-cols-1 gap-2.5 pt-2 sm:grid-cols-6">
          <input
            required
            placeholder="Key (e.g. paint)"
            value={appKey}
            onChange={(e) => setAppKey(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
          />
          <input
            required
            placeholder="Name (e.g. Paint)"
            value={appName}
            onChange={(e) => setAppName(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
          />
          <input
            required
            placeholder="Executable (mspaint.exe)"
            value={appExec}
            onChange={(e) => setAppExec(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
          />
          <input
            placeholder="Args / Folder (optional)"
            value={appArgs}
            onChange={(e) => setAppArgs(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
          />
          <input
            placeholder="Process (mspaint.exe)"
            value={appProcess}
            onChange={(e) => setAppProcess(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
          />
          <button
            type="submit"
            className="flex items-center justify-center gap-1.5 rounded-lg border border-blue-400/40 bg-blue-500/15 px-3 py-2 text-xs font-semibold text-blue-200 hover:bg-blue-500/25"
          >
            <Plus className="h-3.5 w-3.5" /> Add App
          </button>
        </form>
      </div>
    </div>
  );
}
