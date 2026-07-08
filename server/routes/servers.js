const express = require('express');
const router  = express.Router();
const https   = require('https');

const LOCK = '9456';
const HASH = '61d0';

const SERVERS = [
  { id: 'live', label: 'live',  ip: '93.93.129.184',   host: 'office.cdlonline.ltd' },
  { id: 'beta', label: 'beta',  ip: '46.235.226.136',  host: 'test.cdlonline.ltd'   },
  { id: 'api',  label: 'api',   ip: '88.80.186.37',    host: 'api.cdlonline.ltd'    },
  { id: 'shop', label: 'shop',  ip: '46.235.225.205',  host: 'shop.cdlonline.ltd'   },
];

function fetchCpu(host) {
  return new Promise((resolve) => {
    const url = `https://${host}/system/cdlsys.php?lock=${LOCK}&hash=${HASH}&cpu`;
    const req = https.get(url, { timeout: 6000 }, res => {
      let body = '';
      res.on('data', d => body += d);
      res.on('end', () => resolve({ ok: true, raw: body.trim() }));
    });
    req.on('error', err => resolve({ ok: false, error: err.message }));
    req.on('timeout', ()  => { req.destroy(); resolve({ ok: false, error: 'timeout' }); });
  });
}

// Parse:  16:06:17 up 15 days, 22:48,  0 users,  load average: 0.05, 0.04, 0.00
function parseUptime(raw) {
  if (!raw) return {};
  const upMatch  = raw.match(/up\s+(.+?),\s+\d+\s+user/);
  const loadMatch = raw.match(/load average:\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)/);
  const timeMatch = raw.match(/^(\d+:\d+:\d+)/);
  return {
    time:    timeMatch  ? timeMatch[1]  : null,
    uptime:  upMatch    ? upMatch[1].trim() : null,
    load1:   loadMatch  ? parseFloat(loadMatch[1]) : null,
    load5:   loadMatch  ? parseFloat(loadMatch[2]) : null,
    load15:  loadMatch  ? parseFloat(loadMatch[3]) : null,
  };
}

router.get('/', async (req, res) => {
  const results = await Promise.all(
    SERVERS.map(async s => {
      const fetch  = await fetchCpu(s.host);
      const parsed = fetch.ok ? parseUptime(fetch.raw) : {};
      return { ...s, ...fetch, ...parsed };
    })
  );
  res.json({ ok: true, data: results });
});

module.exports = router;
