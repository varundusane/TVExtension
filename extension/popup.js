// popup.js v3
document.addEventListener('DOMContentLoaded', () => {
  const webhookInput = document.getElementById('webhookUrl');
  const saveBtn      = document.getElementById('saveBtn');
  const statusDiv    = document.getElementById('status');
  const logContainer = document.getElementById('logContainer');
  const manualScanBtn= document.getElementById('manualScanBtn');
  const debugBtn     = document.getElementById('debugBtn');

  // Load saved webhook URL
  chrome.storage.sync.get(['webhookUrl'], (result) => {
    if (result.webhookUrl) webhookInput.value = result.webhookUrl;
  });

  // Load stored logs
  chrome.storage.local.get({ logs: [] }, (data) => {
    logContainer.innerHTML = '';
    data.logs.forEach((log) => appendLog(log));
  });

  // Save
  saveBtn.addEventListener('click', () => {
    const url = webhookInput.value.trim();
    if (!url) { statusDiv.textContent = 'Enter a valid URL'; statusDiv.style.color = 'red'; return; }
    chrome.storage.sync.set({ webhookUrl: url }, () => {
      statusDiv.textContent = '✓ Saved!';
      statusDiv.style.color = '#4ade80';
      setTimeout(() => (statusDiv.textContent = ''), 2000);
    });
  });

  // Manual scan
  manualScanBtn.addEventListener('click', () => {
    sendToTab({ type: 'MANUAL_SCAN' });
    setStatus('Scanning…');
  });

  // Debug — dumps candidate elements to console
  if (debugBtn) {
    debugBtn.addEventListener('click', () => {
      sendToTab({ type: 'DEBUG_DOM' });
      setStatus('Check DevTools console…');
    });
  }

  // Clear logs
  const clearBtn = document.getElementById('clearBtn');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      chrome.storage.local.set({ logs: [] });
      logContainer.innerHTML = '';
    });
  }

  // Live updates from background
  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === 'LOG_SIGNAL') appendLog(message.payload, true);
  });

  function sendToTab(msg) {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]?.id) chrome.tabs.sendMessage(tabs[0].id, msg);
    });
  }

  function setStatus(text) {
    statusDiv.textContent = text;
    statusDiv.style.color = '#aaa';
    setTimeout(() => (statusDiv.textContent = ''), 2500);
  }

  function appendLog(log, prepend = false) {
    const entry = document.createElement('div');
    entry.style.cssText = 'padding:3px 0;border-bottom:1px solid #222;font-size:11px;';
    const badge = log.signal === 'BUY' ? '🟢' : '🔴';
    const time  = new Date(log.timestamp).toLocaleTimeString();
    entry.textContent = `${badge} ${log.symbol}  ${log.signal}  ${time}`;
    if (prepend) logContainer.prepend(entry);
    else         logContainer.appendChild(entry);
  }
});
