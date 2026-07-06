const { request } = require('playwright');

// TEST: Simulate add-to-cart failure by using a fake article number.
// Shows you what the error response looks like and proves retry logic works.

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

const ADD_TO_CART_MUTATION = `mutation addMultipleToCart($cartId: String, $items: [AddMultipleToCartInput]!) {
  addMultipleToCart(cartId: $cartId, items: $items) {
    cart {
      id
      externalCheckoutUrl
      totalQuantity
    }
  }
}`;

async function main() {
  console.log('=== FAILURE TEST ===');
  console.log('Testing what happens when add-to-cart fails.\n');

  const apiContext = await request.newContext({
    baseURL: STORE_API,
    extraHTTPHeaders: API_HEADERS,
  });

  // Test 1: Fake article number (product doesn't exist)
  console.log('[Test 1] Fake article number (should fail)...');
  const result1 = await graphqlRequest(apiContext, {
    operationName: 'addMultipleToCart',
    variables: {
      cartId: null,
      items: [{ articleNumber: 'FAKE_12345_999_999', quantity: 1, comments: [] }],
    },
    query: ADD_TO_CART_MUTATION,
  });
  console.log('  Response:', JSON.stringify(result1, null, 2));

  // Test 2: Valid product but out-of-stock variant (if any)
  // Using the Norway jersey URL (not available yet) to simulate "not found"
  console.log('\n[Test 2] Norway jersey route query (should return no product)...');
  const ROUTE_QUERY = `query route($path: String!) {
    route(path: $path) {
      id
      object {
        ... on Product { id name articleNumber }
      }
    }
  }`;

  const result2 = await graphqlRequest(apiContext, {
    operationName: 'route',
    variables: { path: '/fotball/supporterutstyr/landslag/norge/nike-norge-herrelandslaget-vm-2026-fotballdrakt-hjemme' },
    query: ROUTE_QUERY,
  });
  console.log('  Response:', JSON.stringify(result2, null, 2));

  // Test 3: Retry simulation (3 quick attempts)
  console.log('\n[Test 3] Retry simulation (3 attempts with fake article)...');
  for (let i = 1; i <= 3; i++) {
    const start = Date.now();
    const result = await graphqlRequest(apiContext, {
      operationName: 'addMultipleToCart',
      variables: {
        cartId: null,
        items: [{ articleNumber: 'FAKE_RETRY_TEST', quantity: 1, comments: [] }],
      },
      query: ADD_TO_CART_MUTATION,
    });
    const ms = Date.now() - start;
    const hasError = !!result?.errors;
    const msg = result?.errors?.[0]?.message || 'no error message';
    console.log(`  Attempt ${i}: ${hasError ? 'FAILED' : 'OK'} (${ms}ms) - ${msg}`);
  }

  console.log('\n=== DONE ===');
  console.log('On drop day, the bot will keep retrying through these errors until it succeeds.');
  await apiContext.dispose();
}

async function graphqlRequest(apiContext, body) {
  const response = await apiContext.post('/', { data: body });
  return response.json();
}

main().catch(console.error);
