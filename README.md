# Torshov Sport Jersey Bot

Automatically adds a Norway WC 2026 jersey to your cart the instant it drops on [torshovsport.no](https://www.torshovsport.no). Bypasses the overwhelmed frontend by firing direct API requests to their backend.

## How it works

The site runs on Jetshop/Norce with a GraphQL API (`storeapi.jetshop.io`). Instead of loading the full page (images, scripts, stylesheets) like a browser would, this bot:

1. Polls the product API every 2 seconds until the jersey goes live
2. Finds your selected size variant
3. Fires the `addMultipleToCart` mutation directly (with optional player-name printing)
4. Retries every 500 ms for 30 minutes if the server is overloaded
5. Opens the checkout page in your default browser on success

Because it talks to the same public GraphQL endpoint the website's own JavaScript uses, there's no login or session required to build the cart — the returned `externalCheckoutUrl` works on its own, and you complete payment there while logged into your account in the browser.

## Requirements

- [Node.js](https://nodejs.org/) v18 or later
- macOS, Windows, or Linux
- The two **recon scripts** (`recon.js`, `check-print.js`) drive a real Chromium browser, so they additionally need Playwright's browser binaries (`npx playwright install chromium`). The main bot and test scripts only make HTTP calls and do **not** need them.

## Installation

```bash
git clone git@github.com:andesob/jersey-bot.git
cd jersey-bot
npm install
```

## Usage

```bash
npm start
```

You'll be guided through an interactive menu:

1. **Product URL** — press Enter to use the default Norway jersey URL, or paste a different one
2. **Size** — arrow keys to select (XS / S / M / L / XL / 2XL)
3. **Player name** — toggle yes/no, then pick from the full squad roster
4. The bot starts polling and handles the rest

### On drop day

1. Open your browser and **log into torshovsport.no** (so checkout has your details)
2. Run `npm start` a few minutes before the announced drop time
3. Leave it running — it polls until the product page goes live
4. On success, checkout opens automatically in your browser
5. Complete payment

### If the URL changes

Torshov may use a slightly different URL for a new drop. When they announce it, check the link and paste it when the bot asks for the product URL.

## Project structure

| File | Purpose |
|------|---------|
| `start.js` | **Main interactive bot** (`npm start`). Prompts for URL, size, and player, then polls and buys. Squad roster is built in. |
| `bot.js` | Non-interactive bot (`npm run bot`) driven entirely by `config.js` — no prompts. |
| `config.js` | Settings used by `bot.js`: product URL, size, player, print article, retry/poll timing. |
| `test-run.js` | Verifies the full API flow against an in-stock jersey (`npm run test-run`). Adds to cart, does not pay. |
| `test-failure.js` | Fires deliberately bad requests to show what error responses look like and prove retry logic (`npm run test-failure`). |
| `check-print.js` | Browser recon (`npm run check-print`): add different jerseys with printing to compare their print article numbers. |
| `recon.js` | Browser recon (`npm run recon`): captures all network traffic to reverse-engineer the API. Output is gitignored (see below). |
| `package.json` | Dependencies and npm scripts. |

## Scripts

| Command | Purpose |
|---------|---------|
| `npm start` | The main bot (interactive) |
| `npm run bot` | Bot using `config.js` values (no prompts) |
| `npm run test-run` | Test against an in-stock jersey (verifies the API works) |
| `npm run test-failure` | See what error responses look like |
| `npm run check-print` | Compare the print article number across jerseys |
| `npm run recon` | Full network-traffic capture (for development) |

## Configuration

`config.js` (read by `npm run bot`) holds the advanced settings:

| Setting | Default | Description |
|---------|---------|-------------|
| `productUrl` | Norway home jersey | Product page to target |
| `size` | `L` | Jersey size |
| `playerName` / `playerNumber` | `VASSBAKK AJER` / `3` | Name and number to print |
| `skipPrinting` | `false` | `true` to buy a plain jersey (faster, higher success chance) |
| `printArticleNumber` | `74494_350813_28340` | Article number for the printing service |
| `retryIntervalMs` | `500` | Milliseconds between add-to-cart retries |
| `maxRetries` | `3600` | Total retry attempts (~30 min at 500 ms) |
| `pollIntervalMs` | `2000` | How often to check if the product page is live |

> The interactive `npm start` bot has its own built-in defaults and roster and does **not** read `config.js` — edit `config.js` only when using `npm run bot`.

## A note on `captured-requests.json`

The `recon.js` script writes a `captured-requests.json` file containing raw network traffic from your browsing session. That capture can include session tokens, cookies, and personal data, so it is listed in `.gitignore` and is **never** committed. Keep it that way.

## FAQ

**Will this get me banned?**
The bot uses the same public API that the website's own JavaScript uses. There's no authentication bypass or rate-limit evasion — it's just faster because it skips loading the frontend.

**Why does the cart not show up in my account?**
The bot creates an anonymous cart (not tied to your logged-in session). This doesn't matter — the checkout URL works independently and you complete payment there.

**What if the add-to-cart keeps failing?**
The server is overloaded. The bot retries every 500 ms for 30 minutes. Last time the overload lasted about an hour, so you may want to increase `maxRetries` in `config.js` if needed.

**Can I run multiple instances for different sizes?**
Yes. Open multiple terminal windows and run `npm start` in each with a different size selection.

**Does it work for other jerseys (away kit, kids, etc.)?**
Yes — just paste the correct product URL when prompted.

## Disclaimer

This is a personal hobby project for buying a single jersey faster on drop day. Use it responsibly and in line with Torshov Sport's terms of service.
