// content.js — ISOLATED world bridge + async message fix

(function () {
  'use strict';

  const firedKeys = new Set();

  function sendSignal(signal, symbol, timestamp) {
    const key = `${signal}|${symbol}|${new Date().toISOString().slice(0,16)}`;
    if (firedKeys.has(key)) return;
    firedKeys.add(key);
    setTimeout(() => firedKeys.delete(key), 90000);

    const payload = { signal, symbol, timestamp };
    console.log('[TVMonitor-ISOLATED] Sending signal:', payload);

    // Fire and forget — do NOT return true from listener (fixes async warning)
    chrome.runtime.sendMessage({ type: 'SEND_SIGNAL', payload }).catch(() => {});
    chrome.storage.local.get({ logs: [] }, data => {
      chrome.storage.local.set({ logs: [payload, ...data.logs].slice(0, 200) });
    });
  }

  // Receive from MAIN world
  window.addEventListener('message', e => {
    if (e.source !== window) return;
    const d = e.data;
    if (d?.__tvMonitor === true && d.signal) {
      sendSignal(d.signal, d.symbol, d.timestamp);
    }
  });

  // Forward popup commands to MAIN world
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'MANUAL_SCAN' || msg.type === 'DEBUG_DOM') {
      window.postMessage({ __tvMonitorCmd: msg.type }, '*');
    }
    // Do NOT return true — no async response needed
  });

  console.log('[TVMonitor-ISOLATED] Bridge v4 loaded');
})();
