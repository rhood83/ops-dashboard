const express = require('express');
const router  = express.Router();
const https   = require('https');
const db      = require('../db');

const BASE_URL = 'https://api.cdlonline.ltd/shopify/support.php';

function fetchRaw(endpoint) {
  return new Promise((resolve, reject) => {
    const url = `${BASE_URL}?${endpoint}&smudger`;
    https.get(url, res => {
      let body = '';
      res.on('data', d => body += d);
      res.on('end', () => resolve(body));
      res.on('error', reject);
    }).on('error', reject);
  });
}

function ageHours(datetime) {
  if (!datetime) return null;
  return Math.round((Date.now() - new Date(datetime)) / 3600000 * 10) / 10;
}

// ── Lookup client codes from MariaDB by product code ─────────────────────────
async function lookupClients(skus) {
  if (!skus.length) return {};
  const placeholders = skus.map(() => '?').join(',');
  const [rows] = await db.query(`
    SELECT p.code AS product_code,
           c.code AS client_code
      FROM product p
INNER JOIN company c ON p.accID = c.ID
     WHERE p.code IN (${placeholders})
  `, skus);
  const map = {};
  for (const row of rows) map[row.product_code] = row.client_code;
  return map;
}

// ── WEBHOOK — HTML list ───────────────────────────────────────────────────────
function parseWebhook(html) {
  const items = [];
  const re = /href="[^"]*json=([^"]+)"[^>]*>([^<]+)<\/a>\s*:\s*<small>([^<]+)<\/small>/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const ref      = m[2].trim();
    const datetime = m[3].trim();
    const client   = ref.match(/^([A-Z]+)/)?.[1] || 'UNKNOWN';
    items.push({ ref, client, datetime, age_hours: ageHours(datetime), json_key: m[1] });
  }
  return items;
}

// ── STOCK — PHP array dump, client resolved via DB ───────────────────────────
function parseStockRaw(text) {
  const items  = [];
  const tsMatch = text.match(/(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
  const datetime = tsMatch ? `${tsMatch[1]} ${tsMatch[2]}` : null;

  const lines  = text.split('\n');
  let lastSku  = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('---') || line.startsWith('===') || line.startsWith('###')) continue;

    // SKU from Shopify array
    const skuMatch = line.match(/^\[sku\]\s*=>\s*(.+)/);
    if (skuMatch) { lastSku = skuMatch[1].trim(); continue; }

    // Shopify inventory quantity — provisional entry
    const shopifyQty = line.match(/^\[quantity\]\s*=>\s*(\d+)/);
    if (shopifyQty && lastSku) {
      const existing = items.find(x => x.sku === lastSku);
      if (!existing) {
        items.push({ sku: lastSku, stock_qty: parseInt(shopifyQty[1]), datetime, age_hours: ageHours(datetime) });
      }
      continue;
    }

    // prdCode from CDL array — canonical SKU reference
    const prdCode = line.match(/^\[prdCode\]\s*=>\s*(.+)/);
    if (prdCode) { lastSku = prdCode[1].trim(); continue; }

    // stockQty from CDL array — overwrite with authoritative value
    const stockQty = line.match(/^\[stockQty\]\s*=>\s*(\d+)/);
    if (stockQty && lastSku) {
      const existing = items.find(x => x.sku === lastSku);
      if (existing) {
        existing.stock_qty = parseInt(stockQty[1]);
      } else {
        items.push({ sku: lastSku, stock_qty: parseInt(stockQty[1]), datetime, age_hours: ageHours(datetime) });
      }
    }
  }

  return items;
}

// ── FULFILL — PHP array dump ──────────────────────────────────────────────────
function parseFulfillRaw(text) {
  const items = [];
  const tsMatch = text.match(/(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
  const datetime = tsMatch ? `${tsMatch[1]} ${tsMatch[2]}` : null;

  const lines = text.split('\n');
  let current = {};

  function flush() {
    const code = current.del_code || current.cart;
    if (code) items.push({ ...current, datetime, age_hours: ageHours(current.date || datetime) });
    current = {};
  }

  const fieldMap = {
    delCode: 'del_code', delID: 'del_id', cart: 'cart',
    date: 'date', postcode: 'postcode', courier: 'courier',
    podNumber: 'pod_number', podLink: 'pod_link', fulfillID: 'fulfill_id',
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('---') || line.startsWith('===') || line.startsWith('###')) { flush(); continue; }

    const m = line.match(/^\[(\w+)\]\s*=>\s*(.+)/);
    if (m) {
      const [, key, val] = m;
      if (key === 'delCode') flush();
      if (fieldMap[key]) current[fieldMap[key]] = val.trim();
    }
  }
  flush();

  return items.filter(i => i.del_code || i.cart);
}

// ── Summary ───────────────────────────────────────────────────────────────────
function summarise(items) {
  const today = new Date().toISOString().slice(0, 10);
  const byClient = {};
  for (const i of items) {
    const c = i.client || 'UNKNOWN';
    byClient[c] = (byClient[c] || 0) + 1;
  }
  return {
    total:     items.length,
    today:     items.filter(i => (i.datetime || '').startsWith(today)).length,
    clients:   Object.keys(byClient).length,
    by_client: byClient,
  };
}

// ── Routes ────────────────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const raw   = await fetchRaw('webhook');
    const items = parseWebhook(raw);
    res.json({ ok: true, endpoint: 'webhook', summary: summarise(items), data: items });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

router.get('/stock', async (req, res) => {
  try {
    const raw   = await fetchRaw('stock');
    const items = parseStockRaw(raw);

    // Resolve client codes via DB lookup on product code
    const skus      = [...new Set(items.map(i => i.sku))];
    const clientMap = await lookupClients(skus);

    for (const item of items) {
      item.client = clientMap[item.sku] || 'UNKNOWN';
    }

    res.json({ ok: true, endpoint: 'stock', summary: summarise(items), data: items });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

router.get('/fulfill', async (req, res) => {
  try {
    const raw   = await fetchRaw('fulfill');
    const items = parseFulfillRaw(raw);

    // Resolve client from del_code or cart field via delivery → company
    const codes = [...new Set(items.map(i => i.del_code || i.cart).filter(Boolean))];
    let deliveryClientMap = {};
    if (codes.length) {
      const placeholders = codes.map(() => '?').join(',');
      const [rows] = await db.query(`
        SELECT d.code  AS del_code,
               c.code  AS client_code
          FROM delivery d
    INNER JOIN company  c ON d.dAccID = c.ID
         WHERE d.code IN (${placeholders})
      `, codes);
      for (const row of rows) deliveryClientMap[row.del_code] = row.client_code;
    }

    for (const item of items) {
      const key = item.del_code || item.cart;
      item.client = deliveryClientMap[key] || 'UNKNOWN';
    }

    res.json({ ok: true, endpoint: 'fulfill', summary: summarise(items), data: items });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

module.exports = router;