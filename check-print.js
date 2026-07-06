const { chromium } = require('playwright');
const path = require('path');

// Opens a browser so you can add different jerseys with printing to the cart.
// Captures the print article number used for each one.
// Try a few different national team jerseys to see if they all use the same print article.

async function main() {
  console.log('=== CHECK PRINT ARTICLE NUMBERS ===');
  console.log('');
  console.log('Instructions:');
  console.log('  1. Navigate to different jersey pages (Norway, England, Brazil, etc.)');
  console.log('  2. Select a size, pick any player name, enable marking');
  console.log('  3. Click "Legg i handlekurv"');
  console.log('  4. Repeat for other jerseys');
  console.log('  5. Close the browser when done');
  console.log('');

  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();

  const printArticles = [];

  page.on('request', (request) => {
    if (request.url() !== 'https://storeapi.jetshop.io/' || request.method() !== 'POST') return;
    const body = request.postData();
    if (!body || !body.includes('addMultipleToCart')) return;

    try {
      const parsed = JSON.parse(body);
      if (parsed.operationName !== 'addMultipleToCart') return;

      const items = parsed.variables.items || [];
      for (const item of items) {
        const hasHideThis = item.comments?.some((c) => c.name === 'hideThis');
        if (hasHideThis) {
          // This is the printing service item
          printArticles.push(item.articleNumber);
          console.log(`\n  *** PRINT ARTICLE FOUND: ${item.articleNumber} ***`);

          const extra = item.comments?.find((c) => c.name === 'extra-1');
          if (extra) {
            console.log(`      Details: ${extra.value}`);
          }
          console.log(`      Total unique print articles so far: ${[...new Set(printArticles)].length}`);
          console.log('');
        }
      }
    } catch (e) {
      // ignore
    }
  });

  await page.goto('https://www.torshovsport.no');
  console.log('Browser opened. Go add some jerseys with printing!\n');

  await new Promise((resolve) => browser.on('disconnected', resolve));

  console.log('\n=== RESULTS ===');
  const unique = [...new Set(printArticles)];
  console.log(`Total add-to-cart attempts: ${printArticles.length}`);
  console.log(`Unique print article numbers: ${unique.length}`);
  unique.forEach((a) => console.log(`  - ${a}`));

  if (unique.length === 1) {
    console.log(`\nAll jerseys use the same print article: ${unique[0]}`);
    console.log('This is what the bot should use.');
  } else if (unique.length > 1) {
    console.log('\nDifferent jerseys use different print articles!');
    console.log('The bot may need to discover this dynamically.');
  }
}

main().catch(console.error);
