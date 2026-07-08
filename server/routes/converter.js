const express = require('express');
const router  = express.Router();
const https   = require('https');

const BASE_URL = 'https://api.cdlonline.ltd/process/support.php';

function fetchRaw(endpoint) {
  return new Promise((resolve, reject) => {
    const url = `${BASE_URL}?${endpoint}`;
    https.get(url, res => {
      let body = '';
      res.on('data', d => body += d);
      res.on('end', () => resolve(body));
      res.on('error', reject);
    }).on('error', reject);
  });
}

// ── Parse the carts HTML list ─────────────────────────────────────────────────
function parseCarts(html) {
  const items = [];
  const re = /href="[^"]*cid=(\d+)"[^>]*>(\d+)<\/a>\s*:\s*<small>([^<]+)<\/small>/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const cid      = m[1];
    const datetime = m[3].trim();
    const ageMs    = Date.now() - new Date(datetime);
    const ageMins  = Math.round(ageMs / 60000);
    items.push({ cid, datetime, age_mins: ageMins });
  }
  // Sort newest first
  items.sort((a, b) => new Date(b.datetime) - new Date(a.datetime));
  return items;
}

// ── Parse the convert result ──────────────────────────────────────────────────
function parseConvert(text) {
  const lines   = text.split('\n').map(l => l.trim()).filter(Boolean);
  const result  = { raw: text, version: null, timestamp: null, cart_count: 0, conversions: [] };

  for (const line of lines) {
    const verMatch = line.match(/^version\s*:\s*(.+)/);
    if (verMatch) { result.version = verMatch[1].trim(); continue; }

    const tsMatch = line.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+\-]\d{2}:\d{2})$/);
    if (tsMatch) { result.timestamp = tsMatch[1]; continue; }

    const cartsMatch = line.match(/^carts\s*:\s*(\d+)/);
    if (cartsMatch) { result.cart_count = parseInt(cartsMatch[1]); continue; }

    // Result line: 8701626 : v7wpqb21 : 8701626MO : THEREADINGAGENCY : P
    const convMatch = line.match(/^(\d+)\s*:\s*([^\s:]+)\s*:\s*([^\s:]+)\s*:\s*([^\s:]+)\s*:\s*(.+)/);
    if (convMatch) {
      result.conversions.push({
        cart_id:   convMatch[1],
        token:     convMatch[2],
        order_ref: convMatch[3],
        client:    convMatch[4],
        status:    convMatch[5].trim(),
      });
    }
  }
  return result;
}

// ── GET /api/converter/carts ──────────────────────────────────────────────────
router.get('/carts', async (req, res) => {
  try {
    const raw   = await fetchRaw('smudger');
    const items = parseCarts(raw);
    res.json({ ok: true, total: items.length, data: items });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── POST /api/converter/convert ───────────────────────────────────────────────
router.post('/convert', async (req, res) => {
  try {
    const raw    = await fetchRaw('convert&smudger');
    const result = parseConvert(raw);
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

module.exports = router;
