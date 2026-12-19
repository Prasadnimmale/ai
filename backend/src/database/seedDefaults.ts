import { randomUUID } from 'crypto';
import { pool } from './connection';
import { buildSchemaAwareInsert } from './tableSchema';
import { env } from '../config/env';

export const DEFAULT_WEBSITES = [
  {
    site_key: 'youtube',
    display_name: 'YouTube',
    url: 'https://www.youtube.com',
    search_url_template: 'https://www.youtube.com/results?search_query={query}',
    category: 'video',
  },
  {
    site_key: 'instagram',
    display_name: 'Instagram',
    url: 'https://www.instagram.com',
    search_url_template: null,
    category: 'social',
  },
  {
    site_key: 'google',
    display_name: 'Google',
    url: 'https://www.google.com',
    search_url_template: 'https://www.google.com/search?q={query}',
    category: 'search',
  },
  {
    site_key: 'gmail',
    display_name: 'Gmail',
    url: 'https://mail.google.com',
    search_url_template: null,
    category: 'email',
  },
  {
    site_key: 'facebook',
    display_name: 'Facebook',
    url: 'https://www.facebook.com',
    search_url_template: null,
    category: 'social',
  },
  {
    site_key: 'linkedin',
    display_name: 'LinkedIn',
    url: 'https://www.linkedin.com',
    search_url_template: 'https://www.linkedin.com/search/results/all/?keywords={query}',
    category: 'social',
  },
  {
    site_key: 'github',
    display_name: 'GitHub',
    url: 'https://github.com',
    search_url_template: 'https://github.com/search?q={query}',
    category: 'developer',
  },
  {
    site_key: 'chatgpt',
    display_name: 'ChatGPT',
    url: 'https://chatgpt.com',
    search_url_template: null,
    category: 'ai',
  },
] as const;

export const DEFAULT_APPLICATIONS = [
  {
    app_key: 'notepad',
    display_name: 'Notepad',
    executable_path: 'notepad.exe',
    launch_args: null,
    process_name: 'notepad.exe',
    category: 'utility',
    requires_confirmation: false,
  },
  {
    app_key: 'calculator',
    display_name: 'Calculator',
    executable_path: 'calc.exe',
    launch_args: null,
    process_name: 'CalculatorApp.exe',
    category: 'utility',
    requires_confirmation: false,
  },
  {
    app_key: 'vscode',
    display_name: 'VS Code',
    executable_path: 'code',
    launch_args: null,
    process_name: 'Code.exe',
    category: 'editor',
    requires_confirmation: false,
  },
  {
    app_key: 'explorer',
    display_name: 'File Explorer',
    executable_path: 'explorer.exe',
    launch_args: null,
    process_name: 'explorer.exe',
    category: 'utility',
    requires_confirmation: false,
  },
  {
    app_key: 'project_folder',
    display_name: 'Project Folder',
    executable_path: 'explorer.exe',
    launch_args: env.approvedProjectDir,
    process_name: null,
    category: 'folder',
    requires_confirmation: false,
  },
] as const;

export async function seedUserDefaults(userId: string): Promise<void> {
  const defaultProvider = env.ai.geminiApiKey
    ? 'gemini'
    : env.ai.openaiApiKey
    ? 'openai'
    : 'local_rule_engine';
  const defaultModel = defaultProvider === 'gemini' ? env.ai.geminiModel : env.ai.openaiModel;

  const settingsInsert = await buildSchemaAwareInsert(
    'user_settings',
    {
      id: randomUUID(),
      user_id: userId,
      assistant_name: 'JARVIS',
      ai_provider: defaultProvider,
      ai_model: defaultModel,
      language: 'te-en',
    },
    { ignore: true }
  );
  await pool.execute(settingsInsert.sql, settingsInsert.values);

  for (const site of DEFAULT_WEBSITES) {
    const siteInsert = await buildSchemaAwareInsert(
      'approved_websites',
      {
        id: randomUUID(),
        user_id: userId,
        site_key: site.site_key,
        display_name: site.display_name,
        name: site.display_name,
        url: site.url,
        search_url_template: site.search_url_template,
        category: site.category,
        is_enabled: true,
        enabled: true,
      },
      { ignore: true }
    );
    await pool.execute(siteInsert.sql, siteInsert.values);
  }

  for (const app of DEFAULT_APPLICATIONS) {
    const appInsert = await buildSchemaAwareInsert(
      'approved_applications',
      {
        id: randomUUID(),
        user_id: userId,
        app_key: app.app_key,
        display_name: app.display_name,
        name: app.display_name,
        executable_path: app.executable_path,
        launch_args: app.launch_args,
        process_name: app.process_name,
        category: app.category,
        is_enabled: true,
        enabled: true,
        requires_confirmation: app.requires_confirmation,
      },
      { ignore: true }
    );
    await pool.execute(appInsert.sql, appInsert.values);
  }
}
