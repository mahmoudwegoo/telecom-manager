const express = require('express');
const { getDatabase } = require('../config/database');
const { requireAuth } = require('../middleware/auth');
const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const db = getDatabase();
  const month = req.query.month || null;

  let query = `
    SELECT i.*, l.line_number, l.owner_name 
    FROM line_invoices i
    JOIN lines l ON i.line_id = l.id
  `;
  const params = [];
  if (month) {
    query += ' WHERE i.invoice_month = ?';
    params.push(month);
  }
  query += ' ORDER BY i.invoice_month DESC, l.line_number';
  const invoices = db.prepare(query).all(...params);

  const summary = db.prepare(`
    SELECT invoice_month, COUNT(*) as count, COALESCE(SUM(amount), 0) as total,
      COALESCE(SUM(CASE WHEN status = 'pending' THEN amount ELSE 0 END), 0) as pending_total,
      COALESCE(SUM(CASE WHEN status = 'returned' THEN amount ELSE 0 END), 0) as returned_total
    FROM line_invoices
    GROUP BY invoice_month
    ORDER BY invoice_month DESC LIMIT 12
  `).all();

  res.render('invoices/index', { title: 'فواتير الخطوط', invoices, summary, currentMonth: month || '' });
});

module.exports = router;
