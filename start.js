const { request } = require('playwright');
const { Select, Input, Toggle } = require('enquirer');

// ============================================================
//  TORSHOV SPORT JERSEY BOT
//  Run this script, answer the prompts, and wait for the drop.
// ============================================================

const STORE_API = 'https://storeapi.jetshop.io/';
const PRINT_ARTICLE = '74494_350813_28340';

const API_HEADERS = {
  shopid: 'torshov',
  token: '359fd7c1-8e72-4270-b899-2bda9ae6ef57',
  currency: 'NOK',
  country: 'NO',
  culture: 'nb-NO',
  channelid: '1',
  name: 'Master',
  preview: 'false',
  'content-type': 'application/json',
  accept: '*/*',
};

const ROUTE_QUERY = `query route($path: String!, $first: Int, $offset: Int, $orderBy: ProductOrderOptions, $orderByDirection: SortDirection, $filters: FilterInput) {
  route(path: $path) {
    id
    path
    object {
      ... on Product {
        id
        articleNumber
        name
        stockStatus { buyable text }
        variants {
          options { name values }
          values {
            articleNumber
            values
            stockStatus { buyable text }
          }
        }
      }
    }
  }
}`;

const ADD_TO_CART_MUTATION = `mutation addMultipleToCart($cartId: String, $items: [AddMultipleToCartInput]!) {
  addMultipleToCart(cartId: $cartId, items: $items) {
    cart {
      id
      externalCheckoutUrl
      totalQuantity
      items {
        id
        quantity
        articleNumber
        variant { values articleNumber }
        product { id name articleNumber }
      }
    }
  }
}`;

// ─── Player roster ──────────────────────────────────────────

const PLAYERS = [
  { number: '1', name: 'NYLAND' },
  { number: '2', name: 'THORSBY' },
  { number: '3', name: 'VASSBAKK AJER' },
  { number: '4', name: 'ØSTIGÅRD' },
  { number: '5', name: 'MØLLER WOLFE' },
  { number: '6', name: 'BERG' },
  { number: '7', name: 'SØRLOTH' },
  { number: '8', name: 'BERGE' },
  { number: '9', name: 'BRAUT HAALAND' },
  { number: '10', name: 'ØDEGAARD' },
  { number: '11', name: 'STRAND LARSEN' },
  { number: '12', name: 'TANGVIK' },
  { number: '13', name: 'SELVIK' },
  { number: '14', name: 'AURSNES' },
  { number: '15', name: 'BJØRKAN' },
  { number: '16', name: 'HOLMGREN' },
  { number: '17', name: 'HEGGEM' },
  { number: '18', name: 'THORSTVEDT' },
  { number: '19', name: 'AASGAARD' },
  { number: '20', name: 'NUSA' },
  { number: '21', name: 'SCHJELDERUP' },
  { number: '22', name: 'BOBB' },
  { number: '23', name: 'HAUGE' },
  { number: '24', name: 'LANGÅS' },
  { number: '25', name: 'FALCHENER' },
  { number: '26', name: 'RYERSON' },
];

// ─── Main ───────────────────────────────────────────────────

async function main() {
  console.log('');
  console.log('  ╔══════════════════════════════════════════════╗');
  console.log('  ║       TORSHOV SPORT – JERSEY BOT            ║');
  console.log('  ╚══════════════════════════════════════════════╝');
  console.log('');

  // Product URL
  const productUrl = await new Input({
    message: 'Product URL',
    initial: 'https://www.torshovsport.no/fotball/supporterutstyr/landslag/norge/nike-norge-herrelandslaget-vm-2026-fotballdrakt-hjemme',
  }).run();

  // Size
  const size = await new Select({
    message: 'Size',
    choices: ['XS', 'S', 'M', 'L', 'XL', '2XL'],
    initial: 3, // L
  }).run();

  // Player name
  const wantPrint = await new Toggle({
    message: 'Add player name on the back?',
    enabled: 'Yes',
    disabled: 'No',
    initial: true,
  }).run();

  let playerNumber = '';
  let playerName = '';

  if (wantPrint) {
    const playerChoice = await new Select({
      message: 'Select player',
      choices: PLAYERS.map((p) => ({
        name: `${p.number.padStart(2)}  ${p.name}`,
        value: p.number,
      })),
      initial: 2, // Vassbakk Ajer (index 2 = #3)
    }).run();

    const selectedNumber = playerChoice.trim().split(' ')[0];
    const player = PLAYERS.find((p) => p.number === selectedNumber);
    if (player) {
      playerNumber = player.number;
      playerName = player.name;
    }
  }

  const skipPrinting = !wantPrint;
  const retryIntervalMs = 500;
  const maxRetries = 3600;

  // Show summary
  console.log('');
  console.log('  ┌─────────────────────────────────────────────┐');
  console.log(`  │ Jersey:  ${productUrl.split('/').pop().substring(0, 40)}`);
  console.log(`  │ Size:    ${size}`);
  if (!skipPrinting) {
    console.log(`  │ Print:   #${playerNumber} ${playerName}`);
  } else {
    console.log('  │ Print:   None (plain jersey)');
  }
  console.log('  │ Retry:   30 min if server is overloaded');
  console.log('  └─────────────────────────────────────────────┘');
  console.log('');

  // Pre-flight check
  console.log('  ⏳ Checking if product page is already live...');
  const apiContext = await request.newContext({
    baseURL: STORE_API,
    extraHTTPHeaders: API_HEADERS,
  });

  const productPath = new URL(productUrl).pathname;
  const preflight = await queryProduct(apiContext, productPath);

  if (preflight) {
    console.log(`  ✓ Product is LIVE: ${preflight.name}`);
    console.log(`  ✓ Available sizes: ${preflight.variants.values.map((v) => v.values[0]).join(', ')}`);
  } else {
    console.log('  ✗ Product page not live yet. Bot will poll every 2 seconds.');
    console.log('');
    console.log('  ╔══════════════════════════════════════════════╗');
    console.log('  ║  WAITING FOR DROP — leave this running...    ║');
    console.log('  ╚══════════════════════════════════════════════╝');
  }

  console.log('');

  // Step 1: Poll for product
  const productData = preflight || (await pollForProduct(apiContext, productPath));
  if (!productData) {
    console.log('  ERROR: Could not load product data.');
    await apiContext.dispose();
    return;
  }

  console.log(`  ✓ Product found: ${productData.name}`);

  // Step 2: Find variant
  const variant = findVariant(productData, size);
  if (!variant) {
    console.log(`  ✗ Size ${size} not found! Available:`);
    productData.variants.values.forEach((v) => {
      console.log(`    - ${v.values.join(', ')} (${v.stockStatus?.text || '?'})`);
    });
    await apiContext.dispose();
    return;
  }

  console.log(`  ✓ Size ${size} found: ${variant.articleNumber}`);

  // Step 3: Add to cart
  console.log('  ⏳ Adding to cart...');
  const cartResult = await addToCart(apiContext, variant.articleNumber, {
    skipPrinting,
    playerNumber,
    playerName,
    maxRetries,
    retryIntervalMs,
  });

  if (cartResult) {
    console.log('');
    console.log('  ╔══════════════════════════════════════════════╗');
    console.log('  ║  ✓ SUCCESS — JERSEY IN CART!                ║');
    console.log('  ╠══════════════════════════════════════════════╣');
    console.log('  ║  Opening checkout in your browser now...     ║');
    console.log('  ║  Complete payment to finish your order.      ║');
    console.log('  ╚══════════════════════════════════════════════╝');
    console.log('');
    console.log(`  Checkout: ${cartResult.checkoutUrl}`);
    console.log('');

    openBrowser(cartResult.checkoutUrl);
  } else {
    console.log('');
    console.log('  ╔══════════════════════════════════════════════╗');
    console.log('  ║  ✗ FAILED — Could not add to cart           ║');
    console.log('  ╠══════════════════════════════════════════════╣');
    console.log('  ║  Opening product page as fallback...         ║');
    console.log('  ║  Try manually from there.                    ║');
    console.log('  ╚══════════════════════════════════════════════╝');
    console.log('');

    openBrowser(productUrl);
  }

  await apiContext.dispose();
}

// ─── Utilities ──────────────────────────────────────────────

function openBrowser(url) {
  const { exec } = require('child_process');
  const command = process.platform === 'win32' ? `start "" "${url}"`
    : process.platform === 'darwin' ? `open "${url}"`
    : `xdg-open "${url}"`;
  exec(command);
}

// ─── Core functions ─────────────────────────────────────────

async function queryProduct(apiContext, productPath) {
  try {
    const result = await graphqlRequest(apiContext, {
      operationName: 'route',
      variables: {
        path: productPath,
        first: 40,
        offset: 0,
        orderBy: null,
        orderByDirection: 'DESCENDING',
        filters: { listFilters: [], rangeFilters: [], booleanFilters: [], multiListFilters: [] },
      },
      query: ROUTE_QUERY,
    });
    if (result?.data?.route?.object?.variants) {
      return result.data.route.object;
    }
  } catch (e) {
    // not available
  }
  return null;
}

async function pollForProduct(apiContext, productPath) {
  let attempt = 0;
  while (true) {
    attempt++;
    const product = await queryProduct(apiContext, productPath);
    if (product) return product;

    if (attempt % 30 === 0) {
      const elapsed = Math.round((attempt * 2000) / 1000);
      console.log(`  ... still waiting (${elapsed}s)`);
    }
    await sleep(2000);
  }
}

function findVariant(product, targetSize) {
  if (!product.variants?.values) return null;
  return product.variants.values.find((v) =>
    v.values.some((val) => val.toUpperCase() === targetSize.toUpperCase())
  );
}

async function addToCart(apiContext, variantArticleNumber, opts) {
  const { skipPrinting, playerNumber, playerName, maxRetries, retryIntervalMs } = opts;
  const configId = Buffer.from(Date.now().toString()).toString('base64');

  let items;
  if (skipPrinting) {
    items = [{ articleNumber: variantArticleNumber, quantity: 1, comments: [] }];
  } else {
    const extraValue = `${PRINT_ARTICLE} / Spillernavn (KR 299) "${playerNumber} ${playerName}" (+KR 0,-)`;
    items = [
      {
        articleNumber: variantArticleNumber,
        quantity: 1,
        comments: [
          { name: 'configId', value: configId },
          { name: 'extra-1', value: extraValue },
        ],
      },
      {
        articleNumber: PRINT_ARTICLE,
        quantity: 1,
        comments: [
          { name: 'configId', value: configId },
          { name: 'extra-1', value: extraValue },
          { name: 'hideThis', value: '1' },
        ],
      },
    ];
  }

  const startTime = Date.now();
  let attempt = 0;

  while (attempt < maxRetries) {
    attempt++;
    const elapsed = Math.round((Date.now() - startTime) / 1000);

    try {
      const result = await graphqlRequest(apiContext, {
        operationName: 'addMultipleToCart',
        variables: { cartId: null, items },
        query: ADD_TO_CART_MUTATION,
      });

      if (result?.data?.addMultipleToCart?.cart?.id) {
        const cart = result.data.addMultipleToCart.cart;
        console.log(`  ✓ Added on attempt ${attempt} (${elapsed}s)`);
        return { cartId: cart.id, checkoutUrl: cart.externalCheckoutUrl };
      }

      if (result?.errors) {
        const msg = result.errors[0]?.message || JSON.stringify(result.errors);
        if (msg.includes('not found') || msg.includes('does not exist')) {
          console.log(`  ✗ Permanent error: ${msg}`);
          return null;
        }
        if (attempt <= 3 || attempt % 60 === 0) {
          console.log(`  ⏳ Attempt ${attempt} (${elapsed}s): ${msg}`);
        }
      }
    } catch (e) {
      if (attempt <= 3 || attempt % 60 === 0) {
        console.log(`  ⏳ Attempt ${attempt} (${elapsed}s): ${e.message}`);
      }
    }

    await sleep(retryIntervalMs);
  }

  return null;
}

async function graphqlRequest(apiContext, body) {
  const response = await apiContext.post('/', { data: body });
  return response.json();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
