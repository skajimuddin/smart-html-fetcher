import { gotScraping } from "got-scraping";
import * as cheerio from "cheerio";
import { chromium } from "playwright-extra";
import stealth from "puppeteer-extra-plugin-stealth";
import fs from "fs";
import { CookieJar } from "tough-cookie";

chromium.use(stealth());

export class ScraperError extends Error {
  constructor(message, code, targetUrl) {
    super(message);
    this.name = 'ScraperError';
    this.code = code;
    this.url = targetUrl;
  }
}

export class SmartScraper {
  constructor(options = {}) {
    this.debug = options.debug ?? false;
    this.cookieFile = options.cookieFile ?? "cookies.json";
    this.proxyUrl = options.proxyUrl;
    this.headless = options.headless ?? true;
    this.timeout = options.timeout ?? 30000;
    this.cookieJar = this._initCookies();
  }

  log(msg) {
    if (this.debug) console.log(`[SmartScraper] ${msg}`);
  }

  _initCookies() {
    try {
      if (fs.existsSync(this.cookieFile)) {
        const data = JSON.parse(fs.readFileSync(this.cookieFile, "utf-8"));
        return CookieJar.deserializeSync(data);
      }
    } catch (e) {
      // Ignore initial load errors
    }
    return new CookieJar();
  }

  _saveCookies() {
    try {
      fs.writeFileSync(this.cookieFile, JSON.stringify(this.cookieJar.serializeSync(), null, 2));
    } catch (e) {
      this.log("Failed to save cookies.");
    }
  }

  _isBlocked(html, status = 200) {
    if ([403, 406, 429].includes(status)) return true;
    
    const blockSignatures = [
      "Our security system detected suspicious activity",
      "Cloudflare",
      "Please enable JS and disable any ad blocker",
      "Checking your browser before accessing",
      "DataDome",
      "Access Denied",
      "Pardon Our Interruption"
    ];
    
    return blockSignatures.some(sig => html.includes(sig));
  }

  _detectRenderType(html) {
    const $ = cheerio.load(html);
    const bodyTextLength = $("body").text().replace(/\s+/g, " ").trim().length;
    const scriptTagsWithSrc = $("script[src]").length;
    const hasReactRoot = $("#root, #app, #__next").length > 0;
    const rootIsEmpty = hasReactRoot && $("#root, #app, #__next").first().children().length === 0;

    let score = 0;
    if (bodyTextLength > 500) score += 2; else score -= 2;
    if ($("h1").length > 0) score += 2; else score -= 1;
    if (rootIsEmpty) score -= 3;
    if (scriptTagsWithSrc > 15 && bodyTextLength < 500) score -= 1;

    return score >= 2 ? "SSR" : "CSR";
  }

  async _fetchWithPlaywright(targetUrl) {
    this.log(`Launching Playwright stealth browser for: ${targetUrl}`);
    const browser = await chromium.launch({
      headless: this.headless,
      args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-blink-features=AutomationControlled"]
    });

    try {
      const page = await browser.newPage();
      await page.setExtraHTTPHeaders({ "Accept-Language": "en-US,en;q=0.9" });
      await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: this.timeout });
      await page.waitForTimeout(6000);
      
      const html = await page.content();
      if (this._isBlocked(html)) {
        throw new ScraperError("Playwright blocked by advanced bot protection.", "BLOCKED_PLAYWRIGHT", targetUrl);
      }
      return { html, method: "playwright" };
    } finally {
      await browser.close().catch(() => {});
    }
  }

  async scrape(targetUrl) {
    try {
      const response = await gotScraping({
        url: targetUrl,
        cookieJar: this.cookieJar,
        proxyUrl: this.proxyUrl,
        headerGeneratorOptions: {
          browsers: [{ name: 'chrome' }, { name: 'firefox' }, { name: 'safari' }],
          operatingSystems: ['windows', 'macos']
        },
        timeout: { request: Math.min(this.timeout, 20000) },
        throwHttpErrors: false 
      });

      this._saveCookies();

      const html = response.body;
      const status = response.statusCode;

      if (this._isBlocked(html, status)) {
        this.log(`Blocked by anti-bot (Status: ${status}).`);
        return await this._fetchWithPlaywright(targetUrl);
      }

      const renderType = this._detectRenderType(html);
      if (renderType === "CSR") {
        this.log(`CSR detected.`);
        return await this._fetchWithPlaywright(targetUrl);
      }

      return { html, method: "got-scraping" };

    } catch (err) {
      if (err instanceof ScraperError) throw err;
      return await this._fetchWithPlaywright(targetUrl);
    }
  }
}
