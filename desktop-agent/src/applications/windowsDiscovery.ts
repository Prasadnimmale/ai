import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { agentConfig } from '../config';

export type DiscoveredTargetKind = 'exe' | 'lnk' | 'uwp' | 'folder' | 'protocol' | 'interactive_terminal';

export interface DiscoveredTarget {
  name: string;
  normalizedName: string;
  kind: DiscoveredTargetKind;
  launchPath: string;
  source: 'builtin' | 'folder' | 'start_menu' | 'desktop' | 'registry' | 'uwp';
}

export type DiscoveryResult =
  | { status: 'found'; target: DiscoveredTarget }
  | { status: 'ambiguous'; matches: DiscoveredTarget[] }
  | { status: 'not_found'; suggestions: string[] };

const SYNONYM_MAP: Record<string, string[]> = {
  chrome: ['google chrome', 'chrome'],
  'google chrome': ['google chrome', 'chrome'],
  edge: ['microsoft edge', 'edge', 'msedge'],
  'microsoft edge': ['microsoft edge', 'edge', 'msedge'],
  vscode: ['visual studio code', 'vs code', 'vscode', 'code'],
  'vs code': ['visual studio code', 'vs code', 'vscode'],
  'visual studio code': ['visual studio code', 'vs code', 'vscode'],
  'mysql workbench': ['mysql workbench', 'mysql workbench 8.0 ce', 'workbench'],
  postman: ['postman'],
  notepad: ['notepad'],
  calculator: ['calculator', 'calc'],
  calc: ['calculator', 'calc'],
  'file explorer': ['file explorer', 'explorer', 'windows explorer'],
  explorer: ['file explorer', 'explorer'],
  'control panel': ['control panel', 'control'],
  'task manager': ['task manager', 'taskmgr'],
  'command prompt': ['command prompt', 'cmd'],
  cmd: ['command prompt', 'cmd'],
  powershell: ['windows powershell', 'powershell'],
  whatsapp: ['whatsapp', 'whatsapp desktop'],
  telegram: ['telegram', 'telegram desktop'],
  spotify: ['spotify'],
  downloads: ['downloads', 'downloads folder'],
  'downloads folder': ['downloads', 'downloads folder'],
  documents: ['documents', 'documents folder'],
  desktop: ['desktop', 'desktop folder'],
  pictures: ['pictures', 'pictures folder'],
  videos: ['videos', 'videos folder'],
  music: ['music', 'music folder'],
  'project folder': ['project folder', 'my project folder'],
  settings: ['settings', 'windows settings'],
  paint: ['paint', 'mspaint'],
};

let cachedIndex: DiscoveredTarget[] | null = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 5 * 60 * 1000;

function normalize(str: string): string {
  return str
    .toLowerCase()
    .replace(/\.lnk$|\.exe$|\.url$/i, '')
    .replace(/[^a-z0-9\s.+_-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getBuiltinTargets(): DiscoveredTarget[] {
  const home = os.homedir();
  const builtins: Array<Omit<DiscoveredTarget, 'normalizedName'>> = [
    { name: 'Notepad', kind: 'exe', launchPath: 'notepad.exe', source: 'builtin' },
    { name: 'Calculator', kind: 'exe', launchPath: 'calc.exe', source: 'builtin' },
    { name: 'File Explorer', kind: 'exe', launchPath: 'explorer.exe', source: 'builtin' },
    { name: 'Control Panel', kind: 'exe', launchPath: 'control.exe', source: 'builtin' },
    { name: 'Task Manager', kind: 'exe', launchPath: 'taskmgr.exe', source: 'builtin' },
    { name: 'Paint', kind: 'exe', launchPath: 'mspaint.exe', source: 'builtin' },
    { name: 'Snipping Tool', kind: 'exe', launchPath: 'snippingtool.exe', source: 'builtin' },
    { name: 'Command Prompt', kind: 'interactive_terminal', launchPath: 'cmd.exe', source: 'builtin' },
    { name: 'Windows PowerShell', kind: 'interactive_terminal', launchPath: 'powershell.exe', source: 'builtin' },
    { name: 'Windows Settings', kind: 'protocol', launchPath: 'ms-settings:', source: 'builtin' },
    { name: 'Downloads', kind: 'folder', launchPath: path.join(home, 'Downloads'), source: 'folder' },
    { name: 'Documents', kind: 'folder', launchPath: path.join(home, 'Documents'), source: 'folder' },
    { name: 'Desktop', kind: 'folder', launchPath: path.join(home, 'Desktop'), source: 'folder' },
    { name: 'Pictures', kind: 'folder', launchPath: path.join(home, 'Pictures'), source: 'folder' },
    { name: 'Videos', kind: 'folder', launchPath: path.join(home, 'Videos'), source: 'folder' },
    { name: 'Music', kind: 'folder', launchPath: path.join(home, 'Music'), source: 'folder' },
    { name: 'Project Folder', kind: 'folder', launchPath: agentConfig.approvedProjectDir, source: 'folder' },
  ];

  return builtins.map((b) => ({ ...b, normalizedName: normalize(b.name) }));
}

function scanShortcutsInDir(dir: string, source: 'start_menu' | 'desktop', depth = 0): DiscoveredTarget[] {
  if (depth > 4 || !dir || !fs.existsSync(dir)) return [];
  const results: DiscoveredTarget[] = [];

  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return results;
  }

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...scanShortcutsInDir(fullPath, source, depth + 1));
    } else if (entry.isFile() && /\.(lnk|appref-ms)$/i.test(entry.name)) {
      const displayName = entry.name.replace(/\.(lnk|appref-ms)$/i, '').trim();
      // Skip uninstallers and readme shortcuts
      if (/\b(uninstall|readme|help|manual|documentation|release notes)\b/i.test(displayName)) {
        continue;
      }
      results.push({
        name: displayName,
        normalizedName: normalize(displayName),
        kind: 'lnk',
        launchPath: fullPath,
        source,
      });
    }
  }
  return results;
}

function queryAppPathsRegistry(hivePath: string): Promise<DiscoveredTarget[]> {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve([]);

    execFile(
      'reg.exe',
      ['query', hivePath, '/s', '/ve'],
      { windowsHide: true, timeout: 6000, maxBuffer: 2 * 1024 * 1024 },
      (err, stdout) => {
        if (err || !stdout) return resolve([]);
        const results: DiscoveredTarget[] = [];
        const blocks = stdout.split(/\r?\n\r?\n/);

        for (const block of blocks) {
          const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          if (lines.length < 2) continue;
          const keyLine = lines[0];
          const valLine = lines.find((l) => /\(Default\)\s+REG_(?:SZ|EXPAND_SZ)\s+/i.test(l));
          if (!valLine) continue;

          const exeKeyName = path.basename(keyLine).replace(/\.exe$/i, '').trim();
          const match = valLine.match(/REG_(?:SZ|EXPAND_SZ)\s+(.+)$/i);
          if (!match?.[1]) continue;

          const rawExe = match[1].trim().replace(/^"|"$/g, '');
          const expandedExe = rawExe.replace(/%([^%]+)%/g, (_, envVar) => process.env[envVar] || '');
          if (expandedExe && fs.existsSync(expandedExe)) {
            results.push({
              name: exeKeyName,
              normalizedName: normalize(exeKeyName),
              kind: 'exe',
              launchPath: expandedExe,
              source: 'registry',
            });
          }
        }
        resolve(results);
      }
    );
  });
}

function queryStartAppsUwp(): Promise<DiscoveredTarget[]> {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve([]);

    // Read-only static PowerShell query to list installed Windows Store / Start Apps
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', 'Get-StartApps | Select-Object Name, AppID | ConvertTo-Json -Compress'],
      { windowsHide: true, timeout: 8000, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout) => {
        if (err || !stdout) return resolve([]);
        try {
          const parsed = JSON.parse(stdout.trim());
          const list = Array.isArray(parsed) ? parsed : [parsed];
          const targets: DiscoveredTarget[] = [];
          for (const item of list) {
            if (!item?.Name || !item?.AppID) continue;
            const name = String(item.Name).trim();
            const appId = String(item.AppID).trim();
            if (/\b(uninstall|readme|documentation)\b/i.test(name)) continue;
            // Only keep AppX/Store-style IDs (contain '!') to avoid duplicating .lnk entries
            if (appId.includes('!')) {
              targets.push({
                name,
                normalizedName: normalize(name),
                kind: 'uwp',
                launchPath: appId,
                source: 'uwp',
              });
            }
          }
          resolve(targets);
        } catch {
          resolve([]);
        }
      }
    );
  });
}

export async function getDiscoveredApplications(forceRefresh = false): Promise<DiscoveredTarget[]> {
  if (!forceRefresh && cachedIndex && Date.now() - cacheTimestamp < CACHE_TTL_MS) {
    return cachedIndex;
  }

  const programData = process.env.ProgramData || 'C:\\ProgramData';
  const appData = process.env.APPDATA || '';
  const userProfile = process.env.USERPROFILE || os.homedir();

  const startMenuDirs = [
    path.join(programData, 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
    appData ? path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs') : '',
  ].filter(Boolean);

  const desktopDirs = [
    path.join(userProfile, 'Desktop'),
    'C:\\Users\\Public\\Desktop',
  ];

  const builtins = getBuiltinTargets();
  const shortcuts = [
    ...startMenuDirs.flatMap((d) => scanShortcutsInDir(d, 'start_menu')),
    ...desktopDirs.flatMap((d) => scanShortcutsInDir(d, 'desktop')),
  ];

  const [hklmApps, hkcuApps, uwpApps] = await Promise.all([
    queryAppPathsRegistry('HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths'),
    queryAppPathsRegistry('HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths'),
    queryStartAppsUwp(),
  ]);

  // Deduplicate by normalized name + kind, preferring builtin > start_menu > registry > uwp > desktop
  const combined = [...builtins, ...shortcuts, ...hklmApps, ...hkcuApps, ...uwpApps];
  const seen = new Set<string>();
  const unique: DiscoveredTarget[] = [];

  for (const item of combined) {
    const key = `${item.normalizedName}::${item.launchPath.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(item);
    }
  }

  cachedIndex = unique;
  cacheTimestamp = Date.now();
  return unique;
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j += 1) prev[j] = j;
  for (let i = 1; i <= m; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j += 1) prev[j] = curr[j];
  }
  return prev[n];
}

function scoreTarget(query: string, candidate: DiscoveredTarget): number {
  const qNorm = normalize(query);
  const aliases = SYNONYM_MAP[qNorm] || [qNorm];
  const cNorm = candidate.normalizedName;

  let best = 0;
  for (const alias of aliases) {
    if (cNorm === alias) {
      best = Math.max(best, 100);
    } else if (cNorm.startsWith(`${alias} `) || cNorm.startsWith(alias)) {
      best = Math.max(best, 88);
    } else if (new RegExp(`\\b${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(cNorm)) {
      best = Math.max(best, 80);
    } else if (alias.length >= 4 && cNorm.includes(alias)) {
      best = Math.max(best, 70);
    } else if (alias.length >= 4 && cNorm.length >= 4) {
      // Reusable typo tolerance for Windows application names (e.g. "chorme" -> "chrome", "notpad" -> "notepad")
      const dist = levenshteinDistance(alias, cNorm);
      const maxLen = Math.max(alias.length, cNorm.length);
      const sim = 1 - dist / maxLen;
      const maxAllowedDist = maxLen >= 6 ? 2 : 1;
      if (dist <= maxAllowedDist && sim >= 0.72) {
        best = Math.max(best, 76);
      }
    }
  }

  // Prefer built-ins and Start Menu shortcuts slightly over desktop/uwp duplicates
  if (best > 0) {
    if (candidate.source === 'builtin' || candidate.source === 'folder') best += 5;
    else if (candidate.source === 'start_menu') best += 3;
    else if (candidate.source === 'registry') best += 2;
  }

  return best;
}

export async function resolveWindowsTarget(query: string): Promise<DiscoveryResult> {
  const index = await getDiscoveredApplications();
  const scored = index
    .map((target) => ({ target, score: scoreTarget(query, target) }))
    .filter((item) => item.score >= 70)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    // Compute closest matching Windows app suggestions when target is unknown
    const qNorm = normalize(query);
    const seenNames = new Set<string>();
    const suggestions = index
      .map((target) => {
        const dist = levenshteinDistance(qNorm, target.normalizedName);
        const sim = 1 - dist / Math.max(qNorm.length, target.normalizedName.length, 1);
        return { name: target.name, sim };
      })
      .filter((item) => item.sim >= 0.45)
      .sort((a, b) => b.sim - a.sim)
      .filter((item) => {
        const k = item.name.toLowerCase();
        if (seenNames.has(k)) return false;
        seenNames.add(k);
        return true;
      })
      .slice(0, 3)
      .map((item) => item.name);

    return { status: 'not_found', suggestions };
  }

  const topScore = scored[0].score;
  // Deduplicate top ties by normalizedName (so Chrome shortcut + Chrome registry don't look ambiguous)
  const topDistinct = new Map<string, DiscoveredTarget>();
  for (const item of scored) {
    if (item.score >= topScore - 2 && !topDistinct.has(item.target.normalizedName)) {
      topDistinct.set(item.target.normalizedName, item.target);
    }
  }

  const distinctList = [...topDistinct.values()];
  if (distinctList.length === 1 || topScore >= 95) {
    return { status: 'found', target: distinctList[0] };
  }

  return { status: 'ambiguous', matches: distinctList.slice(0, 5) };
}
