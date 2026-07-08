const express = require('express');
const router  = express.Router();
const db      = require('../db');

// GET /api/rhythm
// Per-client order rhythm analysis and alert status
router.get('/', async (req, res) => {
  try {
    // Pull last 90 days of delivery dates per customer
    const [rows] = await db.query(`
      SELECT
          c.ID                                    AS cus_id,
          c.code                                  AS customer,
          d.date                                  AS order_date,
          DAYOFWEEK(d.date)                       AS dow
        FROM       delivery d
        INNER JOIN company  c ON d.dAccID = c.ID
       WHERE d.date >= CURDATE() - INTERVAL 90 DAY
       ORDER BY c.code, d.date
    `);

    // Group by customer and compute rhythm
    const byCustomer = {};
    for (const row of rows) {
      if (!byCustomer[row.customer]) {
        byCustomer[row.customer] = { cus_id: row.cus_id, dates: [], weekendCount: 0 };
      }
      byCustomer[row.customer].dates.push(new Date(row.order_date));
      if (row.dow === 1 || row.dow === 7) byCustomer[row.customer].weekendCount++;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const results = [];

    for (const [customer, data] of Object.entries(byCustomer)) {
      // Deduplicate dates (multiple deliveries same day = still one order day)
      const uniqueDates = [...new Set(data.dates.map(d => d.toISOString().slice(0, 10)))]
        .map(s => new Date(s))
        .sort((a, b) => a - b);

      const orderDays    = uniqueDates.length;
      const lastOrder    = uniqueDates[uniqueDates.length - 1];
      const daysSince    = Math.round((today - lastOrder) / 86400000);
      const weekendPct   = Math.round((data.weekendCount / data.dates.length) * 100);

      // Compute gaps between consecutive order dates, cap at 14 to exclude shutdowns
      const gaps = [];
      for (let i = 1; i < uniqueDates.length; i++) {
        const gap = Math.round((uniqueDates[i] - uniqueDates[i - 1]) / 86400000);
        if (gap <= 14) gaps.push(gap);
      }

      let status, avgGap, stdGap, alertAfter, watchAfter, zScore;

      if (gaps.length >= 3) {
        avgGap = gaps.reduce((s, v) => s + v, 0) / gaps.length;
        const variance = gaps.reduce((s, v) => s + Math.pow(v - avgGap, 2), 0) / gaps.length;
        stdGap = Math.sqrt(variance);

        alertAfter = Math.max(2, avgGap + 2 * stdGap);
        watchAfter = Math.max(1, avgGap + stdGap);
        zScore     = stdGap > 0 ? (daysSince - avgGap) / stdGap : daysSince - avgGap;

        if (daysSince >= alertAfter)      status = 'ALERT';
        else if (daysSince >= watchAfter) status = 'WATCH';
        else                              status = 'OK';
      } else {
        status = 'NEW';
      }

      results.push({
        customer,
        order_days:   orderDays,
        last_order:   lastOrder.toISOString().slice(0, 10),
        days_since:   daysSince,
        avg_gap:      avgGap    != null ? Math.round(avgGap    * 10) / 10 : null,
        std_gap:      stdGap    != null ? Math.round(stdGap    * 10) / 10 : null,
        alert_after:  alertAfter != null ? Math.round(alertAfter * 10) / 10 : null,
        watch_after:  watchAfter != null ? Math.round(watchAfter * 10) / 10 : null,
        z_score:      zScore    != null ? Math.round(zScore    * 10) / 10 : null,
        weekend_pct:  weekendPct,
        status,
      });
    }

    // Sort: ALERT first, then WATCH, then by z_score desc
    const order = { ALERT: 0, WATCH: 1, OK: 2, NEW: 3 };
    results.sort((a, b) => {
      if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
      return (b.z_score ?? -99) - (a.z_score ?? -99);
    });

    const summary = {
      alert: results.filter(r => r.status === 'ALERT').length,
      watch: results.filter(r => r.status === 'WATCH').length,
      ok:    results.filter(r => r.status === 'OK').length,
      new:   results.filter(r => r.status === 'NEW').length,
    };

    res.json({ ok: true, summary, data: results });
  } catch (err) {
    console.error('[rhythm] query error:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

module.exports = router;
