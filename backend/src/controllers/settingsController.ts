import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuthRequest } from '../types';
import { saveAiProviderEnvConfig } from '../services/aiConfigService';
import { getAiServiceStatus, testAiProviderConnection } from '../ai/llmService';
import {
  addApprovedApplication,
  addApprovedWebsite,
  deleteApprovedApplication,
  deleteApprovedWebsite,
  getUserSettingsBundle,
  toggleApprovedApplication,
  toggleApprovedWebsite,
  updateUserSettings,
} from '../services/settingsService';

const updateSettingsSchema = z.object({
  assistant_name: z.string().min(1).max(64).optional(),
  ai_provider: z.enum(['local_rule_engine', 'openai', 'gemini']).optional(),
  ai_model: z.string().min(1).max(100).optional(),
  voice_enabled: z.boolean().optional(),
  voice_rate: z.number().min(0.5).max(2).optional(),
  voice_pitch: z.number().min(0.5).max(2).optional(),
  voice_name: z.string().max(120).nullable().optional(),
  language: z.enum(['en-US', 'te-IN', 'te-en']).optional(),
  theme: z.enum(['jarvis-dark', 'cyan-core', 'obsidian']).optional(),
  allow_browser_automation: z.boolean().optional(),
  allow_desktop_automation: z.boolean().optional(),
  require_confirmation_sensitive: z.boolean().optional(),
  allow_screen_capture: z.boolean().optional(),
});

const websiteSchema = z.object({
  site_key: z.string().min(2).max(60),
  display_name: z.string().min(2).max(120),
  url: z.string().url(),
  search_url_template: z.string().url().nullable().optional(),
  category: z.enum(['video', 'social', 'search', 'email', 'developer', 'ai', 'other']).optional(),
});

const applicationSchema = z.object({
  app_key: z.string().min(2).max(60),
  display_name: z.string().min(2).max(120),
  executable_path: z.string().min(2).max(500),
  launch_args: z.string().max(500).nullable().optional(),
  process_name: z.string().max(120).nullable().optional(),
  category: z.enum(['editor', 'utility', 'folder', 'browser', 'productivity']).optional(),
  requires_confirmation: z.boolean().optional(),
});

const aiProviderConfigSchema = z.object({
  provider: z.enum(['openai', 'gemini', 'local_rule_engine']),
  model: z.string().min(1).max(100).optional(),
  apiKey: z.string().max(300).optional(),
});

const aiProviderTestSchema = z.object({
  provider: z.enum(['openai', 'gemini']),
  model: z.string().min(1).max(100).optional(),
});

export async function saveAiProvider(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const parsed = aiProviderConfigSchema.parse(req.body);
    saveAiProviderEnvConfig({
      provider: parsed.provider,
      model: parsed.model,
      apiKey: parsed.apiKey,
    });

    const bundle = await updateUserSettings(req.user!.id, {
      ai_provider: parsed.provider,
      ai_model: parsed.model,
    });

    res.json({
      saved: true,
      settings: bundle.settings,
      aiServiceStatus: getAiServiceStatus(),
    });
  } catch (err) {
    next(err);
  }
}

export async function testAiProvider(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const parsed = aiProviderTestSchema.parse(req.body);
    const result = await testAiProviderConnection(parsed.provider, parsed.model);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getSettings(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const bundle = await getUserSettingsBundle(req.user!.id);
    res.json(bundle);
  } catch (err) {
    next(err);
  }
}

export async function patchSettings(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const parsed = updateSettingsSchema.parse(req.body);
    const bundle = await updateUserSettings(req.user!.id, parsed);
    res.json(bundle);
  } catch (err) {
    next(err);
  }
}

export async function createWebsite(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const parsed = websiteSchema.parse(req.body);
    const result = await addApprovedWebsite(req.user!.id, parsed);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function patchWebsite(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const id = String(req.params.id || '').trim();
    const isEnabled = Boolean(req.body?.is_enabled);
    await toggleApprovedWebsite(req.user!.id, id, isEnabled);
    res.json({ updated: true });
  } catch (err) {
    next(err);
  }
}

export async function removeWebsite(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const id = String(req.params.id || '').trim();
    await deleteApprovedWebsite(req.user!.id, id);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
}

export async function createApplication(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const parsed = applicationSchema.parse(req.body);
    const result = await addApprovedApplication(req.user!.id, parsed);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function patchApplication(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const id = String(req.params.id || '').trim();
    const isEnabled = Boolean(req.body?.is_enabled);
    await toggleApprovedApplication(req.user!.id, id, isEnabled);
    res.json({ updated: true });
  } catch (err) {
    next(err);
  }
}

export async function removeApplication(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const id = String(req.params.id || '').trim();
    await deleteApprovedApplication(req.user!.id, id);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
}
