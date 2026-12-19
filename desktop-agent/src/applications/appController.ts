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

export async function closeApprovedApplication(params: {
  displayName: string;
  processName?: string | null;
}): Promise<{ success: boolean; message: string; error?: string }> {
  if (!params.processName) {
    return {
      success: false,
      message: `No process name configured for ${params.displayName}.`,
      error: 'Missing process_name in allowlist.',
    };
  }

  const check = validateProcessName(params.processName);
  if (!check.valid) {
    return { success: false, message: check.reason || 'Blocked process close.', error: check.reason };
  }

  return new Promise((resolve) => {
    execFile('taskkill.exe', ['/IM', params.processName!, '/T'], { windowsHide: true }, (err, stdout, stderr) => {
      if (err) {
        const detail = (stderr || stdout || err.message).trim();
        resolve({
          success: false,
          message: `Could not close ${params.displayName}: ${detail}`,
          error: detail,
        });
        return;
      }
      resolve({
        success: true,
        message: `${params.displayName} (${params.processName}) closed successfully.`,
      });
    });
  });
}
