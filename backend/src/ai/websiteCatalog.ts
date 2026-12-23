export interface KnownWebsiteEntry {
  key: string;
  displayName: string;
  url: string;
  searchUrlTemplate?: string;
  aliases: string[];
  /** If true, prefer launching a native Windows desktop app first if installed (e.g. WhatsApp, Spotify, Telegram) */
  preferNativeApp?: boolean;
}

export const KNOWN_WEBSITES: KnownWebsiteEntry[] = [
  {
    key: 'youtube',
    displayName: 'YouTube',
    url: 'https://www.youtube.com',
    searchUrlTemplate: 'https://www.youtube.com/results?search_query={query}',
    aliases: ['youtube', 'yt', 'you tube', 'youtbe', 'utube'],
  },
  {
    key: 'whatsapp',
    displayName: 'WhatsApp',
    url: 'https://web.whatsapp.com',
    aliases: ['whatsapp', 'whats app', 'whatsapp web', 'watsapp', 'whastapp', 'wa'],
    preferNativeApp: true,
  },
  {
    key: 'instagram',
    displayName: 'Instagram',
    url: 'https://www.instagram.com',
    aliases: ['instagram', 'insta', 'ig', 'instgram'],
  },
  {
    key: 'facebook',
    displayName: 'Facebook',
    url: 'https://www.facebook.com',
    aliases: ['facebook', 'fb', 'facebbok', 'facebok', 'facbook'],
  },
  {
    key: 'google',
    displayName: 'Google',
    url: 'https://www.google.com',
    searchUrlTemplate: 'https://www.google.com/search?q={query}',
    aliases: ['google', 'gogle', 'gooogle'],
  },
  {
    key: 'gmail',
    displayName: 'Gmail',
    url: 'https://mail.google.com',
    aliases: ['gmail', 'google mail', 'gmal'],
  },
  {
    key: 'github',
    displayName: 'GitHub',
    url: 'https://github.com',
    searchUrlTemplate: 'https://github.com/search?q={query}',
    aliases: ['github', 'git hub', 'githb'],
  },
  {
    key: 'linkedin',
    displayName: 'LinkedIn',
    url: 'https://www.linkedin.com',
    searchUrlTemplate: 'https://www.linkedin.com/search/results/all/?keywords={query}',
    aliases: ['linkedin', 'linked in', 'linkdin'],
  },
  {
    key: 'chatgpt',
    displayName: 'ChatGPT',
    url: 'https://chatgpt.com',
    aliases: ['chatgpt', 'chat gpt', 'chatgtp'],
  },
  {
    key: 'spotify',
    displayName: 'Spotify',
    url: 'https://open.spotify.com',
    aliases: ['spotify', 'spotfy'],
    preferNativeApp: true,
  },
  {
    key: 'telegram',
    displayName: 'Telegram',
    url: 'https://web.telegram.org',
    aliases: ['telegram', 'telegram web', 'telegran'],
    preferNativeApp: true,
  },
  {
    key: 'twitter',
    displayName: 'X (Twitter)',
    url: 'https://x.com',
    aliases: ['twitter', 'x.com', 'twiter'],
  },
  {
    key: 'reddit',
    displayName: 'Reddit',
    url: 'https://www.reddit.com',
    aliases: ['reddit', 'redit'],
  },
  {
    key: 'wikipedia',
    displayName: 'Wikipedia',
    url: 'https://www.wikipedia.org',
    searchUrlTemplate: 'https://en.wikipedia.org/w/index.php?search={query}',
    aliases: ['wikipedia', 'wiki'],
  },
  {
    key: 'stackoverflow',
    displayName: 'Stack Overflow',
    url: 'https://stackoverflow.com',
    aliases: ['stack overflow', 'stackoverflow'],
  },
  {
    key: 'netflix',
    displayName: 'Netflix',
    url: 'https://www.netflix.com',
    aliases: ['netflix', 'netflx'],
  },
  {
    key: 'amazon',
    displayName: 'Amazon',
    url: 'https://www.amazon.in',
    aliases: ['amazon', 'amazn'],
  },
];

export function levenshteinDistance(a: string, b: string): number {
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

function normalizeAlias(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function matchKnownWebsite(targetText: string): KnownWebsiteEntry | undefined {
  const norm = normalizeAlias(targetText);
  if (!norm) return undefined;

  // 1. Exact key / displayName / alias match
  const exact = KNOWN_WEBSITES.find(
    (entry) =>
      entry.key === norm ||
      entry.displayName.toLowerCase() === norm ||
      entry.aliases.includes(norm)
  );
  if (exact) return exact;

  // 2. Reusable typo-tolerant fuzzy match (Levenshtein distance)
  if (norm.length < 4) return undefined;
  const maxDist = norm.length >= 6 ? 2 : 1;

  let bestEntry: KnownWebsiteEntry | undefined;
  let bestDist = Infinity;

  for (const entry of KNOWN_WEBSITES) {
    const candidates = [entry.key, entry.displayName.toLowerCase(), ...entry.aliases];
    for (const candidate of candidates) {
      if (candidate.length < 4) continue;
      const dist = levenshteinDistance(norm, candidate);
      const maxLen = Math.max(norm.length, candidate.length);
      const similarity = 1 - dist / maxLen;
      if (dist <= maxDist && similarity >= 0.72 && dist < bestDist) {
        bestDist = dist;
        bestEntry = entry;
      }
    }
  }

  return bestEntry;
}

export function suggestClosestWebsites(targetText: string, limit = 3): string[] {
  const norm = normalizeAlias(targetText);
  if (norm.length < 2) return [];

  return KNOWN_WEBSITES.map((entry) => {
    const candidates = [entry.key, entry.displayName.toLowerCase(), ...entry.aliases];
    let bestSim = 0;
    for (const c of candidates) {
      const dist = levenshteinDistance(norm, c);
      const sim = 1 - dist / Math.max(norm.length, c.length);
      if (sim > bestSim) bestSim = sim;
    }
    return { name: entry.displayName, sim: bestSim };
  })
    .filter((item) => item.sim >= 0.45)
    .sort((a, b) => b.sim - a.sim)
    .slice(0, limit)
    .map((item) => item.name);
}

/**
 * Recognizes an explicit valid domain or URL provided by the user (e.g. "example.com", "https://nextjs.org").
 * Never invents a URL from a plain word without a TLD.
 */
export function extractExplicitUrl(targetText: string): string | null {
  const trimmed = targetText.trim();
  if (/^https?:\/\/[^\s]+$/i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString();
      }
    } catch {
      return null;
    }
  }

  // Domain pattern like example.com, docs.github.com, bbc.co.uk
  if (/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,}(?:\/[^\s]*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }

  return null;
}
