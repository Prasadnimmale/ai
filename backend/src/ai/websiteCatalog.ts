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
    aliases: ['youtube', 'yt', 'you tube'],
  },
  {
    key: 'whatsapp',
    displayName: 'WhatsApp',
    url: 'https://web.whatsapp.com',
    aliases: ['whatsapp', 'whats app', 'whatsapp web'],
    preferNativeApp: true,
  },
  {
    key: 'instagram',
    displayName: 'Instagram',
    url: 'https://www.instagram.com',
    aliases: ['instagram', 'insta', 'ig'],
  },
  {
    key: 'facebook',
    displayName: 'Facebook',
    url: 'https://www.facebook.com',
    aliases: ['facebook', 'fb'],
  },
  {
    key: 'google',
    displayName: 'Google',
    url: 'https://www.google.com',
    searchUrlTemplate: 'https://www.google.com/search?q={query}',
    aliases: ['google'],
  },
  {
    key: 'gmail',
    displayName: 'Gmail',
    url: 'https://mail.google.com',
    aliases: ['gmail', 'google mail'],
  },
  {
    key: 'github',
    displayName: 'GitHub',
    url: 'https://github.com',
    searchUrlTemplate: 'https://github.com/search?q={query}',
    aliases: ['github', 'git hub'],
  },
  {
    key: 'linkedin',
    displayName: 'LinkedIn',
    url: 'https://www.linkedin.com',
    searchUrlTemplate: 'https://www.linkedin.com/search/results/all/?keywords={query}',
    aliases: ['linkedin', 'linked in'],
  },
  {
    key: 'chatgpt',
    displayName: 'ChatGPT',
    url: 'https://chatgpt.com',
    aliases: ['chatgpt', 'chat gpt'],
  },
  {
    key: 'spotify',
    displayName: 'Spotify',
    url: 'https://open.spotify.com',
    aliases: ['spotify'],
    preferNativeApp: true,
  },
  {
    key: 'telegram',
    displayName: 'Telegram',
    url: 'https://web.telegram.org',
    aliases: ['telegram', 'telegram web'],
    preferNativeApp: true,
  },
  {
    key: 'twitter',
    displayName: 'X (Twitter)',
    url: 'https://x.com',
    aliases: ['twitter', 'x.com'],
  },
  {
    key: 'reddit',
    displayName: 'Reddit',
    url: 'https://www.reddit.com',
    aliases: ['reddit'],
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
    aliases: ['netflix'],
  },
  {
    key: 'amazon',
    displayName: 'Amazon',
    url: 'https://www.amazon.in',
    aliases: ['amazon'],
  },
];

export function matchKnownWebsite(targetText: string): KnownWebsiteEntry | undefined {
  const norm = targetText.trim().toLowerCase();
  if (!norm) return undefined;
  return KNOWN_WEBSITES.find(
    (entry) =>
      entry.key === norm ||
      entry.displayName.toLowerCase() === norm ||
      entry.aliases.includes(norm)
  );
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
