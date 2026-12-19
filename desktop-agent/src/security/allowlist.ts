import fs from 'fs';
import path from 'path';
import { agentConfig } from '../config';

const FORBIDDEN_EXECUTABLES = new Set([
  'cmd',
  'cmd.exe',
  'powershell',
  'powershell.exe',
  'pwsh',
  'pwsh.exe',
  'wscript.exe',
  'cscript.exe',
  'mshta.exe',
  'regedit.exe',
  'format.com',
  'diskpart.exe',
  'shutdown.exe',
]);

const SAFE_PROCESS_NAME_REGEX = /^[a-zA-Z0-9._-]+\.exe$/i;

export function validateExecutable(executablePath: string): { valid: boolean; reason?: string } {
  const trimmed = executablePath.trim();
  if (!trimmed) {
    return { valid: false, reason: 'Empty executable path.' };
  }

  // Block shell metacharacters
  if (/[;&|`$<>]/.test(trimmed)) {
    return { valid: false, reason: 'Forbidden shell metacharacters detected in executable path.' };
  }

  const base = path.basename(trimmed).toLowerCase();
  if (FORBIDDEN_EXECUTABLES.has(base)) {
    return { valid: false, reason: `Executable "${base}" is prohibited by local agent security policy.` };
  }

  return { valid: true };
}

export function validateApprovedFolderPath(targetPath: string): { valid: boolean; resolved?: string; reason?: string } {
  if (!targetPath || /[;&|`$<>]/.test(targetPath)) {
    return { valid: false, reason: 'Invalid folder path.' };
  }

  const resolved = path.resolve(targetPath);
  if (!fs.existsSync(resolved)) {
    return { valid: false, reason: `Folder does not exist on this computer: ${resolved}` };
  }

  // Allow approved project directory or subdirectories within user's home/desktop
  const approvedRoot = path.resolve(agentConfig.approvedProjectDir).toLowerCase();
  const normalized = resolved.toLowerCase();
  const userProfile = (process.env.USERPROFILE || '').toLowerCase();

  if (normalized.startsWith(approvedRoot) || (userProfile && normalized.startsWith(userProfile))) {
    return { valid: true, resolved };
  }

  return {
    valid: false,
    reason: `Folder "${resolved}" is outside approved user/project directories.`,
  };
}

export function validateProcessName(processName: string): { valid: boolean; reason?: string } {
  const trimmed = processName.trim();
  if (!SAFE_PROCESS_NAME_REGEX.test(trimmed)) {
    return { valid: false, reason: `Invalid Windows process name: "${trimmed}".` };
  }
  const protectedProcesses = new Set(['explorer.exe', 'csrss.exe', 'wininit.exe', 'lsass.exe', 'svchost.exe', 'system']);
  if (protectedProcesses.has(trimmed.toLowerCase())) {
    return { valid: false, reason: `Closing protected Windows system process "${trimmed}" is not allowed.` };
  }
  return { valid: true };
}

export function validateHttpUrl(url: string): { valid: boolean; parsed?: URL; reason?: string } {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, reason: 'Only http:// and https:// URLs are permitted.' };
    }
    return { valid: true, parsed };
  } catch {
    return { valid: false, reason: `Invalid URL: "${url}".` };
  }
}
