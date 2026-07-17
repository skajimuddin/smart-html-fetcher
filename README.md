# Smart HTML Fetcher

A robust NodeJS library for fetching HTML from modern websites. It automatically bypasses common bot protections and dynamically chooses between fast HTTP fetching and full browser rendering.

## Features

- **Smart Fetching**: Uses `got-scraping` with TLS fingerprinting for high-speed retrieval.
- **CSR/SSR Detection**: Automatically detects if a page is Server-Side Rendered or a Client-Side Rendered shell.
- **Playwright Fallback**: Seamlessly falls back to a Playwright stealth browser if the page requires JavaScript or if the initial request is blocked.
- **Session Persistence**: Maintains cookies automatically across runs to prevent rate-limiting.

## Installation

```bash
npm install smart-html-fetcher
```

*(If installing from a GitHub repository: `npm install github:your-username/smart-html-fetcher`)*

## Usage

```javascript
import { SmartScraper } from "smart-html-fetcher";

const scraper = new SmartScraper({
  debug: true,         // Print logs to console
  headless: true,      // Run Playwright in headless mode
  cookieFile: "cookies.json" // File to persist session cookies
});

async function run() {
  const targetUrl = "https://example.com";
  
  try {
    const { html, method } = await scraper.scrape(targetUrl);
    console.log(`Fetched via ${method}. HTML length: ${html.length}`);
  } catch (error) {
    console.error("Failed to scrape:", error.message);
  }
}

run();
```

## Options

- `debug` (boolean): Enable debug logging. Default: `false`.
- `cookieFile` (string): Path to save session cookies. Default: `"cookies.json"`.
- `proxyUrl` (string): Optional proxy URL (e.g. `http://user:pass@ip:port`).
- `headless` (boolean): Whether Playwright runs in headless mode. Default: `true`.
- `timeout` (number): Max time to wait in milliseconds. Default: `30000`.
