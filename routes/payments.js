const express = require('express');
const { getDatabase } = require('../config/database');
const { requireAuth } = require('../middleware/auth');
const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const db = getDatabase();
  const month = req.query.month || null;

  let query = `
    SELECT p.*, s.name as subscriber_name, s.phone as subscriber_phone, u.name as recorded_by_name
    FROM payments p
    JOIN subscribers s ON p.subscriber_id = s.id
    LEFT JOIN users u ON p.recorded_by = u.id
  `;
  const params = [];

  if (month) {
    query += ' WHERE strftime("%Y-%m", p.payment_date) = ?';
    params.push(month);
  }

  query += ' ORDER BY p.payment_date DESC LIMIT 100';
  const payments = db.prepare(query).all(...params);

  const totalMonth = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) as total FROM payments 
    WHERE strftime('%Y-%m', payment_date) = strftime('%Y-%m', 'now')
  `).get();

  const walletTotal = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) as total FROM payments 
    WHERE payment_method = 'wallet' AND strftime('%Y-%m', payment_date) = strftime('%Y-%m', 'now')
  `).get();

  const instapayTotal = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) as total FROM payments 
    WHERE payment_method = 'instapay' AND strftime('%Y-%m', payment_date) = strftime('%Y-%m', 'now')
  `).get();

  res.render('payments/index', {
    title: 'المدفوعات',
    payments,
    totalMonth: totalMonth.total,
    walletTotal: walletTotal.total,
    instapayTotal: instapayTotal.total,
    currentMonth: month || new Date().toISOString().slice(0, 7)
  });
});

router.get('/new', requireAuth, (req, res) => {
  const db = getDatabase();
  const subscriberId = req.query.subscriber_id || null;
  let subscriber = null;
  if (subscriberId) {
    subscriber = db.prepare('SELECT * FROM subscribers WHERE id = ?').get(subscriberId);
  }
  const subscribers = db.prepare('SELECT id, name, phone FROM subscribers WHERE is_active = 1 ORDER BY name').all();
  res.render('payments/form', { title: 'تسجيل دفعة جديدة', payment: null, subscriber, subscribers, errors: [] });
});

router.post('/new', requireAuth, (req, res) => {
  const { subscriber_id, amount, payment_method, payment_date, renewal_period, notes } = req.body;
  const errors = [];

  if (!subscriber_id) errors.push('المشترك مطلوب');
  if (!amount || amount <= 0) errors.push('المبلغ مطلوب');
  if (!payment_method) errors.push('طريقة الدفع مطلوبة');
  if (!payment_date) errors.push('تاريخ الدفع مطلوب');

  if (errors.length > 0) {
    const db = getDatabase();
    const subscribers = db.prepare('SELECT id, name, phone FROM subscribers WHERE is_active = 1 ORDER BY name').all();
    return res.render('payments/form', { title: 'تسجيل دفعة جديدة', payment: req.body, subscriber: null, subscribers, errors });
  }

  const db = getDatabase();
  db.prepare(`
    INSERT INTO payments (subscriber_id, amount, payment_method, payment_date, renewal_period, notes, recorded_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(subscriber_id, parseFloat(amount), payment_method, payment_date, renewal_period || null, notes || null, req.session.user.id);

  req.flash('success', 'تم تسجيل الدفعة بنجاح');
  res.redirect('/payments');
});

router.get('/by-renewal', requireAuth, (req, res) => {
  const db = getDatabase();
  const renewalDay = parseInt(req.query.day) || 15;

  const subscribers = db.prepare(`
    SELECT s.*, l.line_number, 
      (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE subscriber_id = s.id AND strftime('%Y-%m', payment_date) = strftime('%Y-%m', 'now')) as paid_this_month
    FROM subscribers s
    LEFT JOIN lines l ON s.line_id = l.id
    WHERE s.renewal_day = ? AND s.is_active = 1
    ORDER BY s.name
  `).all(renewalDay);

  res.render('payments/by-renewal', {
    title: 'مدفوعات التجديد - يوم ' + renewalDay,
    subscribers,
    renewalDay
  });
});

module.exports = router;
