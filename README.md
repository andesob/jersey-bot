# Torshov Sport Jersey Bot

Automatically adds a Norway WC 2026 jersey to your cart the instant it drops on [torshovsport.no](https://www.torshovsport.no). Bypasses the overwhelmed frontend by firing direct API requests to their backend.

## How it works

The site runs on Jetshop/Norce with a GraphQL API. Instead of loading the full page (images, scripts, stylesheets) like a browser would, this bot:

1. Polls the product API every 2 seconds until the jersey goes live
2. Finds your selected size variant
3. Fires the add-to-cart mutation directly (with optional player name printing)
4. Retries every 500ms for 30 minutes if the server is overloaded
5. Opens the checkout page in your default browser on success

## Requirements

- [Node.js](https://nodejs.org/) (v18 or later)
- macOS, Windows, or Linux

## Installation

```bash
git clone <this-repo>
cd VM2026
npm install
```

## Usage

```bash
npm start
```

You'll be guided through an interactive menu:

1. **Product URL** — press Enter to use the default Norway jersey URL, or paste a different one
2. **Size** — use arrow keys to select (XS / S / M / L / XL / 2XL)
3. **Player name** — toggle yes/no, then pick from the full squad roster
4. Bot starts polling and handles the rest

### On drop day

1. Open your browser and **log into torshovsport.no** (so checkout has your details)
2. Run `npm start` a few minutes before the announced drop time
3. Leave it running — it will poll until the product page goes live
4. When successful, checkout opens automatically in your browser
5. Complete payment

### If the URL changes

Torshov may use a slightly different URL for a new drop. When they announce the drop, check the link and paste it when the bot asks for the product URL.

## Configuration

The `config.js` file has advanced settings you can tweak:

| Setting | Default | Description |
|---------|---------|-------------|
| `retryIntervalMs` | `500` | Milliseconds between add-to-cart retries |
| `maxRetries` | `3600` | Total retry attempts (~30 min at 500ms) |
| `pollIntervalMs` | `2000` | How often to check if the product page is live |
| `printArticleNumber` | `74494_350813_28340` | Article number for the printing service |

Most users won't need to change these.

## Other scripts

| Command | Purpose |
|---------|---------|
| `npm start` | The main bot (interactive) |
| `npm run bot` | Bot using `config.js` values (no prompts) |
| `npm run test-run` | Test against an in-stock jersey (verifies API works) |
| `npm run test-failure` | See what error responses look like |
| `npm run check-print` | Verify print article number across jerseys |
| `npm run recon` | Full network traffic capture (for development) |

## FAQ

**Will this get me banned?**
The bot uses the same public API that the website's own JavaScript uses. There's no authentication bypass or rate limit evasion — it's just faster because it skips loading the frontend.

**Why does the cart not show up in my account?**
The bot creates an anonymous cart (not tied to your logged-in session). This doesn't matter — the checkout URL works independently and you complete payment there.

**What if the add-to-cart keeps failing?**
The server is overloaded. The bot retries every 500ms for 30 minutes. Last time the overload lasted about an hour, so you may want to increase `maxRetries` in `config.js` if needed.

**Can I run multiple instances for different sizes?**
Yes. Open multiple terminal windows and run `npm start` in each with a different size selection.

**Does it work for other jerseys (away kit, kids, etc.)?**
Yes — just paste the correct product URL when prompted.
