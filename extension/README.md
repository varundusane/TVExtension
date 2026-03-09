# TradingView Signal Capture Chrome Extension

## Overview
This Chrome extension captures TradingView buy/sell arrows (green/red) only on candle close and sends them to a configurable webhook URL.

## Architecture
- **content.js**: Observes TradingView DOM for buy/sell arrows using MutationObserver.
- **background.js**: Receives messages from content script and sends webhook POST requests.
- **popup.html / popup.js**: Provides UI for configuring webhook URL.
- **manifest.json**: Defines permissions, scripts, and extension metadata.

## Data Flow
1. `content.js` detects a new buy/sell arrow when a candle closes.
2. It sends a message `{ type: 'SEND_SIGNAL', payload: { signal, timestamp, symbol } }` to `background.js`.
3. `background.js` retrieves the webhook URL from `chrome.storage.sync` and sends a POST request.
4. `popup.js` allows users to set and save the webhook URL.

## JSON Payload Format
```json
{
  "signal": "BUY" | "SELL",
  "timestamp": "2026-03-06T06:18:00Z",
  "symbol": "BTCUSD"
}
```

## Performance and Security Considerations
- **Debouncing**: Prevent multiple triggers per candle using timestamp comparison.
- **Error Handling**: Logs webhook failures and invalid URLs.
- **Efficient DOM Monitoring**: Uses MutationObserver with subtree monitoring.
- **Storage Security**: Webhook URL stored securely in `chrome.storage.sync`.

## Installation
1. Open Chrome → Extensions → Manage Extensions → Load Unpacked.
2. Select the `extension/` directory.
3. Open TradingView chart and configure webhook via popup.

## Future Enhancements
- Add support for multiple webhooks.
- Include candle data (open, close, high, low) in payload.
- Add visual indicator for successful signal capture.