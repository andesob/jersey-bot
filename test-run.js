const { request } = require('playwright');

// TEST SCRIPT: Verify the bot logic works against the England jersey
// (which is currently in stock). Does NOT complete checkout.
// This proves the API calls work before the real Norway drop.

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
        product { id name }
      }
    }
  }
}`;

async function main() {
  console.log('=== TEST RUN: England Jersey ===');
  console.log('This verifies the API flow works. Will add to cart then remove.\n');

  // Use Playwright's request API (Node-level HTTP, no CORS restrictions)
  const apiContext = await request.newContext({
    baseURL: STORE_API,
    extraHTTPHeaders: API_HEADERS,
  });

  // Step 1: Load product data
  console.log('[1] Loading England jersey product data...');
  const routeResult = await graphqlRequest(apiContext, {
    operationName: 'route',
    variables: {
      path: '/fotball/supporterutstyr/landslag/england/nike-england-vm-2026-fotballdrakt-hjemme',
      first: 40,
      offset: 0,
      orderBy: null,
      orderByDirection: 'DESCENDING',
      filters: { listFilters: [], rangeFilters: [], booleanFilters: [], multiListFilters: [] },
    },
    query: ROUTE_QUERY,
  });

  const product = routeResult?.data?.route?.object;
  if (!product) {
    console.log('ERROR: Could not load product. Response:', JSON.stringify(routeResult, null, 2));
    await apiContext.dispose();
    return;
  }

  console.log(`    Product: ${product.name}`);
  console.log(`    Article: ${product.articleNumber}`);
  console.log(`    Stock: ${product.stockStatus?.text}`);
  console.log(`    Variants:`);

  if (product.variants?.values) {
    for (const v of product.variants.values) {
      console.log(`      ${v.values.join(', ')} -> ${v.articleNumber} (${v.stockStatus?.text || '?'})`);
    }
  }

  // Step 2: Find size L
  const sizeL = product.variants?.values?.find((v) =>
    v.values.some((val) => val.toUpperCase() === 'L')
  );

  if (!sizeL) {
    console.log('\nERROR: Size L not found!');
    await apiContext.dispose();
    return;
  }

  console.log(`\n[2] Size L variant: ${sizeL.articleNumber}`);

  // Step 3: Add to cart (plain, no printing for test)
  console.log('[3] Adding to cart (plain, no printing)...');
  const cartResult = await graphqlRequest(apiContext, {
    operationName: 'addMultipleToCart',
    variables: {
      cartId: null,
      items: [
        {
          articleNumber: sizeL.articleNumber,
          quantity: 1,
          comments: [],
        },
      ],
    },
    query: ADD_TO_CART_MUTATION,
  });

  if (cartResult?.data?.addMultipleToCart?.cart?.id) {
    const cart = cartResult.data.addMultipleToCart.cart;
    console.log(`    SUCCESS! Cart ID: ${cart.id}`);
    console.log(`    Items in cart: ${cart.totalQuantity}`);
    console.log(`    Checkout URL: ${cart.externalCheckoutUrl}`);

    // Step 4: Verify - query the cart
    console.log('\n[4] Verifying cart contents...');
    for (const item of cart.items) {
      console.log(`    - ${item.product.name} | ${item.variant.values.join(', ')} | Art: ${item.articleNumber}`);
    }

    // Step 5: Open checkout in default browser (where you're already logged in)
    console.log('\n[5] Opening checkout in your default browser...');
    const { exec } = require('child_process');
    const openCmd = process.platform === 'win32' ? `start "" "${cart.externalCheckoutUrl}"`
      : process.platform === 'darwin' ? `open "${cart.externalCheckoutUrl}"`
      : `xdg-open "${cart.externalCheckoutUrl}"`;
    exec(openCmd);
  } else {
    console.log('    FAILED! Response:', JSON.stringify(cartResult, null, 2));
  }

  console.log('\n=== TEST COMPLETE ===');
  await apiContext.dispose();
}

async function graphqlRequest(apiContext, body) {
  const response = await apiContext.post('/', {
    data: body,
  });
  return response.json();
}

main().catch(console.error);
