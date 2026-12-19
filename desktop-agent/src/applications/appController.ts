import { execFile, spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { agentConfig } from '../config';
import {
  validateApprovedFolderPath,
  validateExecutable,
  validateProcessName,
} from '../security/allowlist';

function resolveWindowsExecutable(executablePath: string): { command: string; extraArgs: string[] } {
  const lower = executablePath.trim().toLowerCase();

  // Resolve VS Code directly without invoking a shell
  if (lower === 'code' || lower === 'code.exe') {
    const candidates = [
      path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Microsoft VS Code', 'Code.exe'),
      path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Microsoft VS Code', 'Code.exe'),
    ];
    for (const candidate of candidates) {
      if (candidate && fs.existsSync(candidate)) {
        return { command: candidate, extraArgs: [] };
      }
    }
    return { command: 'code.cmd', extraArgs: [] };
  }

  return { command: executablePath.trim(), extraArgs: [] };
}

export async function launchApprovedApplication(params: {
  displayName: string;
  executablePath: string;
  launchArgs?: string | null;
}): Promise<{ success: boolean; message: string; error?: string }> {
  if (process.platform !== 'win32') {
    return {
      success: false,
      message: 'Desktop application launching requires Windows.',
      error: `Unsupported OS platform: ${process.platform}`,
    };
  }

  const check = validateExecutable(params.executablePath);
  if (!check.valid) {
    return { success: false, message: check.reason || 'Blocked executable.', error: check.reason };
  }

  const { command, extraArgs } = resolveWindowsExecutable(params.executablePath);
  const args = [...extraArgs];
  if (params.launchArgs && params.launchArgs.trim().length > 0) {
    if (/[;&|`$<>]/.test(params.launchArgs)) {
      return {
        success: false,
        message: 'Launch arguments contain forbidden characters.',
        error: 'Blocked unsafe launch arguments.',
      };
    }
    args.push(params.launchArgs.trim());
  }

  return new Promise((resolve) => {
    try {
      const child = spawn(command, args, {
        detached: true,
        stdio: 'ignore',
        shell: false,
        windowsHide: false,
      });

      child.once('error', (err) => {
        resolve({
          success: false,
          message: `Failed to launch ${params.displayName}: ${err.message}`,
          error: err.message,
        });
      });

      // Give spawn a brief moment to report immediate ENOENT errors
      setTimeout(() => {
        child.unref();
        resolve({
          success: true,
          message: `${params.displayName} launched successfully on your Windows computer.`,
        });
      }, 350);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown launch error';
      resolve({ success: false, message: `Failed to launch ${params.displayName}.`, error: msg });
    }
  });
}

export async function openApprovedFolder(params: {
  displayName: string;
  folderPath?: string | null;
}): Promise<{ success: boolean; message: string; error?: string }> {
  const target = params.folderPath?.trim() || agentConfig.approvedProjectDir;
  const check = validateApprovedFolderPath(target);
  if (!check.valid || !check.resolved) {
    return { success: false, message: check.reason || 'Folder not approved.', error: check.reason };
  }

  return launchApprovedApplication({
    displayName: params.displayName || 'Project Folder',
    executablePath: 'explorer.exe',
    launchArgs: check.resolved,
  });
}

const KNOWN_PROCESS_MAP: Record<string, string[]> = {
  notepad: ['Notepad.exe', 'notepad.exe'],
  calculator: ['CalculatorApp.exe', 'Calculator.exe'],
  calc: ['CalculatorApp.exe', 'Calculator.exe'],
  vscode: ['Code.exe'],
  'vs code': ['Code.exe'],
  'visual studio code': ['Code.exe'],
  chrome: ['chrome.exe'],
  'google chrome': ['chrome.exe'],
  edge: ['msedge.exe'],
  'microsoft edge': ['msedge.exe'],
  firefox: ['firefox.exe'],
  'mysql workbench': ['MySQLWorkbench.exe'],
  postman: ['Postman.exe'],
  paint: ['mspaint.exe'],
  mspaint: ['mspaint.exe'],
  whatsapp: ['WhatsApp.exe'],
  spotify: ['Spotify.exe'],
  telegram: ['Telegram.exe'],
  'task manager': ['Taskmgr.exe'],
  'snipping tool': ['SnippingTool.exe'],
  'command prompt': ['cmd.exe'],
  cmd: ['cmd.exe'],
  powershell: ['powershell.exe'],
};

function runTaskkill(args: string[]): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolve) => {
    execFile('taskkill.exe', args, { windowsHide: true }, (err, stdout, stderr) => {
      const output = (stderr || stdout || err?.message || '').trim();
      resolve({ ok: !err, output });
    });
  });
}

export async function closeApprovedApplication(params: {
  displayName: string;
  processName?: string | null;
}): Promise<{ success: boolean; message: string; error?: string }> {
  const candidates: string[] = [];
  if (params.processName && params.processName.trim()) {
    candidates.push(params.processName.trim());
  }

  const key = params.displayName.trim().toLowerCase();
  if (KNOWN_PROCESS_MAP[key]) {
    for (const proc of KNOWN_PROCESS_MAP[key]) {
      if (!candidates.includes(proc)) candidates.push(proc);
    }
  } else if (candidates.length === 0) {
    const guessed = `${key.replace(/[^a-z0-9._-]/g, '')}.exe`;
    if (guessed.length > 4) candidates.push(guessed);
  }

  if (candidates.length === 0) {
    return {
      success: false,
      message: `No Windows process name could be resolved for "${params.displayName}".`,
      error: 'Unresolved process name',
    };
  }

  let lastError = '';
  for (const proc of candidates) {
    const check = validateProcessName(proc);
    if (!check.valid) {
      return { success: false, message: check.reason || 'Blocked process close.', error: check.reason };
    }

    // 1. Try graceful close first
    const graceful = await runTaskkill(['/IM', proc, '/T']);
    if (graceful.ok) {
      return {
        success: true,
        message: `${params.displayName} (${proc}) closed successfully.`,
      };
    }

    // 2. If process is running but requires /F (common for Chrome, VS Code, Notepad, Calculator), force close
    if (!/not found/i.test(graceful.output)) {
      const forced = await runTaskkill(['/F', '/IM', proc, '/T']);
      if (forced.ok) {
        return {
          success: true,
          message: `${params.displayName} (${proc}) closed successfully.`,
        };
      }
      lastError = forced.output;
    } else {
      lastError = graceful.output;
    }
  }

  return {
    success: false,
    message: `Could not close ${params.displayName}: ${lastError || 'Application does not appear to be running.'}`,
    error: lastError || 'Process not running',
  };
}
