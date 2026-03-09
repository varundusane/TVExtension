// background.js
// Receives SEND_SIGNAL messages from content.js and POSTs them to the configured webhook.

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type !== 'SEND_SIGNAL') return;

  const { signal, timestamp, symbol } = message.payload;

  chrome.storage.sync.get(['webhookUrl'], async (result) => {
    const webhookUrl = result.webhookUrl;

    if (!webhookUrl) {
      console.warn('[TradingViewMonitor] Webhook URL not configured — signal dropped:', signal);
      return;
    }

    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signal, timestamp, symbol }),
      });

      if (response.ok) {
        console.log('[TradingViewMonitor] Webhook sent:', signal, symbol, timestamp);
      } else {
        console.error('[TradingViewMonitor] Webhook failed:', response.status, response.statusText);
      }
    } catch (err) {
      console.error('[TradingViewMonitor] Webhook error:', err.message);
    }

    // Broadcast to popup so the log panel updates live
    chrome.runtime.sendMessage({
      type: 'LOG_SIGNAL',
      payload: { signal, timestamp, symbol },
    }).catch(() => {
      // Popup may not be open — that's fine
    });
  });
});
