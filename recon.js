const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

// This script opens a browser so you can:
// 1. Log into your Torshov Sport account
// 2. Navigate to a product page (the match jersey that's currently available)
// 3. Select size, player name, and try to add to cart
//
// It captures ALL network requests/responses so we can reverse-engineer
// the exact API calls needed for the bot.

const CAPTURE_FILE = path.join(__dirname, 'captured-requests.json');

async function main() {
  const captured = [];

  // Save after every request (so we don't lose data if process is killed)
  function saveCaptures() {
    fs.writeFileSync(CAPTURE_FILE, JSON.stringify(captured, null, 2));
  }

  const browser = await chromium.launch({
    headless: false,
    slowMo: 50,
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });

  const page = await context.newPage();

  // Capture ALL requests (not just filtered ones) - we'll filter later
  page.on('request', (request) => {
    const url = request.url();
    // Skip obvious static assets
    if (url.match(/\.(png|jpg|jpeg|gif|svg|ico|woff2?|ttf|eot|css)(\?|$)/)) return;
    // Skip tracking/analytics
    if (url.includes('google-analytics') || url.includes('gtag') || url.includes('facebook')) return;

    const entry = {
      timestamp: new Date().toISOString(),
      method: request.method(),
      url: url,
      headers: request.headers(),
      postData: request.postData(),
    };
    captured.push(entry);

    // Highlight POST requests more prominently
    if (request.method() === 'POST') {
      console.log(`\n*** [POST] ${url}`);
      if (request.postData()) {
        console.log(`    Body: ${request.postData().substring(0, 300)}`);
      }
    } else if (
      url.includes('/api') ||
      url.includes('graphql') ||
      url.includes('cart') ||
      url.includes('basket') ||
      url.includes('product')
    ) {
      console.log(`[${request.method()}] ${url}`);
    }

    saveCaptures();
  });

  page.on('response', async (response) => {
    const url = response.url();
    const status = response.status();

    // Capture response for POST requests and API calls
    if (
      response.request().method() === 'POST' ||
      url.includes('/api') ||
      url.includes('graphql') ||
      url.includes('cart') ||
      url.includes('basket') ||
      url.includes('product')
    ) {
      try {
        const body = await response.text();
        const existing = captured.find(
          (c) => c.url === url && c.method === response.request().method() && !c.response
        );
        if (existing) {
          existing.response = {
            status: status,
            body: body.substring(0, 10000),
          };
          saveCaptures();
        }
      } catch (e) {
        // Response body may not be available
      }
    }
  });

  // Also handle Ctrl+C gracefully
  process.on('SIGINT', () => {
    console.log('\n\nInterrupted! Saving captures...');
    saveCaptures();
    console.log(`Saved ${captured.length} requests to ${CAPTURE_FILE}`);
    process.exit(0);
  });

  // Navigate to Torshov Sport
  console.log('\n=== RECON MODE ===');
  console.log(`Captures will be saved to: ${CAPTURE_FILE}`);
  console.log('');
  console.log('Instructions:');
  console.log('1. Log into your account on torshovsport.no');
  console.log('2. Navigate to the Aero Fit match jersey page');
  console.log('3. Select size L, pick a player name, enable marking');
  console.log('4. Click "Legg i handlekurv" (add to cart)');
  console.log('5. Close the browser OR press Ctrl+C in terminal when done');
  console.log('');

  await page.goto('https://www.torshovsport.no');
  console.log('Browser opened. Capturing network traffic...\n');

  // Wait until the browser is closed manually
  await new Promise((resolve) => {
    browser.on('disconnected', resolve);
  });

  // Final save
  saveCaptures();
  console.log(`\nDone! Captured ${captured.length} requests.`);
  console.log(`Saved to: ${CAPTURE_FILE}`);

  // Print summary
  const postRequests = captured.filter((c) => c.method === 'POST');
  if (postRequests.length > 0) {
    console.log(`\n=== ${postRequests.length} POST REQUESTS CAPTURED ===`);
    postRequests.forEach((req) => {
      console.log(`\n  POST ${req.url}`);
      if (req.postData) console.log(`  Body: ${req.postData.substring(0, 300)}`);
      if (req.response) console.log(`  Response: ${req.response.status}`);
    });
  } else {
    console.log('\nNo POST requests captured. Make sure you tried clicking "add to cart".');
  }
}

main().catch(console.error);
