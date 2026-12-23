import { StructuredActionPlan } from '../types';
import { extractExplicitUrl, matchKnownWebsite, suggestClosestWebsites } from './websiteCatalog';

export interface ApprovedSiteRecord {
  site_key: string;
  display_name: string;
  url: string;
  search_url_template: string | null;
  is_enabled: number | boolean;
}

export interface ApprovedAppRecord {
  app_key: string;
  display_name: string;
  executable_path: string;
  launch_args: string | null;
  process_name: string | null;
  category: string;
  is_enabled: number | boolean;
  requires_confirmation: number | boolean;
}

const TELUGU_ENGLISH_MARKERS = [
  'cheyi',
  'chey',
  'cheyyi',
  'lo ',
  'enti',
  'entha',
  'eeroju',
  'eroju',
  'chupinchu',
  'teruvu',
  'aapu',
  'ante',
  'kavali',
  'naa ',
  'na ',
  'cheppu',
  'pampu',
  'bandh',
];

const DANGEROUS_SHELL_PATTERNS = [
  /\b(rm\s+-rf|del\s+\/f|format\s+[a-z]:|regedit|net\s+user|shutdown|restart-computer)\b/i,
  /\b(powershell|cmd\.exe|bash|sh)\s+(-c|-command|\/c|remove-item|del|format|curl|iwr|invoke-webrequest)\b/i,
  /\b(delete\s+(all|my|the)\s+files|wipe\s+disk|drop\s+table|sudo)\b/i,
];

const SENSITIVE_INTENT_PATTERNS = [
  /\b(delete|remove|erase)\s+.+/i,
  /\b(send\s+(email|message|money)|transfer\s+money|purchase|buy\s+now|checkout)\b/i,
];

export function detectLanguage(text: string): 'en' | 'te-en' | 'te' {
  if (/[\u0C00-\u0C7F]/.test(text)) {
    return 'te';
  }
  const lower = ` ${text.toLowerCase()} `;
  if (TELUGU_ENGLISH_MARKERS.some((m) => lower.includes(m))) {
    return 'te-en';
  }
  return 'en';
}

function stripWakeWord(text: string): string {
  let cleaned = text.trim();
  // Strip optional wake word ("hey jarvis", "ok jarvis", "jarvis,")
  cleaned = cleaned.replace(/^(?:hey\s+|hi\s+|ok\s+|okay\s+|hello\s+)?jarvis[,:\s-]*/i, '').trim();
  // Strip conversational lead-ins when followed by an actual command (e.g. "hey open whatsapp", "can you open chrome")
  cleaned = cleaned
    .replace(
      /^(?:(?:hey|hi|hello|ok|okay|yo|bro|bhai|anna|please|pls)\s+)+(?=(?:open|launch|start|run|show|close|closed|quit|exit|search|find|play|stop|tell|what|read|check|bring\s+up|go\s+to|visit|navigate|kholo|teruvu|తెరువు|खोलो)\b|[a-z0-9\s]+\s+(?:open|start|launch|close|closed|kholo|teruvu|bandh|chey))/i,
      ''
    )
    .replace(/^(?:can\s+you|could\s+you|would\s+you|will\s+you|i\s+want\s+to|i\s+need\s+to)\s+(?:please\s+)?/i, '')
    .trim();
  return cleaned;
}

function matchSite(text: string, sites: ApprovedSiteRecord[]): ApprovedSiteRecord | undefined {
  const lower = text.toLowerCase();
  const aliases: Record<string, string[]> = {
    youtube: ['youtube', 'yt', 'you tube'],
    instagram: ['instagram', 'insta', 'ig'],
    google: ['google'],
    gmail: ['gmail', 'mail', 'google mail'],
    facebook: ['facebook', 'fb'],
    linkedin: ['linkedin', 'linked in'],
    github: ['github', 'git hub'],
    chatgpt: ['chatgpt', 'chat gpt'],
  };

  for (const site of sites) {
    const key = site.site_key.toLowerCase();
    const names = [key, site.display_name.toLowerCase(), ...(aliases[key] || [])];
    if (names.some((name) => new RegExp(`\\b${escapeRegex(name)}\\b`, 'i').test(lower))) {
      return site;
    }
  }
  return undefined;
}

function matchApp(text: string, apps: ApprovedAppRecord[]): ApprovedAppRecord | undefined {
  const lower = text.toLowerCase();
  const aliases: Record<string, string[]> = {
    vscode: ['vs code', 'vscode', 'visual studio code'],
    notepad: ['notepad', 'note pad'],
    calculator: ['calculator', 'calc'],
    explorer: ['file explorer', 'windows explorer', 'explorer', 'files'],
    project_folder: ['project folder', 'my project folder', 'project directory', 'workspace folder'],
  };

  for (const app of apps) {
    const key = app.app_key.toLowerCase();
    const names = [key, app.display_name.toLowerCase(), ...(aliases[key] || [])];
    if (names.some((name) => new RegExp(`\\b${escapeRegex(name)}\\b`, 'i').test(lower))) {
      return app;
    }
  }
  return undefined;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function formatDateReply(lang: 'en' | 'te-en' | 'te'): string {
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const timeStr = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (lang === 'te-en' || lang === 'te') {
    return `Eeroju date ${dateStr}, current time ${timeStr}.`;
  }
  return `Today is ${dateStr}, and the current time is ${timeStr}.`;
}

function builtInKnowledgeAnswer(cleaned: string, lang: 'en' | 'te-en' | 'te'): string | null {
  const lower = cleaned.toLowerCase();

  if (/\bjavascript\b/.test(lower) && /\b(what is|ante enti|explain|about|cheppu)\b/.test(lower)) {
    return lang === 'en'
      ? 'JavaScript is a high-level, dynamic programming language used to build interactive web applications, backend servers (Node.js), mobile apps, and desktop automation tools. It runs in web browsers and on servers via engines like V8.'
      : 'JavaScript oka popular programming language — web pages ni interactive ga cheyadaniki, Node.js tho backend servers build cheyadaniki, mariyu desktop/browser automation kosam use chestaru.';
  }

  if (/\breact\b/.test(lower) && /\b(what is|ante enti|explain|about|cheppu)\b/.test(lower)) {
    return lang === 'en'
      ? 'React is an open-source JavaScript library created by Meta for building fast, component-based user interfaces using a virtual DOM and declarative state management.'
      : 'React anedi component-based UI library. Reusable components tho fast web apps build cheyadaniki idi chala useful ga untundi.';
  }

  if (/\bnext\.?js\b/.test(lower) && /\b(what is|ante enti|explain|about|cheppu)\b/.test(lower)) {
    return lang === 'en'
      ? 'Next.js is a full-stack React framework supporting the App Router, server-side rendering (SSR), static site generation, API routes, and automatic code splitting.'
      : 'Next.js anedi React meeda build chesina full-stack framework. App Router, server rendering, mariyu fast production builds ni support chestundi.';
  }

  if (/\b(hello|hi|hey|namaste|good morning|good afternoon|good evening)\b/.test(lower) && lower.split(/\s+/).length <= 4) {
    return lang === 'en'
      ? 'Hello! JARVIS is online and ready. You can ask me to open approved websites, search YouTube or Google, launch Windows apps like VS Code or Notepad, or ask any question.'
      : 'Namaste! JARVIS online lo undi. Meeru websites open cheyachu, YouTube/Google lo search cheyachu, leda VS Code, Notepad lanti apps launch cheyachu. Em help kavali?';
  }

  if (/\b(who are you|what can you do|help|nee peru enti)\b/.test(lower)) {
    return lang === 'en'
      ? 'I am JARVIS, your personal AI voice and desktop automation assistant. I can open approved websites (YouTube, Google, Gmail, GitHub, Instagram, LinkedIn, Facebook, ChatGPT), search via Playwright, launch or close approved Windows applications, and answer questions in English or Telugu-English.'
      : 'Nenu JARVIS, mee personal AI voice & desktop assistant. Approved websites open cheyadam, YouTube/Google lo search cheyadam, Windows apps (VS Code, Notepad, Calculator, Project Folder) launch cheyadam, mariyu mee questions ki answer ivvadam naa pani.';
  }

  return null;
}

export function parseCommandLocally(
  rawText: string,
  sites: ApprovedSiteRecord[],
  apps: ApprovedAppRecord[],
  preferredLanguage: string = 'te-en'
): StructuredActionPlan {
  const cleaned = stripWakeWord(rawText);
  const detectedLanguage = detectLanguage(cleaned);
  const responseLang = detectedLanguage === 'en' && preferredLanguage === 'en-US' ? 'en' : detectedLanguage;
  const lower = cleaned.toLowerCase();

  // 1. Security guardrail: block arbitrary shell/destructive commands immediately
  if (DANGEROUS_SHELL_PATTERNS.some((p) => p.test(cleaned))) {
    return {
      detectedLanguage,
      intent: 'security_blocked',
      actionType: 'blocked_action',
      target: null,
      parameters: { reason: 'Arbitrary shell or destructive OS commands are strictly prohibited.' },
      requiresConfirmation: false,
      assistantReply:
        responseLang === 'en'
          ? 'Security Policy Blocked: JARVIS cannot execute arbitrary shell, PowerShell, or destructive system commands. Only allowlisted applications and websites are permitted.'
          : 'Security Policy Blocked: Arbitrary shell, PowerShell leda destructive commands run cheyadaniki permission ledu. Allowlist lo unna apps & websites matrame execute avuthayi.',
      confidence: 0.99,
    };
  }

  // 2. Emergency stop automation
  if (/\b(stop automation|emergency stop|abort automation|cancel automation|automation aapu)\b/i.test(cleaned)) {
    return {
      detectedLanguage,
      intent: 'stop_automation',
      actionType: 'stop_automation',
      target: 'desktop_agent',
      parameters: {},
      requiresConfirmation: false,
      assistantReply:
        responseLang === 'en'
          ? 'Sending emergency stop signal to all active automations.'
          : 'Active automation tasks anni ventane stop chestunnanu.',
      confidence: 0.98,
    };
  }

  // 3. Date / Time info
  if (/\b(today'?s?\s+date|what\s+is\s+the\s+date|current\s+time|what\s+time|eeroju\s+date|eroju\s+date|time\s+entha|date\s+cheppu)\b/i.test(cleaned)) {
    return {
      detectedLanguage,
      intent: 'get_date_time',
      actionType: 'system_info',
      target: 'datetime',
      parameters: {},
      requiresConfirmation: false,
      assistantReply: formatDateReply(responseLang),
      confidence: 0.97,
    };
  }

  // 4. Sensitive non-allowlisted actions (delete files, send messages, purchases)
  if (SENSITIVE_INTENT_PATTERNS.some((p) => p.test(cleaned))) {
    return {
      detectedLanguage,
      intent: 'sensitive_action_guard',
      actionType: 'blocked_action',
      target: null,
      parameters: { raw: cleaned },
      requiresConfirmation: true,
      confirmationReason: 'Sensitive actions such as deleting files, sending external messages, or making purchases require explicit manual execution and are restricted for safety.',
      assistantReply:
        responseLang === 'en'
          ? 'This looks like a sensitive action (deleting files, sending messages, or making a purchase). For your security, JARVIS blocks unattended execution of sensitive actions.'
          : 'Idi sensitive action la undi (file delete, message send, leda purchase). Security kosam JARVIS idi automatic ga execute cheyadu.',
      confidence: 0.92,
    };
  }

  // 5. Search on YouTube / Google / GitHub / LinkedIn (English + Telugu-English)
  // Patterns:
  //   "Search React tutorials on YouTube"
  //   "YouTube lo Java tutorials search cheyi"
  //   "Google lo Next.js docs search cheyi"
  //   "Search weather in Hyderabad on Google"
  const matchedSite = matchSite(cleaned, sites);
  const isSearchIntent = /\b(search|find|look\s+up|chupinchu|vetuku|play)\b/i.test(cleaned);

  if (matchedSite && isSearchIntent && matchedSite.search_url_template) {
    let query = cleaned;
    // Pattern A: "<Site> lo <query> search cheyi"
    const teluguPattern = new RegExp(
      `(?:${escapeRegex(matchedSite.display_name)}|${escapeRegex(matchedSite.site_key)}|yt)\\s+lo\\s+(.+?)\\s*(?:search\\s*chey\\w*|chupinchu|vetuku|play\\s*chey\\w*|search)?$`,
      'i'
    );
    // Pattern B: "search <query> on/in <Site>"
    const englishOnPattern = new RegExp(
      `(?:search|find|look\\s+up|play)\\s+(?:for\\s+)?(.+?)\\s+(?:on|in)\\s+(?:${escapeRegex(matchedSite.display_name)}|${escapeRegex(matchedSite.site_key)}|yt)\\b`,
      'i'
    );
    // Pattern C: "search <Site> for <query>"
    const englishForPattern = new RegExp(
      `(?:search|find)\\s+(?:${escapeRegex(matchedSite.display_name)}|${escapeRegex(matchedSite.site_key)}|yt)\\s+(?:for\\s+)?(.+)$`,
      'i'
    );

    const mA = cleaned.match(teluguPattern);
    const mB = cleaned.match(englishOnPattern);
    const mC = cleaned.match(englishForPattern);

    if (mA?.[1]) query = mA[1].trim();
    else if (mB?.[1]) query = mB[1].trim();
    else if (mC?.[1]) query = mC[1].trim();
    else {
      query = cleaned
        .replace(new RegExp(`\\b(${escapeRegex(matchedSite.display_name)}|${escapeRegex(matchedSite.site_key)}|search|cheyi|cheyyi|lo|on|in|for|please)\\b`, 'gi'), '')
        .replace(/\s+/g, ' ')
        .trim();
    }

    if (query.length > 0) {
      return {
        detectedLanguage,
        intent: 'search_website',
        actionType: 'search_website',
        target: matchedSite.site_key,
        parameters: {
          siteKey: matchedSite.site_key,
          displayName: matchedSite.display_name,
          url: matchedSite.url,
          searchUrlTemplate: matchedSite.search_url_template,
          query,
        },
        requiresConfirmation: false,
        assistantReply:
          responseLang === 'en'
            ? `Searching for "${query}" on ${matchedSite.display_name}.`
            : `${matchedSite.display_name} lo "${query}" search chestunnanu.`,
        confidence: 0.96,
      };
    }
  }

  // 6. Read publicly available URL via Playwright
  const urlMatch = cleaned.match(/https?:\/\/[^\s]+/i);
  if (urlMatch && /\b(read|inspect|extract|check|summary|summarize|content|chaduvu)\b/i.test(cleaned)) {
    return {
      detectedLanguage,
      intent: 'browser_read_page',
      actionType: 'browser_read_page',
      target: urlMatch[0],
      parameters: { url: urlMatch[0] },
      requiresConfirmation: false,
      assistantReply:
        responseLang === 'en'
          ? `Reading publicly available content from ${urlMatch[0]}.`
          : `${urlMatch[0]} page content read chestunnanu.`,
      confidence: 0.92,
    };
  }

  // 7. Close website / browser tab OR close Windows application
  const isCloseIntent = /\b(close|closed|quit|exit|terminate|kill|bandh|band\s+karo|close\s+chey\w*|aapu)\b/i.test(cleaned);
  const matchedApp = matchApp(cleaned, apps);

  if (isCloseIntent) {
    // Extract close target first so we can check whether it is a website/tab or a desktop app
    const closePrefix = cleaned.match(/^(?:please\s+)?(?:close|closed|quit|exit|terminate|kill|bandh\s+karo|band\s+karo)\s+(.+)$/i);
    const closeSuffix = cleaned.match(/^(.+?)\s+(?:close\s+chey\w*|bandh\s+chey\w*|bandh\s+karo|band\s+karo|close|closed|quit|exit|aapu)$/i);
    const extractedCloseTarget = (closePrefix?.[1] || closeSuffix?.[1] || '')
      .replace(/\s+(?:app|application|window|website|site|tab|please)$/i, '')
      .trim();

    const closeSite =
      (extractedCloseTarget ? matchSite(extractedCloseTarget, sites) : undefined) ||
      (extractedCloseTarget ? matchKnownWebsite(extractedCloseTarget) : undefined);

    if (closeSite) {
      const siteKey = 'site_key' in closeSite ? closeSite.site_key : closeSite.key;
      const displayName = 'display_name' in closeSite ? closeSite.display_name : closeSite.displayName;
      return {
        detectedLanguage,
        intent: 'close_website',
        actionType: 'close_website',
        target: siteKey,
        parameters: {
          siteKey,
          displayName,
          url: closeSite.url,
        },
        requiresConfirmation: false,
        assistantReply:
          responseLang === 'en'
            ? `Closing ${displayName}.`
            : `${displayName} close chestunnanu.`,
        confidence: 0.96,
      };
    }

    if (/^(browser|all\s+tabs|current\s+tab|tab)$/i.test(extractedCloseTarget)) {
      return {
        detectedLanguage,
        intent: 'close_website',
        actionType: 'close_website',
        target: 'browser',
        parameters: {
          siteKey: 'browser',
          displayName: 'Browser',
          url: '',
        },
        requiresConfirmation: false,
        assistantReply:
          responseLang === 'en' ? 'Closing the JARVIS browser.' : 'Browser close chestunnanu.',
        confidence: 0.95,
      };
    }

    if (matchedApp) {
      return {
        detectedLanguage,
        intent: 'close_application',
        actionType: 'close_app',
        target: matchedApp.app_key,
        parameters: {
          appKey: matchedApp.app_key,
          displayName: matchedApp.display_name,
          processName: matchedApp.process_name,
        },
        requiresConfirmation: true,
        confirmationReason: `Closing ${matchedApp.display_name} may discard unsaved work. Please confirm.`,
        assistantReply:
          responseLang === 'en'
            ? `Please confirm if you want me to close ${matchedApp.display_name}.`
            : `${matchedApp.display_name} close cheyamantara? Dayachesi confirm cheyandi.`,
        confidence: 0.95,
      };
    }

    if (extractedCloseTarget) {
      return {
        detectedLanguage,
        intent: 'close_application',
        actionType: 'close_app',
        target: extractedCloseTarget,
        parameters: {
          appKey: extractedCloseTarget.toLowerCase().replace(/\s+/g, '_'),
          displayName: extractedCloseTarget,
          query: extractedCloseTarget,
        },
        requiresConfirmation: true,
        confirmationReason: `Closing ${extractedCloseTarget} may discard unsaved work. Please confirm.`,
        assistantReply:
          responseLang === 'en'
            ? `Please confirm if you want me to close ${extractedCloseTarget}.`
            : `${extractedCloseTarget} close cheyamantara? Dayachesi confirm cheyandi.`,
        confidence: 0.93,
      };
    }
  }

function extractUniversalLaunchTarget(cleaned: string): string | null {
  // Leading verbs: "Open X", "Launch X", "Start X", "Run X", "Show X", "Kholo X"
  const prefixMatch = cleaned.match(
    /^(?:please\s+)?(?:open|launch|start|run|show|bring\s+up|fire\s+up|go\s+to|visit|navigate\s+to|kholo|khol\s+do|chalu\s+karo|teruvu|తెరువు|खोलो)\s+(.+)$/i
  );
  if (prefixMatch?.[1]) {
    return prefixMatch[1]
      .replace(/\s+(?:please|now|app|application|software|website|site|for\s+me)$/i, '')
      .trim();
  }

  // Trailing Telugu/Hindi/Tenglish/Hinglish verbs:
  // "WhatsApp open chey", "Chrome kholo", "YouTube తెరువు", "VS Code start cheyi", "Notepad chalu karo"
  const suffixMatch = cleaned.match(
    /^(.+?)\s+(?:open\s+chey\w*|start\s+chey\w*|launch\s+chey\w*|run\s+chey\w*|open|launch|start|teruvu|chupinchu|తెరువు|చూపించు|kholo|khol\s+do|khol|chalu\s+karo|chalao|खोलो|दिखाओ)$/i
  );
  if (suffixMatch?.[1]) {
    return suffixMatch[1]
      .replace(/^(?:please\s+|naa\s+|na\s+|my\s+)/i, '')
      .replace(/\s+(?:app|application|software|website|site)$/i, '')
      .trim();
  }

  return null;
}

  // 8. Universal Launch (English, Telugu, Hindi, mixed-language)
  // Handles ANY Windows app, Windows tool, folder, known website, or explicit domain dynamically!
  const universalTarget = extractUniversalLaunchTarget(cleaned);
  if (universalTarget) {
    // 8a. Explicit URL or domain (e.g. "Open example.com" or "Open https://nextjs.org")
    const explicitUrl = extractExplicitUrl(universalTarget);
    if (explicitUrl) {
      return {
        detectedLanguage,
        intent: 'open_website',
        actionType: 'open_website',
        target: universalTarget,
        parameters: {
          siteKey: universalTarget.toLowerCase(),
          displayName: universalTarget,
          url: explicitUrl,
          isExplicitDomain: true,
        },
        requiresConfirmation: false,
        assistantReply:
          responseLang === 'en'
            ? `Opening ${explicitUrl}.`
            : `${explicitUrl} open chestunnanu.`,
        confidence: 0.96,
      };
    }

    // 8b. Check user's custom approved websites first
    const matchedSiteFromTarget = matchSite(universalTarget, sites);
    const knownSite = matchKnownWebsite(universalTarget);

    // If user explicitly said "WhatsApp Web" or a pure website (like YouTube, Instagram, Gmail, GitHub)
    const wantsWebExplicitly = /\bweb\b/i.test(universalTarget) || /\bwebsite\b/i.test(cleaned);
    if (matchedSiteFromTarget && (!knownSite?.preferNativeApp || wantsWebExplicitly)) {
      return {
        detectedLanguage,
        intent: 'open_website',
        actionType: 'open_website',
        target: matchedSiteFromTarget.site_key,
        parameters: {
          siteKey: matchedSiteFromTarget.site_key,
          displayName: matchedSiteFromTarget.display_name,
          url: matchedSiteFromTarget.url,
        },
        requiresConfirmation: false,
        assistantReply:
          responseLang === 'en'
            ? `Opening ${matchedSiteFromTarget.display_name}.`
            : `${matchedSiteFromTarget.display_name} open chestunnanu.`,
        confidence: 0.96,
      };
    }

    if (knownSite && (!knownSite.preferNativeApp || wantsWebExplicitly)) {
      return {
        detectedLanguage,
        intent: 'open_website',
        actionType: 'open_website',
        target: knownSite.key,
        parameters: {
          siteKey: knownSite.key,
          displayName: knownSite.displayName,
          url: knownSite.url,
          isKnownWebsite: true,
        },
        requiresConfirmation: false,
        assistantReply:
          responseLang === 'en'
            ? `Opening ${knownSite.displayName}.`
            : `${knownSite.displayName} open chestunnanu.`,
        confidence: 0.96,
      };
    }

    // 8c. Check user's configured approved applications
    const matchedAppFromTarget = matchApp(universalTarget, apps);
    if (matchedAppFromTarget) {
      const isFolder = matchedAppFromTarget.category === 'folder';
      return {
        detectedLanguage,
        intent: isFolder ? 'open_folder' : 'launch_application',
        actionType: isFolder ? 'open_folder' : 'launch_app',
        target: matchedAppFromTarget.app_key,
        parameters: {
          appKey: matchedAppFromTarget.app_key,
          displayName: matchedAppFromTarget.display_name,
          executablePath: matchedAppFromTarget.executable_path,
          launchArgs: matchedAppFromTarget.launch_args,
          processName: matchedAppFromTarget.process_name,
        },
        requiresConfirmation: Boolean(matchedAppFromTarget.requires_confirmation),
        confirmationReason: matchedAppFromTarget.requires_confirmation
          ? `Confirm launching ${matchedAppFromTarget.display_name}.`
          : undefined,
        assistantReply:
          responseLang === 'en'
            ? `Launching ${matchedAppFromTarget.display_name}.`
            : `${matchedAppFromTarget.display_name} open chestunnanu.`,
        confidence: 0.95,
      };
    }

    // 8d. Universal dynamic Windows application / tool / folder / hybrid app
    return {
      detectedLanguage,
      intent: 'universal_launch',
      actionType: 'universal_launch',
      target: universalTarget,
      parameters: {
        query: universalTarget,
        webFallbackUrl: knownSite?.url || null,
        webFallbackName: knownSite?.displayName || null,
        suggestedWebsites: suggestClosestWebsites(universalTarget, 3),
      },
      requiresConfirmation: false,
      assistantReply:
        responseLang === 'en'
          ? `Looking up and launching ${universalTarget} on your Windows PC.`
          : `${universalTarget} ni mee Windows PC lo find chesi open chestunnanu.`,
      confidence: 0.93,
    };
  }

  // 8e. Short direct site/app mention without verb (e.g. just "YouTube" or "Notepad")
  if (matchedSite && lower.split(/\s+/).length <= 3) {
    return {
      detectedLanguage,
      intent: 'open_website',
      actionType: 'open_website',
      target: matchedSite.site_key,
      parameters: {
        siteKey: matchedSite.site_key,
        displayName: matchedSite.display_name,
        url: matchedSite.url,
      },
      requiresConfirmation: false,
      assistantReply:
        responseLang === 'en'
          ? `Opening ${matchedSite.display_name}.`
          : `${matchedSite.display_name} open chestunnanu.`,
      confidence: 0.94,
    };
  }

  if (matchedApp && lower.split(/\s+/).length <= 3) {
    const isFolder = matchedApp.category === 'folder';
    return {
      detectedLanguage,
      intent: isFolder ? 'open_folder' : 'launch_application',
      actionType: isFolder ? 'open_folder' : 'launch_app',
      target: matchedApp.app_key,
      parameters: {
        appKey: matchedApp.app_key,
        displayName: matchedApp.display_name,
        executablePath: matchedApp.executable_path,
        launchArgs: matchedApp.launch_args,
        processName: matchedApp.process_name,
      },
      requiresConfirmation: Boolean(matchedApp.requires_confirmation),
      assistantReply:
        responseLang === 'en'
          ? `Launching ${matchedApp.display_name}.`
          : `${matchedApp.display_name} open chestunnanu.`,
      confidence: 0.94,
    };
  }

  // 10. Generic search fallback (e.g., "search React hooks")
  if (/^(search|google)\s+/i.test(cleaned)) {
    const googleSite = sites.find((s) => s.site_key === 'google');
    const query = cleaned.replace(/^(search|google)\s+(for\s+)?/i, '').trim();
    if (googleSite && query) {
      return {
        detectedLanguage,
        intent: 'search_website',
        actionType: 'search_website',
        target: 'google',
        parameters: {
          siteKey: googleSite.site_key,
          displayName: googleSite.display_name,
          url: googleSite.url,
          searchUrlTemplate: googleSite.search_url_template,
          query,
        },
        requiresConfirmation: false,
        assistantReply:
          responseLang === 'en'
            ? `Searching Google for "${query}".`
            : `Google lo "${query}" search chestunnanu.`,
        confidence: 0.88,
      };
    }
  }

  // 11. Translation request detection (always requires configured LLM for accurate multilingual translation)
  if (/\b(translate|translation|anuvadam|hindi\s+lo|telugu\s+lo|english\s+lo|in\s+hindi|in\s+telugu|in\s+english|to\s+hindi|to\s+telugu|to\s+english)\b/i.test(cleaned)) {
    return {
      detectedLanguage,
      intent: 'translation_request',
      actionType: 'chat_response',
      target: null,
      parameters: { needsLlm: true, task: 'translation' },
      requiresConfirmation: false,
      assistantReply:
        'AI Provider Setup Required: Add GEMINI_API_KEY or OPENAI_API_KEY in backend/.env and restart the backend to enable live translations.',
      confidence: 0.9,
    };
  }

  // 12. Built-in knowledge / conversational response
  const knowledge = builtInKnowledgeAnswer(cleaned, responseLang);
  return {
    detectedLanguage,
    intent: 'general_chat',
    actionType: 'chat_response',
    target: null,
    parameters: { needsLlm: !knowledge },
    requiresConfirmation: false,
    assistantReply:
      knowledge ||
      'AI Provider Setup Required: Add GEMINI_API_KEY or OPENAI_API_KEY in backend/.env and restart the backend for open-ended multilingual conversation.',
    confidence: knowledge ? 0.9 : 0.65,
  };
}
