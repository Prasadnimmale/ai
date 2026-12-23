import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { Browser, BrowserContext, chromium, Page } from 'playwright';
import { agentConfig } from '../config';
import { validateHttpUrl } from '../security/allowlist';

function findInstalledChromeExe(): string | null {
  const candidates = [
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function openUrlInExistingChrome(url: string): Promise<{ ok: boolean; browser: string; error?: string }> {
  return new Promise((resolve) => {
    const chromeExe = findInstalledChromeExe();
    const command = chromeExe || 'explorer.exe';
    const browserName = chromeExe ? 'Google Chrome' : 'default browser';

    try {
      const child = spawn(command, [url], {
        detached: true,
        stdio: 'ignore',
        shell: false,
        windowsHide: false,
      });

      let settled = false;
      child.once('error', (err) => {
        if (!settled) {
          settled = true;
          resolve({ ok: false, browser: browserName, error: err.message });
        }
      });

      setTimeout(() => {
        if (!settled) {
          settled = true;
          child.unref();
          resolve({ ok: true, browser: browserName });
        }
      }, 300);
    } catch (err) {
      resolve({
        ok: false,
        browser: browserName,
        error: err instanceof Error ? err.message : 'Failed to open URL',
      });
    }
  });
}

class PlaywrightController {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private activePage: Page | null = null;
  private aborted = false;

  public isBrowserActive(): boolean {
    return Boolean(this.browser && this.browser.isConnected());
  }

  private async ensureBrowser(): Promise<BrowserContext> {
    this.aborted = false;
    if (!this.browser || !this.browser.isConnected()) {
      this.browser = await chromium.launch({
        headless: agentConfig.playwrightHeadless,
        args: ['--start-maximized'],
      });
      this.context = await this.browser.newContext({ viewport: null });
    }
    if (!this.context) {
      this.context = await this.browser.newContext({ viewport: null });
    }
    return this.context;
  }

  public async openWebsite(params: {
    displayName: string;
    url: string;
  }): Promise<{ success: boolean; message: string; data?: Record<string, unknown>; error?: string }> {
    const check = validateHttpUrl(params.url);
    if (!check.valid || !check.parsed) {
      return { success: false, message: check.reason || 'Invalid URL', error: check.reason };
    }

    // Open directly as a new tab in the user's existing Chrome window (no separate Chromium window)
    if (agentConfig.openInSystemBrowser && process.platform === 'win32') {
      const res = await openUrlInExistingChrome(check.parsed.toString());
      if (res.ok) {
        return {
          success: true,
          message: `${params.displayName} opened in your ${res.browser}.`,
          data: { url: check.parsed.toString(), mode: 'system_browser' },
        };
      }
      return {
        success: false,
        message: `Could not open ${params.displayName} in ${res.browser}: ${res.error}`,
        error: res.error,
      };
    }

    try {
      const ctx = await this.ensureBrowser();
      const page = await ctx.newPage();
      this.activePage = page;
      const response = await page.goto(params.url, { waitUntil: 'domcontentloaded', timeout: 25000 });
      if (this.aborted) {
        return { success: false, message: 'Navigation aborted by Emergency Stop.', error: 'Aborted' };
      }
      if (response && response.status() >= 400) {
        return {
          success: false,
          message: `Failed to open ${params.displayName} (HTTP ${response.status()}).`,
          error: `HTTP ${response.status()}`,
          data: { url: page.url(), status: response.status() },
        };
      }
      const title = await page.title();
      return {
        success: true,
        message: `${params.displayName} opened successfully.`,
        data: { url: page.url(), title },
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Browser navigation failed.';
      return {
        success: false,
        message: `Could not open ${params.displayName}: ${msg}`,
        error: msg,
      };
    }
  }

  public async searchWebsite(params: {
    displayName: string;
    url: string;
    searchUrlTemplate?: string | null;
    query: string;
  }): Promise<{ success: boolean; message: string; data?: Record<string, unknown>; error?: string }> {
    const encoded = encodeURIComponent(params.query.trim());
    const targetUrl = params.searchUrlTemplate
      ? params.searchUrlTemplate.replace('{query}', encoded)
      : params.url;

    const check = validateHttpUrl(targetUrl);
    if (!check.valid || !check.parsed) {
      return { success: false, message: check.reason || 'Invalid search URL', error: check.reason };
    }

    // Open search results directly as a new tab in the user's existing Chrome window
    if (agentConfig.openInSystemBrowser && process.platform === 'win32') {
      const res = await openUrlInExistingChrome(check.parsed.toString());
      if (res.ok) {
        return {
          success: true,
          message: `Searched "${params.query}" on ${params.displayName} in your ${res.browser}.`,
          data: { url: check.parsed.toString(), query: params.query, mode: 'system_browser' },
        };
      }
      return {
        success: false,
        message: `Failed to search ${params.displayName}: ${res.error}`,
        error: res.error,
      };
    }

    try {
      const ctx = await this.ensureBrowser();
      const page = await ctx.newPage();
      this.activePage = page;
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 25000 });
      if (this.aborted) {
        return { success: false, message: 'Search aborted by Emergency Stop.', error: 'Aborted' };
      }

      const title = await page.title();
      return {
        success: true,
        message: `Searched "${params.query}" on ${params.displayName} successfully.`,
        data: { url: page.url(), title, query: params.query },
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Browser search failed.';
      return {
        success: false,
        message: `Failed to search ${params.displayName}: ${msg}`,
        error: msg,
      };
    }
  }

  public async readPublicPage(params: {
    url: string;
  }): Promise<{ success: boolean; message: string; data?: Record<string, unknown>; error?: string }> {
    const check = validateHttpUrl(params.url);
    if (!check.valid) {
      return { success: false, message: check.reason || 'Invalid URL', error: check.reason };
    }

    try {
      const ctx = await this.ensureBrowser();
      const page = await ctx.newPage();
      this.activePage = page;
      await page.goto(params.url, { waitUntil: 'domcontentloaded', timeout: 25000 });
      if (this.aborted) {
        return { success: false, message: 'Page reading aborted by Emergency Stop.', error: 'Aborted' };
      }

      const title = await page.title();
      const bodyText = await page.evaluate(() => (document.body?.innerText || '').replace(/\s+/g, ' ').trim());

      // Respect CAPTCHA / anti-bot / login gates without bypassing
      if (/captcha|verify you are human|unusual traffic|sign in to continue/i.test(bodyText.slice(0, 1200))) {
        return {
          success: false,
          message: `Access gated by login or CAPTCHA on ${page.url()}. JARVIS respects website security and will not bypass it.`,
          error: 'Website requires manual login or CAPTCHA verification.',
          data: { url: page.url(), title },
        };
      }

      const excerpt = bodyText.slice(0, 800);
      return {
        success: true,
        message: `Page "${title || page.url()}": ${excerpt}${bodyText.length > 800 ? '...' : ''}`,
        data: { url: page.url(), title, excerpt },
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to read page.';
      return { success: false, message: `Could not read ${params.url}: ${msg}`, error: msg };
    }
  }

  public async closeWebsite(params: {
    siteKey: string;
    displayName: string;
    url?: string;
  }): Promise<{ success: boolean; message: string; data?: Record<string, unknown>; error?: string }> {
    if (!this.browser || !this.browser.isConnected() || !this.context) {
      return {
        success: false,
        message: agentConfig.openInSystemBrowser
          ? `${params.displayName} was opened in your main Chrome window. Press Ctrl+W to close that tab, or say "Close Chrome" to close Chrome.`
          : `No open ${params.displayName} tab was found in the JARVIS browser.`,
        error: 'Browser not active',
      };
    }

    const pages = this.context.pages().filter((p) => !p.isClosed());
    if (pages.length === 0) {
      return {
        success: false,
        message: `No open ${params.displayName} tab was found.`,
        error: 'No open tabs',
      };
    }

    const key = params.siteKey.toLowerCase();
    if (key === 'browser' || key === 'all tabs' || key === 'tab') {
      await this.emergencyStop();
      return {
        success: true,
        message: 'JARVIS browser closed successfully.',
        data: { closedTabs: pages.length },
      };
    }

    let expectedHost = '';
    if (params.url) {
      try {
        expectedHost = new URL(params.url).hostname.replace(/^www\./, '').toLowerCase();
      } catch {
        expectedHost = '';
      }
    }

    const matchingPages = pages.filter((p) => {
      const currentUrl = p.url().toLowerCase();
      if (expectedHost && currentUrl.includes(expectedHost)) return true;
      return key.length >= 2 && currentUrl.includes(key);
    });

    if (matchingPages.length === 0) {
      return {
        success: false,
        message: `No open ${params.displayName} tab was found in the JARVIS browser.`,
        error: 'Matching tab not found',
      };
    }

    for (const page of matchingPages) {
      await page.close().catch(() => undefined);
    }

    // Close the browser window if no tabs remain
    const remaining = this.context.pages().filter((p) => !p.isClosed());
    if (remaining.length === 0) {
      await this.browser.close().catch(() => undefined);
      this.browser = null;
      this.context = null;
      this.activePage = null;
    } else {
      this.activePage = remaining[remaining.length - 1];
    }

    return {
      success: true,
      message: `${params.displayName} closed successfully.`,
      data: { closedTabs: matchingPages.length, remainingTabs: remaining.length },
    };
  }

  public async emergencyStop(): Promise<void> {
    this.aborted = true;
    try {
      if (this.activePage && !this.activePage.isClosed()) {
        await this.activePage.close().catch(() => undefined);
      }
      this.activePage = null;
      if (this.browser) {
        await this.browser.close().catch(() => undefined);
      }
    } finally {
      this.browser = null;
      this.context = null;
    }
  }
}

export const playwrightController = new PlaywrightController();
