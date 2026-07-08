const express = require('express');
const router  = express.Router();
const db      = require('../db');

// GET /api/orders
// All active deliveries — one row per delivery, with line count
router.get('/', async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT
          d.ID                                    AS del_id,
          d.date                                  AS created,
          d.code                                  AS del_code,
          c.code                                  AS customer,
          COALESCE(dt.code, '')                   AS del_type,
          DATEDIFF(CURDATE(), d.date)             AS age_days,
          COUNT(t.ID)                             AS line_count

        FROM       delivery    d
        INNER JOIN company     c   ON d.dAccID  = c.ID
        INNER JOIN transaction t   ON d.ID      = t.delID
        LEFT  JOIN deliveryx   dx  ON d.ID      = dx.linkID
                                   AND dx.catID  = 19
        LEFT  JOIN code        dt  ON dx.codeID = dt.ID

       WHERE d.active != 'n'

       GROUP BY d.ID, d.date, d.code, c.code, d.ams, dt.code
       ORDER BY d.date DESC, c.code ASC
    `);

    res.json({ ok: true, data: rows });
  } catch (err) {
    console.error('[orders] query error:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// GET /api/orders/stats/daily
// Daily delivery counts for the last 30 days (all deliveries, regardless of status)
router.get('/stats/daily', async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT
          DATE(d.date)         AS day,
          COUNT(DISTINCT d.ID) AS count

        FROM delivery d

       WHERE d.date >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)

       GROUP BY DATE(d.date)
       ORDER BY day ASC
    `);

    // Fill in any missing days with zero counts
    const map = {};
    rows.forEach(r => { map[r.day.toISOString().slice(0, 10)] = r.count; });

    const days = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      days.push({ day: key, count: map[key] || 0 });
    }

    res.json({ ok: true, data: days });
  } catch (err) {
    console.error('[orders/stats/daily] query error:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// GET /api/orders/:id
// Full line-item detail for one delivery
router.get('/:id', async (req, res) => {
  const delId = parseInt(req.params.id, 10);
  if (isNaN(delId)) return res.status(400).json({ ok: false, error: 'Invalid delivery ID' });

  try {
    const [rows] = await db.query(`
      SELECT
          d.ID                      AS del_id,
          d.date                    AS created,
          d.code                    AS del_code,
          c.code                    AS customer,
          COALESCE(dt.code, '')     AS del_type,
          p.code                    AS product_code,
          p.desx                    AS product_name,
          t.ID                      AS line_id

        FROM       delivery    d
        INNER JOIN company     c   ON d.dAccID  = c.ID
        INNER JOIN transaction t   ON d.ID      = t.delID
        INNER JOIN product     p   ON t.prdID   = p.ID
        LEFT  JOIN deliveryx   dx  ON d.ID      = dx.linkID
                                   AND dx.catID  = 19
        LEFT  JOIN code        dt  ON dx.codeID = dt.ID

       WHERE d.ID = ?
       ORDER BY t.ID ASC
    `, [delId]);

    if (rows.length === 0) return res.status(404).json({ ok: false, error: 'Delivery not found' });
    res.json({ ok: true, data: rows });
  } catch (err) {
    console.error('[orders/:id] query error:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

module.exports = router;
