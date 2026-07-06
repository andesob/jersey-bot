module.exports = {
  // Target product URL
  productUrl: 'https://www.torshovsport.no/fotball/supporterutstyr/landslag/norge/nike-norge-herrelandslaget-vm-2026-fotballdrakt-hjemme',

  // Jersey customization
  size: 'L',
  playerName: 'VASSBAKK AJER',
  playerNumber: '3',

  // Printing service article number
  // This was captured from a successful England jersey order.
  // It may be the same for Norway, or may differ - we'll verify during the next recon.
  printArticleNumber: '74494_350813_28340',

  // Set to true to skip printing and just buy the plain jersey (faster, higher success chance)
  skipPrinting: false,

  // Retry settings (500ms * 3600 = 30 minutes)
  retryIntervalMs: 500,
  maxRetries: 3600,

  // How often to check if the product page is live (before drop)
  pollIntervalMs: 2000,
};
