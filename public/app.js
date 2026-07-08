// ── Navigation ───────────────────────────────────────────────────────────────
document.querySelectorAll('.nav-item').forEach(link => {
  link.addEventListener('click', e => {
    e.preventDefault();
    const page = link.dataset.page;
    document.querySelectorAll('.nav-item').forEach(l => l.classList.remove('active'));
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    link.classList.add('active');
    document.getElementById('page-' + page).classList.add('active');
    if (page === 'dashboard') loadDashboard();
    if (page === 'orders')    loadOrders();
    if (page === 'rhythm')    loadRhythm();
    if (page === 'webhook')   loadWebhook();
    if (page === 'stock')     loadStock();
    if (page === 'fulfill')   loadFulfill();
    if (page === 'agents')    loadAgents();
    if (page === 'powerbi')   loadPowerBi();
    if (page === 'servers')   loadServers();
  });
});

// ── Helpers ──────────────────────────────────────────────────────────────────
function fmt(v, dec = 1) { return v == null ? '—' : Number(v).toFixed(dec); }

function ageBadge(days) {
  if (days === 0) return '<span class="badge badge-ok">Today</span>';
  if (days <= 1)  return '<span class="badge badge-ok">1 day</span>';
  if (days <= 2)  return '<span class="badge badge-watch">' + days + ' days</span>';
  return '<span class="badge badge-alert">' + days + ' days</span>';
}
function ageHrBadge(hrs) {
  if (hrs < 6)  return '<span class="badge badge-ok">' + hrs + 'h</span>';
  if (hrs < 24) return '<span class="badge badge-watch">' + hrs + 'h</span>';
  return '<span class="badge badge-alert">' + hrs + 'h</span>';
}
function statusBadge(s) {
  const map = { ALERT: 'alert', WATCH: 'watch', OK: 'ok', NEW: 'new' };
  return `<span class="badge badge-${map[s] || 'new'}">${s}</span>`;
}
function barHtml(daysSince, alertAfter, status) {
  if (alertAfter == null) return '<span style="color:var(--text-faint);font-size:11px">no baseline</span>';
  const pct   = Math.min(100, Math.round((daysSince / alertAfter) * 100));
  const color = status === 'ALERT' ? '#E24B4A' : status === 'WATCH' ? '#BA7517' : '#639922';
  return `<div class="bar-wrap"><div class="bar-fill" style="width:${pct}%;background:${color}"></div></div>`;
}
async function api(path, opts = {}) {
  const res = await fetch(path, opts);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} (${path})`);
  return res.json();
}
function todayStr() { return new Date().toISOString().slice(0, 10); }

function renderShopifyMetrics(metricId, summary) {
  const el = document.getElementById(metricId);
  if (!el) return;
  const topClients = Object.entries(summary.by_client || {})
    .sort((a, b) => b[1] - a[1]).slice(0, 6)
    .map(([k, v]) => `<div class="metric"><div class="metric-label">${k}</div><div class="metric-value c-purple">${v}</div></div>`)
    .join('');
  el.innerHTML = `
    <div class="metric"><div class="metric-label">Total</div><div class="metric-value c-purple">${summary.total}</div></div>
    <div class="metric"><div class="metric-label">Today</div><div class="metric-value c-green">${summary.today}</div></div>
    <div class="metric"><div class="metric-label">Clients</div><div class="metric-value c-gray">${summary.clients}</div></div>
    ${topClients}
  `;
}

// ── ORDERS ───────────────────────────────────────────────────────────────────
let ordersData = [], ordersFilter = 'all';

async function loadOrders() {
  const body = document.getElementById('orders-body');
  body.innerHTML = '<tr><td colspan="7" class="loading">Loading…</td></tr>';
  try {
    const json = await api('/api/orders');
    if (!json.ok) throw new Error(json.error);
    ordersData = json.data;
    const today = ordersData.filter(r => r.age_days === 0).length;
    const aged  = ordersData.filter(r => r.age_days >= 2).length;
    document.getElementById('orders-metrics').innerHTML = `
      <div class="metric"><div class="metric-label">Total active</div><div class="metric-value c-purple">${ordersData.length}</div></div>
      <div class="metric"><div class="metric-label">Received today</div><div class="metric-value c-green">${today}</div></div>
      <div class="metric"><div class="metric-label">2 day+</div><div class="metric-value c-amber">${aged}</div></div>
    `;
    renderOrders();
  } catch (err) {
    body.innerHTML = `<tr><td colspan="7" class="loading log-err">Error: ${err.message}</td></tr>`;
  }
}

function renderOrders() {
  const filtered = ordersFilter === 'today' ? ordersData.filter(r => r.age_days === 0)
                 : ordersFilter === 'aged'  ? ordersData.filter(r => r.age_days >= 2)
                 : ordersData;
  const body = document.getElementById('orders-body');
  if (!filtered.length) { body.innerHTML = '<tr><td colspan="7" class="loading">No orders match.</td></tr>'; return; }
  body.innerHTML = filtered.map(r => `<tr>
    <td><strong>${r.customer}</strong></td>
    <td style="font-family:monospace;font-size:11px">${r.del_code}</td>
    <td>${new Date(r.created).toLocaleDateString('en-GB')}</td>
    <td>${ageBadge(r.age_days)}</td>
    <td>${r.line_count}</td>
    <td>${r.del_type || '—'}</td>
    <td><button class="btn btn-sm" onclick="loadDetail(${r.del_id},'${r.del_code} — ${r.customer}')">Detail</button></td>
  </tr>`).join('');
}

async function loadDetail(id, title) {
  const panel = document.getElementById('order-detail');
  const body  = document.getElementById('detail-body');
  document.getElementById('detail-title').textContent = title;
  panel.classList.remove('hidden');
  body.innerHTML = '<tr><td colspan="3" class="loading">Loading…</td></tr>';
  try {
    const json = await api('/api/orders/' + id);
    if (!json.ok) throw new Error(json.error);
    body.innerHTML = json.data.map((r, i) => `<tr>
      <td>${i + 1}</td>
      <td style="font-family:monospace;font-size:11px">${r.product_code}</td>
      <td>${r.product_name || '—'}</td>
    </tr>`).join('');
  } catch (err) {
    body.innerHTML = `<tr><td colspan="3" class="loading log-err">Error: ${err.message}</td></tr>`;
  }
}

document.getElementById('btn-close-detail').addEventListener('click', () => document.getElementById('order-detail').classList.add('hidden'));
document.getElementById('btn-refresh-orders').addEventListener('click', loadOrders);
document.querySelectorAll('[data-filter]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-filter]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    ordersFilter = btn.dataset.filter;
    renderOrders();
  });
});

// ── RHYTHM ───────────────────────────────────────────────────────────────────
let rhythmData = [], rhythmFilter = 'all', rhythmSearch = '';

async function loadRhythm() {
  const body = document.getElementById('rhythm-body');
  body.innerHTML = '<tr><td colspan="8" class="loading">Loading…</td></tr>';
  try {
    const json = await api('/api/rhythm');
    if (!json.ok) throw new Error(json.error);
    rhythmData = json.data;
    const s = json.summary;
    document.getElementById('rhythm-metrics').innerHTML = `
      <div class="metric"><div class="metric-label">Alert</div><div class="metric-value c-red">${s.alert}</div></div>
      <div class="metric"><div class="metric-label">Watch</div><div class="metric-value c-amber">${s.watch}</div></div>
      <div class="metric"><div class="metric-label">OK</div><div class="metric-value c-green">${s.ok}</div></div>
      <div class="metric"><div class="metric-label">Insufficient history</div><div class="metric-value c-gray">${s.new}</div></div>
    `;
    renderRhythm();
  } catch (err) {
    body.innerHTML = `<tr><td colspan="8" class="loading log-err">Error: ${err.message}</td></tr>`;
  }
}

function renderRhythm() {
  let rows = rhythmData;
  if (rhythmFilter !== 'all') rows = rows.filter(r => r.status === rhythmFilter);
  if (rhythmSearch) rows = rows.filter(r => r.customer.toLowerCase().includes(rhythmSearch.toLowerCase()));
  const body = document.getElementById('rhythm-body');
  if (!rows.length) { body.innerHTML = '<tr><td colspan="8" class="loading">No clients match.</td></tr>'; return; }
  body.innerHTML = rows.map(r => `<tr>
    <td><strong>${r.customer}</strong></td>
    <td>${statusBadge(r.status)}</td>
    <td>${r.days_since}d</td>
    <td>${fmt(r.avg_gap)}d</td>
    <td>${r.alert_after != null ? fmt(r.alert_after) + 'd' : '—'}</td>
    <td style="color:${r.z_score > 2 ? 'var(--red)' : r.z_score > 1 ? 'var(--amber)' : 'var(--text-muted)'}">${fmt(r.z_score)}</td>
    <td>${r.order_days}</td>
    <td>${barHtml(r.days_since, r.alert_after, r.status)}</td>
  </tr>`).join('');
}

document.getElementById('btn-refresh-rhythm').addEventListener('click', loadRhythm);
document.querySelectorAll('[data-rfilter]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-rfilter]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active'); rhythmFilter = btn.dataset.rfilter; renderRhythm();
  });
});
document.getElementById('rhythm-search').addEventListener('input', e => { rhythmSearch = e.target.value; renderRhythm(); });

// ── WEBHOOK ───────────────────────────────────────────────────────────────────
let webhookData = [], webhookFilter = 'all', webhookSearch = '';

async function loadWebhook() {
  const body = document.getElementById('webhook-body');
  body.innerHTML = '<tr><td colspan="5" class="loading">Loading…</td></tr>';
  try {
    const json = await api('/api/webhook');
    if (!json.ok) throw new Error(json.error);
    webhookData = json.data;
    renderShopifyMetrics('webhook-metrics', json.summary);
    renderWebhook();
  } catch (err) {
    body.innerHTML = `<tr><td colspan="5" class="loading log-err">Error: ${err.message}</td></tr>`;
  }
}

function renderWebhook() {
  const today = todayStr();
  let rows = webhookData;
  if (webhookFilter === 'today') rows = rows.filter(r => r.datetime.startsWith(today));
  if (webhookSearch) {
    const q = webhookSearch.toLowerCase();
    rows = rows.filter(r => r.ref.toLowerCase().includes(q) || r.client.toLowerCase().includes(q));
  }
  const body = document.getElementById('webhook-body');
  if (!rows.length) { body.innerHTML = '<tr><td colspan="5" class="loading">No records match.</td></tr>'; return; }
  const base = 'https://api.cdlonline.ltd/shopify/support.php';
  body.innerHTML = rows.map(r => `<tr>
    <td><strong>${r.client}</strong></td>
    <td style="font-family:monospace;font-size:11px">${r.ref}</td>
    <td>${r.datetime}</td>
    <td>${ageHrBadge(r.age_hours)}</td>
    <td><a href="${base}?smudger&json=${r.json_key}" target="_blank" class="ext-link"><i class="ti ti-external-link"></i></a></td>
  </tr>`).join('');
}

document.getElementById('btn-refresh-webhook').addEventListener('click', loadWebhook);
document.querySelectorAll('[data-wfilter]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-wfilter]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active'); webhookFilter = btn.dataset.wfilter; renderWebhook();
  });
});
document.getElementById('webhook-search').addEventListener('input', e => { webhookSearch = e.target.value; renderWebhook(); });

// ── STOCK ─────────────────────────────────────────────────────────────────────
let stockData = [], stockFilter = 'all', stockSearch = '';

async function loadStock() {
  const body = document.getElementById('stock-body');
  body.innerHTML = '<tr><td colspan="4" class="loading">Loading…</td></tr>';
  try {
    const json = await api('/api/webhook/stock');
    if (!json.ok) throw new Error(json.error);
    stockData = json.data;
    renderShopifyMetrics('stock-metrics', json.summary);
    renderStock();
  } catch (err) {
    body.innerHTML = `<tr><td colspan="4" class="loading log-err">Error: ${err.message}</td></tr>`;
  }
}

function renderStock() {
  let rows = stockData;
  if (stockSearch) {
    const q = stockSearch.toLowerCase();
    rows = rows.filter(r => r.sku.toLowerCase().includes(q) || r.client.toLowerCase().includes(q));
  }
  const body = document.getElementById('stock-body');
  if (!rows.length) { body.innerHTML = '<tr><td colspan="4" class="loading">No records match.</td></tr>'; return; }
  body.innerHTML = rows.map(r => `<tr>
    <td><strong>${r.client}</strong></td>
    <td style="font-family:monospace;font-size:11px">${r.sku}</td>
    <td><strong style="color:${r.stock_qty < 10 ? 'var(--red)' : r.stock_qty < 50 ? 'var(--amber)' : 'var(--green)'}">${r.stock_qty}</strong></td>
    <td>${r.datetime || '—'}</td>
  </tr>`).join('');
}

document.getElementById('btn-refresh-stock').addEventListener('click', loadStock);
document.querySelectorAll('[data-sfilter]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-sfilter]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active'); stockFilter = btn.dataset.sfilter; renderStock();
  });
});
document.getElementById('stock-search').addEventListener('input', e => { stockSearch = e.target.value; renderStock(); });

// ── FULFILL ───────────────────────────────────────────────────────────────────
let fulfillData = [], fulfillFilter = 'all', fulfillSearch = '';

async function loadFulfill() {
  const body = document.getElementById('fulfill-body');
  body.innerHTML = '<tr><td colspan="6" class="loading">Loading…</td></tr>';
  try {
    const json = await api('/api/webhook/fulfill');
    if (!json.ok) throw new Error(json.error);
    fulfillData = json.data;
    renderShopifyMetrics('fulfill-metrics', json.summary);
    renderFulfill();
  } catch (err) {
    body.innerHTML = `<tr><td colspan="6" class="loading log-err">Error: ${err.message}</td></tr>`;
  }
}

function renderFulfill() {
  const today = todayStr();
  let rows = fulfillData;
  if (fulfillFilter === 'today') rows = rows.filter(r => (r.date || '').startsWith(today));
  if (fulfillSearch) {
    const q = fulfillSearch.toLowerCase();
    rows = rows.filter(r => (r.del_code || '').toLowerCase().includes(q) || r.client.toLowerCase().includes(q));
  }
  const body = document.getElementById('fulfill-body');
  if (!rows.length) { body.innerHTML = '<tr><td colspan="6" class="loading">No records match.</td></tr>'; return; }
  body.innerHTML = rows.map(r => `<tr>
    <td><strong>${r.client}</strong></td>
    <td style="font-family:monospace;font-size:11px">${r.del_code || '—'}</td>
    <td>${r.date || '—'}</td>
    <td>${r.postcode || '—'}</td>
    <td>${r.courier || '—'}</td>
    <td>${r.pod_number
      ? (r.pod_link
          ? `<a href="${r.pod_link}" target="_blank" class="ext-link" title="${r.pod_number}">${r.pod_number} <i class="ti ti-external-link"></i></a>`
          : r.pod_number)
      : '—'}</td>
  </tr>`).join('');
}

document.getElementById('btn-refresh-fulfill').addEventListener('click', loadFulfill);
document.querySelectorAll('[data-ffilter]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-ffilter]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active'); fulfillFilter = btn.dataset.ffilter; renderFulfill();
  });
});
document.getElementById('fulfill-search').addEventListener('input', e => { fulfillSearch = e.target.value; renderFulfill(); });

// ── PROVISION ────────────────────────────────────────────────────────────────
function buildProvCmd() {
  const name    = document.getElementById('prov-name').value    || '<ClientName>';
  const type    = document.getElementById('prov-type').value;
  const domains = document.getElementById('prov-domains').value || '<domains>';
  return `.\\New-ClientSite.ps1 \\\n  -ClientName    "${name}" \\\n  -ClientType    ${type} \\\n  -AllowedDomains "${domains}"`;
}
document.getElementById('btn-prov-preview').addEventListener('click', () => {
  document.getElementById('prov-preview-box').textContent = buildProvCmd();
});
document.getElementById('btn-prov-run').addEventListener('click', async () => {
  const out = document.getElementById('prov-output');
  out.textContent = 'Running…';
  try {
    const json = await api('/api/scripts/provision', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientName:     document.getElementById('prov-name').value,
        clientType:     document.getElementById('prov-type').value,
        allowedDomains: document.getElementById('prov-domains').value,
      }),
    });
    out.className = 'log-box ' + (json.ok ? 'log-ok' : 'log-err');
    out.textContent = (json.stdout || '') + (json.stderr ? '\n[stderr]\n' + json.stderr : '');
  } catch (err) { out.className = 'log-box log-err'; out.textContent = 'Request failed: ' + err.message; }
});

// ── REVIEW ───────────────────────────────────────────────────────────────────
document.getElementById('btn-review-run').addEventListener('click', async () => {
  const out = document.getElementById('review-output');
  out.textContent = 'Running… (this may take several minutes)';
  try {
    const json = await api('/api/scripts/review', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tenantName:   document.getElementById('rev-tenant').value,
        outputFolder: document.getElementById('rev-folder').value || undefined,
      }),
    });
    out.className = 'log-box ' + (json.ok ? 'log-ok' : 'log-err');
    out.textContent = (json.stdout || '') + (json.stderr ? '\n[stderr]\n' + json.stderr : '');
  } catch (err) { out.className = 'log-box log-err'; out.textContent = 'Request failed: ' + err.message; }
});

// ── CLEAN ────────────────────────────────────────────────────────────────────
document.getElementById('btn-clean-run').addEventListener('click', async () => {
  const out = document.getElementById('clean-output');
  out.textContent = 'Running…';
  try {
    const json = await api('/api/scripts/clean', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientName: document.getElementById('clean-name').value }),
    });
    out.className = 'log-box ' + (json.ok ? 'log-ok' : 'log-err');
    out.textContent = (json.stdout || '') + (json.stderr ? '\n[stderr]\n' + json.stderr : '');
  } catch (err) { out.className = 'log-box log-err'; out.textContent = 'Request failed: ' + err.message; }
});

// ── SETTINGS ─────────────────────────────────────────────────────────────────
document.getElementById('btn-ping').addEventListener('click', async () => {
  const out = document.getElementById('ping-output');
  out.className = 'log-box'; out.textContent = 'Pinging…';
  try {
    const json = await api('/api/ping');
    out.className = 'log-box log-ok';
    out.textContent = 'API OK — ' + json.time;
  } catch (err) { out.className = 'log-box log-err'; out.textContent = 'Failed: ' + err.message; }
});

// ── DASHBOARD ────────────────────────────────────────────────────────────────
async function loadDashboard() {
  document.getElementById('dashboard-updated').textContent = '';

  // Run all four fetches in parallel
  const [ordersRes, rhythmRes, serversRes, dailyRes, agentsRes] = await Promise.allSettled([
    api('/api/orders'),
    api('/api/rhythm'),
    api('/api/servers'),
    api('/api/orders/stats/daily'),
    api('/api/agents/status'),
  ]);

  // ── Agents alert banner ──────────────────────────────────────────────────
  const agentBanner = document.getElementById('db-agent-banner');
  if (agentBanner && agentsRes.status === 'fulfilled' && agentsRes.value?.ok) {
    const stopped = agentsRes.value.agents.filter(a => !a.running);
    if (stopped.length > 0) {
      const linkPage = stopped.length === 1 && stopped[0].id === 'powerbi' ? 'powerbi' : 'agents';
      agentBanner.innerHTML = `
        <div style="background:var(--red-light);border:1px solid var(--red);border-radius:8px;padding:0.6rem 1rem;margin-bottom:0.75rem;display:flex;align-items:center;gap:0.75rem">
          <i class="ti ti-alert-triangle" style="color:var(--red)"></i>
          <span style="color:var(--red);font-weight:600;font-size:0.85rem">
            ${stopped.map(a => a.label).join(', ')} ${stopped.length === 1 ? 'is' : 'are'} not running
          </span>
          <button class="btn btn-sm" style="margin-left:auto" onclick="document.querySelector('.nav-item[data-page=${linkPage}]').click()">
            View
          </button>
        </div>`;
    } else {
      agentBanner.innerHTML = '';
    }
  }

  // ── Orders ──────────────────────────────────────────────────────────────
  const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };

  if (ordersRes.status === 'fulfilled' && ordersRes.value?.ok) {
    const orders  = ordersRes.value.data || [];
    const clients = [...new Set(orders.map(o => o.customer))];
    const oldest  = orders.reduce((max, o) => o.age_days > max ? o.age_days : max, 0);
    const oldestOrder = orders.find(o => o.age_days === oldest);

    setText('kpi-active-orders-val',   orders.length);
    setText('kpi-clients-ordering-val', clients.length);
    setText('kpi-oldest-order-val',    oldest + 'd');
    setText('kpi-oldest-order-sub',    oldestOrder ? oldestOrder.customer : '');

    const oldestCard = document.getElementById('kpi-oldest-order');
    if (oldestCard) {
      oldestCard.classList.remove('db-stat-danger', 'db-stat-warn');
      if (oldest >= 14) oldestCard.classList.add('db-stat-danger');
      else if (oldest >= 7) oldestCard.classList.add('db-stat-warn');
    }
  } else {
    console.error('[dashboard] orders:', ordersRes.reason?.message || 'failed');
    ['kpi-active-orders-val','kpi-oldest-order-val','kpi-clients-ordering-val'].forEach(id => setText(id, '!'));
  }

  // ── Rhythm ──────────────────────────────────────────────────────────────
  if (rhythmRes.status === 'fulfilled' && rhythmRes.value?.ok) {
    const rhythm = rhythmRes.value.data || [];
    setText('kpi-alerts-val',  rhythm.filter(r => r.status === 'ALERT').length);
    setText('kpi-watches-val', rhythm.filter(r => r.status === 'WATCH').length);
    setText('kpi-ok-val',      rhythm.filter(r => r.status === 'OK').length);
  } else {
    console.error('[dashboard] rhythm:', rhythmRes.reason?.message || 'failed');
    ['kpi-alerts-val','kpi-watches-val','kpi-ok-val'].forEach(id => setText(id, '!'));
  }

  // ── Servers ─────────────────────────────────────────────────────────────
  const grid = document.getElementById('kpi-servers-grid');
  if (grid) {
    if (serversRes.status === 'fulfilled' && serversRes.value?.ok) {
      const servers = serversRes.value.data || [];
      grid.innerHTML = servers.map(s => {
        if (!s.ok) return `
          <div class="db-server-item">
            <div class="db-server-name">${s.label}</div>
            <div class="db-server-uptime" style="color:var(--red)">Offline</div>
            <div class="db-server-load" style="color:var(--text-faint)">${s.ip}</div>
          </div>`;
        const loadCls = s.load1 >= 2 ? 'color:var(--red);font-weight:600' :
                        s.load1 >= 1 ? 'color:var(--amber);font-weight:600' : 'color:var(--green);font-weight:600';
        return `
          <div class="db-server-item">
            <div class="db-server-name">${s.label} <span style="font-weight:400;color:var(--text-faint)">${s.ip}</span></div>
            <div class="db-server-uptime">${s.uptime || '—'}</div>
            <div class="db-server-load">load <span style="${loadCls}">${s.load1 ?? '—'}</span> / ${s.load5 ?? '—'} / ${s.load15 ?? '—'}</div>
          </div>`;
      }).join('');
    } else {
      grid.innerHTML = '<div class="db-server-item"><span class="hint-text" style="color:var(--red)">Unable to reach servers</span></div>';
    }
  }

  // ── Agents & Gateway ─────────────────────────────────────────────────────
  const agentsGrid = document.getElementById('kpi-agents-grid');
  if (agentsGrid) {
    if (agentsRes.status === 'fulfilled' && agentsRes.value?.ok) {
      agentsGrid.innerHTML = agentsRes.value.agents.map(a => {
        const running  = a.running;
        const dotCls   = running ? 'db-agent-dot-green' : 'db-agent-dot-red';
        const statCls  = running ? 'db-agent-status-ok' : 'db-agent-status-err';
        const statusTx = running ? 'Running' : 'Stopped';
        const icon     = a.id === 'powerbi' ? 'ti-brand-powerbi' :
                         a.id === 'email'   ? 'ti-mail' : 'ti-printer';
        const linkPage = a.id === 'powerbi' ? 'powerbi' : 'agents';
        return `
          <div class="db-agent-item" onclick="document.querySelector('.nav-item[data-page=${linkPage}]').click()"
               data-tip="${running ? 'Running — click to manage' : 'Stopped — click to restart'}">
            <span class="db-agent-dot ${dotCls}"></span>
            <i class="ti ${icon}" style="font-size:14px;color:var(--text-muted)"></i>
            <span class="db-agent-name">${a.label}</span>
            <span class="db-agent-status ${statCls}">${statusTx}</span>
          </div>`;
      }).join('');
    } else {
      agentsGrid.innerHTML = '<div class="hint-text">Unable to check</div>';
    }
  }

  // ── Daily delivery chart ─────────────────────────────────────────────────
  const chartEl = document.getElementById('daily-chart');
  if (chartEl) {
    if (dailyRes.status === 'fulfilled' && dailyRes.value?.ok) {
      const days = dailyRes.value.data || [];
      const max  = Math.max(1, ...days.map(d => d.count));
      const todayKey = new Date().toISOString().slice(0, 10);
      chartEl.innerHTML = days.map(d => {
        const heightPct = (d.count / max) * 100;
        const dateObj   = new Date(d.day + 'T00:00:00');
        const label     = dateObj.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
        const isToday   = d.day === todayKey;
        return `
          <div class="bar-col ${isToday ? 'bar-col-today' : ''}" data-tip="${label}: ${d.count} deliver${d.count === 1 ? 'y' : 'ies'}">
            <div class="bar-col-value">${d.count}</div>
            <div class="bar-col-bar" style="height:${heightPct}%"></div>
            <div class="bar-col-label">${dateObj.getDate()}</div>
          </div>`;
      }).join('');
    } else {
      chartEl.innerHTML = '<div class="bar-chart-loading" style="color:var(--red)">Error loading chart</div>';
    }
  }

  const updatedEl = document.getElementById('dashboard-updated');
  if (updatedEl) updatedEl.textContent = 'Updated ' + new Date().toLocaleTimeString();
}

document.getElementById('btn-refresh-dashboard').addEventListener('click', loadDashboard);

// ── Boot ─────────────────────────────────────────────────────────────────────
// Start on dashboard
document.querySelector('.nav-item[data-page="dashboard"]').classList.add('active');
document.querySelector('.nav-item[data-page="orders"]').classList.remove('active');
document.getElementById('page-orders').classList.remove('active');
document.getElementById('page-dashboard').classList.add('active');
loadDashboard();

// ── BULK CONVERTER :: CONVERT ────────────────────────────────────────────────
document.getElementById('btn-run-convert').addEventListener('click', async () => {
  const log  = document.getElementById('convert-log');
  const wrap = document.getElementById('convert-result-wrap');
  const meta = document.getElementById('convert-meta');
  const tbody = document.getElementById('convert-tbody');
  log.className = 'log-box';
  log.textContent = 'Running convert…';
  wrap.style.display = 'none';
  try {
    const json = await api('/api/converter/convert', { method: 'POST' });
    if (!json.ok) { log.className = 'log-box log-err'; log.textContent = 'Error: ' + (json.error || 'Unknown'); return; }

    meta.textContent = `${json.timestamp || ''} · ${json.cart_count} cart(s) processed · version ${json.version || '—'}`;

    if (json.conversions.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="empty-row">No conversions returned</td></tr>';
    } else {
      tbody.innerHTML = json.conversions.map(c => `
        <tr>
          <td>${c.cart_id}</td>
          <td><strong>${c.order_ref}</strong></td>
          <td>${c.client}</td>
          <td><code>${c.token}</code></td>
          <td>${c.status}</td>
        </tr>`).join('');
    }
    wrap.style.display = '';
    log.className = 'log-box log-ok';
    log.textContent = `Done — ${json.cart_count} cart(s) converted at ${json.timestamp || 'unknown time'}`;
  } catch (err) {
    log.className = 'log-box log-err';
    log.textContent = 'Request failed: ' + err.message;
  }
});

// ── BULK CONVERTER :: CARTS ──────────────────────────────────────────────────
async function loadCarts() {
  const tbody = document.getElementById('carts-tbody');
  const count = document.getElementById('carts-count');
  tbody.innerHTML = '<tr><td colspan="3" class="empty-row">Loading…</td></tr>';
  try {
    const json = await api('/api/converter/carts');
    count.textContent = json.total + ' carts';
    if (!json.data || json.data.length === 0) {
      tbody.innerHTML = '<tr><td colspan="3" class="empty-row">No carts found</td></tr>';
      return;
    }
    tbody.innerHTML = json.data.map(c => {
      const age    = c.age_mins;
      const ageCls = age > 480 ? 'age-red' : age > 120 ? 'age-amber' : '';
      return `<tr>
        <td><strong>${c.cid}</strong></td>
        <td>${c.datetime}</td>
        <td class="${ageCls}">${age >= 60 ? Math.floor(age/60) + 'h ' + (age%60) + 'm' : age + ' min'}</td>
      </tr>`;
    }).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="3" class="empty-row log-err">Error: ${err.message}</td></tr>`;
  }
}

document.getElementById('btn-refresh-carts').addEventListener('click', loadCarts);

// Auto-load carts when page becomes active
document.querySelectorAll('.nav-item[data-page="converter-carts"]').forEach(el =>
  el.addEventListener('click', loadCarts));

// ── SERVERS ──────────────────────────────────────────────────────────────────
function loadColour(v) {
  if (v === null) return '';
  if (v >= 2.0) return 'color:var(--red);font-weight:600';
  if (v >= 1.0) return 'color:var(--amber);font-weight:600';
  return 'color:var(--green);font-weight:600';
}

async function loadServers() {
  const grid = document.getElementById('servers-grid');
  grid.innerHTML = '<div class="card"><div class="card-head"><span class="card-title">Loading…</span></div></div>';
  try {
    const json = await api('/api/servers');
    grid.innerHTML = json.data.map(s => {
      if (!s.ok) return `
        <div class="card">
          <div class="card-head">
            <span class="card-title">${s.label}</span>
            <span class="card-sub" style="color:var(--red)">offline</span>
          </div>
          <div class="form-body"><p class="hint-text">${s.ip}<br>${s.error || 'unreachable'}</p></div>
        </div>`;
      return `
        <div class="card">
          <div class="card-head">
            <span class="card-title">${s.label}</span>
            <span class="card-sub" style="color:var(--green)">● online</span>
          </div>
          <div class="form-body" style="padding:0.75rem 1rem">
            <p class="hint-text" style="margin:0 0 0.5rem">${s.ip}</p>
            <table style="width:100%;border:none;font-size:0.85rem">
              <tr><td style="color:var(--text-muted);padding:2px 0">uptime</td><td style="text-align:right;font-weight:600">${s.uptime || '—'}</td></tr>
              <tr><td style="color:var(--text-muted);padding:2px 0">load 1m</td><td style="text-align:right;${loadColour(s.load1)}">${s.load1 ?? '—'}</td></tr>
              <tr><td style="color:var(--text-muted);padding:2px 0">load 5m</td><td style="text-align:right;${loadColour(s.load5)}">${s.load5 ?? '—'}</td></tr>
              <tr><td style="color:var(--text-muted);padding:2px 0">load 15m</td><td style="text-align:right;${loadColour(s.load15)}">${s.load15 ?? '—'}</td></tr>
              <tr><td style="color:var(--text-muted);padding:2px 0">server time</td><td style="text-align:right">${s.time || '—'}</td></tr>
            </table>
          </div>
        </div>`;
    }).join('');
  } catch (err) {
    grid.innerHTML = `<div class="card"><div class="card-head"><span class="card-title" style="color:var(--red)">Error: ${err.message}</span></div></div>`;
  }
}

document.getElementById('btn-refresh-servers').addEventListener('click', loadServers);
document.querySelectorAll('.nav-item[data-page="servers"]').forEach(el =>
  el.addEventListener('click', loadServers));

// ── AGENTS ───────────────────────────────────────────────────────────────────
async function loadAgents() {
  const grid = document.getElementById('agents-grid');
  grid.innerHTML = '<div class="card"><div class="card-head"><span class="card-title">Checking processes…</span></div></div>';
  try {
    const json = await api('/api/agents/status');
    if (!json.ok) throw new Error(json.error);
    const agents = json.agents.filter(a => a.id !== 'powerbi');
    grid.innerHTML = agents.map(a => agentCard(a)).join('');
  } catch (err) {
    grid.innerHTML = `<div class="card"><div class="card-head"><span class="card-title" style="color:var(--red)">Error: ${err.message}</span></div></div>`;
  }
}

// ── POWER BI ─────────────────────────────────────────────────────────────────
async function loadPowerBi() {
  const grid = document.getElementById('powerbi-grid');
  grid.innerHTML = '<div class="card"><div class="card-head"><span class="card-title">Checking process…</span></div></div>';
  try {
    const json = await api('/api/agents/status');
    if (!json.ok) throw new Error(json.error);
    const pbi = json.agents.find(a => a.id === 'powerbi');
    grid.innerHTML = pbi ? agentCard(pbi) : '<div class="card"><div class="card-head"><span class="card-title">Not found</span></div></div>';
  } catch (err) {
    grid.innerHTML = `<div class="card"><div class="card-head"><span class="card-title" style="color:var(--red)">Error: ${err.message}</span></div></div>`;
  }
}

function agentCard(a) {
  const statusCls  = a.running ? 'color:var(--green)' : 'color:var(--red)';
  const statusIcon = a.running ? '● Running' : '● Stopped';
  const cardBorder = a.running ? '' : 'border-color:var(--red);';
  const icon       = a.id === 'powerbi' ? 'ti-brand-powerbi' :
                     a.id === 'email'   ? 'ti-mail' : 'ti-printer';
  const tip        = a.id === 'powerbi'
    ? 'Restarting will close the gateway process and relaunch it. You will need to sign in to the Gateway Configurator on the Azure VM to reconnect.'
    : 'Restarting will kill the current process and relaunch the Python script automatically.';
  return `
    <div class="card" style="${cardBorder}">
      <div class="card-head">
        <span class="card-title"><i class="ti ${icon}"></i> ${a.label}</span>
        <span style="${statusCls};font-size:0.8rem;font-weight:600">${statusIcon}</span>
      </div>
      <div class="form-body" style="padding:0.75rem 1rem">
        ${!a.running ? `<p style="color:var(--red);font-size:0.85rem;margin-bottom:0.75rem">⚠ This process is not running. Use the button below to restart it.</p>` : ''}
        ${a.id === 'powerbi' && a.running ? `<p class="hint-text" style="margin-bottom:0.75rem">Gateway is running. If data is not flowing, try restarting and re-entering your login credentials.</p>` : ''}
      </div>
      <div class="form-footer">
        <button class="btn ${a.running ? 'btn-secondary' : ''}"
                data-tip="${tip}"
                onclick="restartAgent('${a.id}', this)">
          <i class="ti ti-refresh"></i> ${a.running ? 'Restart' : 'Start'}
        </button>
      </div>
    </div>`;
}

async function restartAgent(id, btn) {
  const orig = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<i class="ti ti-loader-2"></i> Restarting…';

  try {
    const json = await api(`/api/agents/restart/${id}`, { method: 'POST' });
    if (!json.ok) throw new Error(json.error);

    if (json.requiresLogin) {
      const modal = document.getElementById('pbi-login-modal');
      modal.style.display = 'flex';
    }

    // Pause then refresh to show updated status
    await new Promise(r => setTimeout(r, 2000));
    if (id === 'powerbi') loadPowerBi(); else loadAgents();
  } catch (err) {
    btn.innerHTML = '<i class="ti ti-alert-circle"></i> Failed';
    btn.disabled = false;
    setTimeout(() => { btn.innerHTML = orig; }, 3000);
  }
}

document.getElementById('btn-refresh-agents').addEventListener('click', loadAgents);
document.getElementById('btn-refresh-powerbi').addEventListener('click', loadPowerBi);
document.getElementById('btn-pbi-modal-close').addEventListener('click', () => {
  document.getElementById('pbi-login-modal').style.display = 'none';
});
