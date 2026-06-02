const express = require('express');
const { getDatabase } = require('../config/database');
const { requireAuth } = require('../middleware/auth');
const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const db = getDatabase();

  const day1Subscribers = db.prepare(`
    SELECT s.*, l.line_number, l.type as line_type,
      (SELECT COALESCE(SUM(amount), 0) FROM payments 
       WHERE subscriber_id = s.id AND renewal_period = strftime('%Y-%m', 'now')) as paid_amount
    FROM subscribers s
    LEFT JOIN lines l ON s.line_id = l.id
    WHERE s.renewal_day = 1 AND s.is_active = 1
    ORDER BY s.name
  `).all();

  const day15Subscribers = db.prepare(`
    SELECT s.*, l.line_number, l.type as line_type,
      (SELECT COALESCE(SUM(amount), 0) FROM payments 
       WHERE subscriber_id = s.id AND renewal_period = strftime('%Y-%m', 'now')) as paid_amount
    FROM subscribers s
    LEFT JOIN lines l ON s.line_id = l.id
    WHERE s.renewal_day = 15 AND s.is_active = 1
    ORDER BY s.name
  `).all();

  res.render('renewals/index', {
    title: 'إدارة التجديدات',
    day1Subscribers,
    day15Subscribers,
    now: new Date().toISOString().slice(0, 10)
  });
});

router.get('/reminders/:day', requireAuth, (req, res) => {
  const db = getDatabase();
  const day = parseInt(req.params.day);

  const unpaid = db.prepare(`
    SELECT s.*, l.line_number,
      (SELECT COALESCE(SUM(amount), 0) FROM payments 
       WHERE subscriber_id = s.id AND renewal_period = strftime('%Y-%m', 'now')) as paid_amount
    FROM subscribers s
    LEFT JOIN lines l ON s.line_id = l.id
    WHERE s.renewal_day = ? AND s.is_active = 1
    HAVING paid_amount = 0
    ORDER BY s.name
  `).all(day);

  res.render('renewals/reminders', {
    title: 'تذكيرات التجديد - يوم ' + day,
    subscribers: unpaid,
    day
  });
});

module.exports = router;
