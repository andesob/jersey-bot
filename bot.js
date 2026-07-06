const { request } = require('playwright');
const config = require('./config');

// Torshov Sport Jersey Bot
// Uses direct GraphQL API calls to storeapi.jetshop.io
// Much faster than clicking through the overwhelmed frontend

const STORE_API = 'https://storeapi.jetshop.io/';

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
        customerComments { name required }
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

async function main() {
  console.log('=== TORSHOV SPORT JERSEY BOT ===');
  console.log(`Target: ${config.productUrl}`);
  console.log(`Size: ${config.size} | Player: #${config.playerNumber} ${config.playerName}`);
  console.log(`Printing: ${config.skipPrinting ? 'OFF (plain jersey)' : 'ON'}`);
  console.log('');

  // Create API context (Node-level HTTP, no CORS issues)
  const apiContext = await request.newContext({
    baseURL: STORE_API,
    extraHTTPHeaders: API_HEADERS,
  });

  // Step 1: Poll for product availability
  console.log('[1/4] Polling for product availability...');
  console.log('       (Will check every 2s until the product page is live)');
  const productData = await pollForProduct(apiContext);

  if (!productData) {
    console.log('ERROR: Could not load product data. Exiting.');
    await apiContext.dispose();
    return;
  }

  console.log(`       Found product: ${productData.name}`);
  console.log(`       Article: ${productData.articleNumber}`);
  console.log(`       Stock: ${productData.stockStatus?.text}`);

  // Step 2: Find the correct variant (size L)
  console.log('[2/4] Finding size L variant...');
  const variant = findVariant(productData, config.size);

  if (!variant) {
    console.log(`ERROR: Size ${config.size} not found. Available sizes:`);
    if (productData.variants?.values) {
      productData.variants.values.forEach((v) => {
        console.log(`  ${v.values.join(', ')} -> ${v.articleNumber} (${v.stockStatus?.text || 'unknown'})`);
      });
    }
    await apiContext.dispose();
    return;
  }

  console.log(`       Found: ${variant.articleNumber} (${variant.stockStatus?.text || 'available'})`);

  // Step 3: Add to cart via API with aggressive retries
  console.log('[3/4] Adding to cart...');
  const cartResult = await addToCartWithRetry(apiContext, variant.articleNumber);

  if (cartResult) {
    // Step 4: Open checkout in default browser (where user is already logged in)
    console.log('[4/4] SUCCESS! Opening checkout in your default browser...');
    console.log('');
    console.log('***********************************************');
    console.log('*  JERSEY IN CART - COMPLETE PAYMENT NOW!     *');
    console.log('***********************************************');
    console.log('');
    console.log(`Cart ID: ${cartResult.cartId}`);
    console.log(`Checkout: ${cartResult.checkoutUrl}`);
    console.log('');

    openBrowser(cartResult.checkoutUrl);
  } else {
    console.log('');
    console.log('Failed after all retries. Opening product page as fallback...');
    openBrowser(config.productUrl);
  }

  await apiContext.dispose();
}

function openBrowser(url) {
  const { exec } = require('child_process');
  const command = process.platform === 'win32' ? `start "" "${url}"`
    : process.platform === 'darwin' ? `open "${url}"`
    : `xdg-open "${url}"`;
  exec(command);
}

async function pollForProduct(apiContext) {
  const productPath = new URL(config.productUrl).pathname;
  let attempt = 0;

  while (true) {
    attempt++;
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
      // Page not available yet
    }

    if (attempt === 1) {
      console.log('       Product not available yet. Retrying...');
    } else if (attempt % 30 === 0) {
      console.log(`       Still waiting... (${Math.round((attempt * config.pollIntervalMs) / 1000)}s elapsed)`);
    }
    await sleep(config.pollIntervalMs);
  }
}

function findVariant(product, targetSize) {
  if (!product.variants || !product.variants.values) return null;

  for (const variant of product.variants.values) {
    if (variant.values.some((v) => v.toUpperCase() === targetSize.toUpperCase())) {
      return variant;
    }
  }
  return null;
}

async function addToCartWithRetry(apiContext, variantArticleNumber) {
  let attempt = 0;
  let cartId = null;

  // Generate a configId (base64 timestamp - links jersey + print together)
  const configId = Buffer.from(Date.now().toString()).toString('base64');

  let items;

  if (config.skipPrinting) {
    items = [
      {
        articleNumber: variantArticleNumber,
        quantity: 1,
        comments: [],
      },
    ];
    console.log('       Mode: Plain jersey (no printing)');
  } else {
    const printArticleNumber = config.printArticleNumber;
    const extraValue = `${printArticleNumber} / Spillernavn (KR 299) "${config.playerNumber} ${config.playerName}" (+KR 0,-)`;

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
        articleNumber: printArticleNumber,
        quantity: 1,
        comments: [
          { name: 'configId', value: configId },
          { name: 'extra-1', value: extraValue },
          { name: 'hideThis', value: '1' },
        ],
      },
    ];
    console.log(`       Mode: With printing (#${config.playerNumber} ${config.playerName})`);
  }

  const startTime = Date.now();

  while (attempt < config.maxRetries) {
    attempt++;
    const elapsed = Math.round((Date.now() - startTime) / 1000);

    try {
      const result = await graphqlRequest(apiContext, {
        operationName: 'addMultipleToCart',
        variables: { cartId: cartId, items: items },
        query: ADD_TO_CART_MUTATION,
      });

      if (result?.data?.addMultipleToCart?.cart?.id) {
        const cart = result.data.addMultipleToCart.cart;
        console.log(`       SUCCESS on attempt ${attempt}! (${elapsed}s) Cart: ${cart.id} (${cart.totalQuantity} items)`);
        return {
          cartId: cart.id,
          checkoutUrl: cart.externalCheckoutUrl,
        };
      }

      if (result?.errors) {
        const msg = result.errors[0]?.message || JSON.stringify(result.errors);

        // Detect permanent failures (don't retry these)
        const permanent = msg.includes('not found') || msg.includes('does not exist');
        if (permanent) {
          console.log(`       PERMANENT ERROR: ${msg}`);
          console.log('       The article number may be wrong. Aborting retries.');
          return null;
        }

        if (attempt <= 5 || attempt % 50 === 0) {
          console.log(`       Attempt ${attempt} (${elapsed}s): ${msg}`);
        }
      }
    } catch (e) {
      // Network errors (timeout, connection refused) — keep retrying
      if (attempt <= 5 || attempt % 50 === 0) {
        console.log(`       Attempt ${attempt} (${elapsed}s): ${e.message}`);
      }
    }

    await sleep(config.retryIntervalMs);
  }

  const totalTime = Math.round((Date.now() - startTime) / 1000);
  console.log(`       Gave up after ${attempt} attempts (${totalTime}s).`);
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
