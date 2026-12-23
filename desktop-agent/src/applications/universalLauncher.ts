import { spawn } from 'child_process';
import fs from 'fs';
import { DiscoveredTarget, resolveWindowsTarget } from './windowsDiscovery';
import { playwrightController } from '../browser/playwrightController';
import { validateHttpUrl } from '../security/allowlist';

export interface UniversalLaunchResult {
  success: boolean;
  message: string;
  data?: Record<string, unknown>;
  error?: string;
}

function spawnSafeDetached(command: string, args: string[]): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    try {
      const child = spawn(command, args, {
        detached: true,
        stdio: 'ignore',
        shell: false,
        windowsHide: false,
      });

      let settled = false;
      child.once('error', (err) => {
        if (!settled) {
          settled = true;
          resolve({ ok: false, error: err.message });
        }
      });

      setTimeout(() => {
        if (!settled) {
          settled = true;
          child.unref();
          resolve({ ok: true });
        }
      }, 350);
    } catch (err) {
      resolve({ ok: false, error: err instanceof Error ? err.message : 'Spawn failed' });
    }
  });
}

async function launchDiscoveredTarget(target: DiscoveredTarget): Promise<UniversalLaunchResult> {
  if (process.platform !== 'win32') {
    return {
      success: false,
      message: `Cannot launch ${target.name}: Windows OS is required.`,
      error: `Unsupported platform: ${process.platform}`,
    };
  }

  switch (target.kind) {
    case 'folder': {
      if (!fs.existsSync(target.launchPath)) {
        return {
          success: false,
          message: `Folder "${target.name}" was not found at ${target.launchPath}.`,
          error: 'Folder not found',
        };
      }
      const res = await spawnSafeDetached('explorer.exe', [target.launchPath]);
      return res.ok
        ? {
            success: true,
            message: `${target.name} folder opened successfully.`,
            data: { kind: 'folder', path: target.launchPath },
          }
        : {
            success: false,
            message: `Failed to open ${target.name} folder: ${res.error}`,
            error: res.error,
          };
    }

    case 'lnk': {
      if (!fs.existsSync(target.launchPath)) {
        return {
          success: false,
          message: `Shortcut for "${target.name}" no longer exists.`,
          error: 'Shortcut missing',
        };
      }
      const res = await spawnSafeDetached('explorer.exe', [target.launchPath]);
      return res.ok
        ? {
            success: true,
            message: `${target.name} launched successfully.`,
            data: { kind: 'lnk', path: target.launchPath, source: target.source },
          }
        : {
            success: false,
            message: `Failed to launch ${target.name}: ${res.error}`,
            error: res.error,
          };
    }

    case 'uwp': {
      const res = await spawnSafeDetached('explorer.exe', [`shell:AppsFolder\\${target.launchPath}`]);
      return res.ok
        ? {
            success: true,
            message: `${target.name} launched successfully.`,
            data: { kind: 'uwp', appId: target.launchPath },
          }
        : {
            success: false,
            message: `Failed to launch ${target.name}: ${res.error}`,
            error: res.error,
          };
    }

    case 'protocol': {
      if (!/^ms-settings:/i.test(target.launchPath)) {
        return { success: false, message: 'Protocol URI not allowlisted.', error: 'Blocked protocol' };
      }
      const res = await spawnSafeDetached('explorer.exe', [target.launchPath]);
      return res.ok
        ? {
            success: true,
            message: `${target.name} opened successfully.`,
            data: { kind: 'protocol', uri: target.launchPath },
          }
        : {
            success: false,
            message: `Failed to open ${target.name}: ${res.error}`,
            error: res.error,
          };
    }

    case 'interactive_terminal': {
      // Strictly launch an empty interactive terminal window with ZERO arguments (never AI-supplied commands)
      const allowedTerminals = new Set(['cmd.exe', 'powershell.exe']);
      if (!allowedTerminals.has(target.launchPath.toLowerCase())) {
        return { success: false, message: 'Terminal executable not allowlisted.', error: 'Blocked terminal' };
      }
      const res = await spawnSafeDetached('explorer.exe', [target.launchPath]);
      return res.ok
        ? {
            success: true,
            message: `${target.name} opened successfully.`,
            data: { kind: 'interactive_terminal', executable: target.launchPath },
          }
        : {
            success: false,
            message: `Failed to open ${target.name}: ${res.error}`,
            error: res.error,
          };
    }

    case 'exe': {
      const res = await spawnSafeDetached(target.launchPath, []);
      return res.ok
        ? {
            success: true,
            message: `${target.name} launched successfully.`,
            data: { kind: 'exe', path: target.launchPath, source: target.source },
          }
        : {
            success: false,
            message: `Failed to launch ${target.name}: ${res.error}`,
            error: res.error,
          };
    }
  }
}

export async function executeUniversalLaunch(params: {
  query: string;
  webFallbackUrl?: string | null;
  webFallbackName?: string | null;
  suggestedWebsites?: string[];
}): Promise<UniversalLaunchResult> {
  const query = params.query.trim();
  if (!query) {
    return { success: false, message: 'No application or website name was specified.', error: 'Empty query' };
  }

  const discovery = await resolveWindowsTarget(query);

  if (discovery.status === 'found') {
    return launchDiscoveredTarget(discovery.target);
  }

  if (discovery.status === 'ambiguous') {
    const options = discovery.matches.map((m) => m.name).join(', ');
    return {
      success: false,
      message: `Multiple applications matched "${query}": ${options}. Please specify which one you want to open.`,
      error: 'Ambiguous application match',
      data: { needsClarification: true, matches: discovery.matches.map((m) => m.name) },
    };
  }

  // App not installed natively on Windows -> check if there is a verified official web fallback (e.g. WhatsApp Web, Spotify Web, Telegram Web)
  if (params.webFallbackUrl) {
    const urlCheck = validateHttpUrl(params.webFallbackUrl);
    if (urlCheck.valid) {
      const webRes = await playwrightController.openWebsite({
        displayName: params.webFallbackName || query,
        url: params.webFallbackUrl,
      });
      if (webRes.success) {
        return {
          success: true,
          message: `${query} desktop app is not installed on this PC. Opened ${params.webFallbackName || query} Web (${params.webFallbackUrl}) in the browser instead.`,
          data: { ...webRes.data, fallbackToWeb: true },
        };
      }
      return webRes;
    }
  }

  // Combine closest Windows app suggestions + closest website suggestions
  const mergedSuggestions = [...new Set([...(params.suggestedWebsites || []), ...discovery.suggestions])].slice(0, 4);
  if (mergedSuggestions.length > 0) {
    return {
      success: false,
      message: `Target "${query}" was not found. Did you mean: ${mergedSuggestions.join(', ')}? Say "Open ${mergedSuggestions[0]}" or provide an exact domain.`,
      error: `Target "${query}" not found`,
      data: { suggestions: mergedSuggestions },
    };
  }

  return {
    success: false,
    message: `"${query}" was not found installed on this Windows PC, and no known website matches that name. If it is a website, please provide its exact domain (for example, "Open example.com").`,
    error: `Target "${query}" not found`,
  };
}
