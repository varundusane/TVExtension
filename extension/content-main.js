// content-main.js v8 — MAIN world
// ROOT CAUSE FIX: TradingView keeps ALL historical BUY/SELL labels visible on screen.
// We must ONLY fire when a brand-new label node is inserted into the DOM AFTER page load.
// Solution:
//   - Ignore everything present at startup (snapshot existing labels at init)
//   - Only react to MutationObserver addedNodes after init
//   - One pending signal per type; emit on candle close (minute tick)
//   - Strict: a candle can only produce ONE signal (last one wins if multiple come in)

(function () {
  'use strict';

  // ── State ──────────────────────────────────────────────────────────────────
  let initialized = false;

  // Candle-close buffer: only ONE pending signal total (most recent signal wins)
  // Key = currentMinute(), value = {signal, symbol, detectedAt}
  let pendingSignal = null;

  function currentMinute() { return new Date().toISOString().slice(0, 16); }
  let lastMinute = currentMinute();

  setInterval(() => {
    const now = currentMinute();
    if (now !== lastMinute) {
      lastMinute = now;
      if (pendingSignal) {
        console.log('[TVMonitor] ⏰ CANDLE CLOSE — emitting:', pendingSignal.signal, pendingSignal.symbol);
        window.postMessage({
          __tvMonitor: true,
          signal: pendingSignal.signal,
          symbol: pendingSignal.symbol,
          timestamp: new Date().toISOString(),
          source: 'candle-close',
        }, '*');
        pendingSignal = null;
      }
    }
  }, 3000);

  function getSymbol() {
    return document.title.match(/^([A-Z0-9./]+)/)?.[1] || 'UNKNOWN';
  }

  // ── Color detection ────────────────────────────────────────────────────────
  function parseRgba(s) {
    const m = s?.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    return m ? [+m[1], +m[2], +m[3], m[4] !== undefined ? +m[4] : 1] : null;
  }
  function isTransparent(r, g, b, a) {
    return (a < 0.05) || (r < 5 && g < 5 && b < 5);
  }
  function dist(r1,g1,b1,r2,g2,b2) {
    return Math.abs(r1-r2)+Math.abs(g1-g2)+Math.abs(b1-b2);
  }

  const GREEN_REFS = [[8,153,129],[38,166,154],[0,137,123],[0,150,136],[76,175,80],[38,222,129],[0,200,83],[22,198,98],[46,204,113]];
  const RED_REFS   = [[242,54,69],[239,83,80],[229,57,53],[255,23,68],[211,47,47],[178,34,34],[255,82,82],[244,67,54],[220,20,60]];

  function isGreen(r,g,b) {
    if (GREEN_REFS.some(([rr,gg,bb]) => dist(r,g,b,rr,gg,bb) < 50)) return true;
    return (g > 100 && g > r*1.1 && r < 200) || (g > 80 && b > 80 && g > r*1.2 && b > r*1.2);
  }
  function isRed(r,g,b) {
    if (RED_REFS.some(([rr,gg,bb]) => dist(r,g,b,rr,gg,bb) < 50)) return true;
    return r > 150 && r > g*1.6 && r > b*1.6;
  }

  function colorOfNode(node) {
    const cs = window.getComputedStyle(node);
    for (const prop of ['backgroundColor','borderTopColor','fill']) {
      const rgba = parseRgba(cs[prop]);
      if (rgba && !isTransparent(...rgba)) {
        if (isGreen(rgba[0],rgba[1],rgba[2])) return 'BUY';
        if (isRed(rgba[0],rgba[1],rgba[2]))   return 'SELL';
      }
    }
    return null;
  }

  function findSignalColor(el) {
    let node = el;
    for (let i = 0; i < 20 && node && node !== document.body; i++, node = node.parentElement) {
      const s = colorOfNode(node);
      if (s) return s;
      if (node.parentElement) {
        for (const sib of node.parentElement.children) {
          if (sib === node) continue;
          const ss = colorOfNode(sib);
          if (ss) return ss;
          for (const child of sib.children) {
            const cs2 = colorOfNode(child);
            if (cs2) return cs2;
          }
        }
      }
    }
    return null;
  }

  // ── Label text extraction ──────────────────────────────────────────────────
  const SKIP = '[data-name="order-panel"],[data-name="buy-sell-buttons"],[class*="orderPanel"],[class*="widgetbar"],[class*="header-chart-panel"]';

  function getSignalFromElement(el) {
    if (!el || el.nodeType !== 1) return null;
    const text = (el.textContent || '').trim().toUpperCase().replace(/\s+/g,'');
    const isBuy  = text === 'BUY'  || text.startsWith('BUY');
    const isSell = text === 'SELL' || text.startsWith('SELL');
    if (!isBuy && !isSell) return null;

    const rect = el.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4 || rect.width > 300 || rect.height > 120) return null;
    if (rect.top < 40 || rect.bottom > window.innerHeight - 40) return null;
    if (el.closest(SKIP) || el.closest('button') || el.closest('[role="button"]')) return null;

    const textSig  = isBuy ? 'BUY' : 'SELL';
    const colorSig = findSignalColor(el);
    return colorSig === textSig ? textSig : null;
  }

  // ── Snapshot existing labels at startup ───────────────────────────────────
  // We record a fingerprint of every label visible on the chart RIGHT NOW.
  // Any label matching these fingerprints will be ignored — they're historical.
  const existingLabelFingerprints = new Set();

  function fingerprintEl(el) {
    const rect = el.getBoundingClientRect();
    const text = (el.textContent||'').trim().toUpperCase().replace(/\s+/g,'').slice(0,10);
    // Use rounded X position + text as fingerprint
    return `${text}|${Math.round(rect.left/5)*5}`;
  }

  function snapshotExistingLabels() {
    document.querySelectorAll('div,span').forEach(el => {
      const text = (el.textContent||'').trim().toUpperCase().replace(/\s+/g,'');
      if (!text.startsWith('BUY') && !text.startsWith('SELL')) return;
      const rect = el.getBoundingClientRect();
      if (rect.width < 4 || rect.width > 300) return;
      existingLabelFingerprints.add(fingerprintEl(el));
    });
    console.log('[TVMonitor-MAIN] Snapshotted', existingLabelFingerprints.size, 'existing labels (will be ignored)');
    initialized = true;
  }

  // ── Process a newly added node ─────────────────────────────────────────────
  function processNewNode(node) {
    if (!initialized || !node || node.nodeType !== 1) return;

    // Walk the subtree to find label elements
    const candidates = [node, ...node.querySelectorAll('div,span')];
    for (const el of candidates) {
      const sig = getSignalFromElement(el);
      if (!sig) continue;

      // Check against snapshot — if this fingerprint existed at startup, skip it
      const fp = fingerprintEl(el);
      if (existingLabelFingerprints.has(fp)) {
        console.log('[TVMonitor-MAIN] Skipping historical label:', fp);
        continue;
      }

      // This is genuinely new — buffer it (latest signal wins)
      pendingSignal = { signal: sig, symbol: getSymbol(), detectedAt: new Date().toISOString() };
      console.log(`[TVMonitor-MAIN] 🕐 Buffered NEW ${sig} for candle close`);
      break; // one signal per mutation batch
    }
  }

  // ── MutationObserver — ONLY on chart-markup-table ─────────────────────────
  let markupObserver = null;

  function attachMarkupObserver() {
    const pane = document.querySelector('.chart-markup-table,[class*="chart-markup-table"]');
    if (!pane || markupObserver) return false;

    markupObserver = new MutationObserver(muts => {
      for (const m of muts) {
        for (const n of m.addedNodes) {
          if (n.nodeType === 1) processNewNode(n);
        }
      }
    });
    markupObserver.observe(pane, { childList: true, subtree: true });
    console.log('[TVMonitor-MAIN] markup observer ready ✓');

    // Snapshot AFTER attaching observer so we don't miss anything
    setTimeout(snapshotExistingLabels, 500);
    return true;
  }

  const initPoller = setInterval(() => {
    if (attachMarkupObserver()) clearInterval(initPoller);
  }, 400);

  // Watch for symbol change — reset snapshot so new chart's labels aren't blocked
  let lastTitle = document.title;
  setInterval(() => {
    if (document.title !== lastTitle) {
      lastTitle = document.title;
      existingLabelFingerprints.clear();
      pendingSignal = null;
      console.log('[TVMonitor-MAIN] Symbol changed — fingerprints reset');
      // Re-snapshot after chart reloads
      setTimeout(snapshotExistingLabels, 2000);
    }
  }, 1000);

  // ── Popup commands ─────────────────────────────────────────────────────────
  window.addEventListener('message', e => {
    if (!e.data?.__tvMonitorCmd) return;

    if (e.data.__tvMonitorCmd === 'MANUAL_SCAN') {
      // Force-emit pending signal immediately (for testing)
      if (pendingSignal) {
        console.log('[TVMonitor-MAIN] Manual flush:', pendingSignal);
        window.postMessage({ __tvMonitor: true, ...pendingSignal, source: 'manual' }, '*');
        pendingSignal = null;
      } else {
        console.log('[TVMonitor-MAIN] No pending signal to flush');
      }
    }

    if (e.data.__tvMonitorCmd === 'DEBUG_DOM') {
      console.log('[TVMonitor-MAIN] === DEBUG ===');
      console.log('Pending signal:', pendingSignal);
      console.log('Initialized:', initialized);
      console.log('Snapshot size:', existingLabelFingerprints.size);
      const results = [];
      document.querySelectorAll('div,span').forEach(el => {
        const text = (el.textContent||'').trim().toUpperCase().replace(/\s+/g,'');
        if (!text.startsWith('BUY') && !text.startsWith('SELL')) return;
        const rect = el.getBoundingClientRect();
        if (rect.width < 4 || rect.width > 300 || rect.height < 4 || rect.height > 120) return;
        if (rect.top < 40 || rect.bottom > window.innerHeight - 40) return;
        const fp = fingerprintEl(el);
        results.push({
          text: text.slice(0,15),
          size: `${Math.round(rect.width)}x${Math.round(rect.height)}`,
          colorSig: findSignalColor(el),
          inSnapshot: existingLabelFingerprints.has(fp),
          fp,
        });
      });
      console.table(results);
    }
  });

  console.log('[TVMonitor-MAIN] v8 loaded — snapshot-based new-label detection');
})();
