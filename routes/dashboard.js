const express = require('express');
const { getDatabase } = require('../config/database');
const { requireAuth } = require('../middleware/auth');
const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const db = getDatabase();

  const totalLines = db.prepare('SELECT COUNT(*) as count FROM lines WHERE is_active = 1').get();
  const totalSubscribers = db.prepare('SELECT COUNT(*) as count FROM subscribers WHERE is_active = 1').get();
  const totalTasks = db.prepare("SELECT COUNT(*) as count FROM tasks WHERE status = 'pending'").get();
  const totalPaymentsMonth = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) as total FROM payments 
    WHERE strftime('%Y-%m', payment_date) = strftime('%Y-%m', 'now')
  `).get();

  const renewalsDay1 = db.prepare(`
    SELECT COUNT(*) as count, COALESCE(SUM(package_price), 0) as total 
    FROM subscribers WHERE renewal_day = 1 AND is_active = 1
  `).get();

  const renewalsDay15 = db.prepare(`
    SELECT COUNT(*) as count, COALESCE(SUM(package_price), 0) as total 
    FROM subscribers WHERE renewal_day = 15 AND is_active = 1
  `).get();

  const recentPayments = db.prepare(`
    SELECT p.*, s.name as subscriber_name, s.phone as subscriber_phone
    FROM payments p
    JOIN subscribers s ON p.subscriber_id = s.id
    ORDER BY p.created_at DESC LIMIT 10
  `).all();

  const pendingTasks = db.prepare(`
    SELECT t.*, u.name as assigned_to_name
    FROM tasks t
    LEFT JOIN users u ON t.assigned_to = u.id
    WHERE t.status = 'pending' OR t.status = 'in_progress'
    ORDER BY t.due_date ASC LIMIT 10
  `).all();

  const linesByType = db.prepare(`
    SELECT type, COUNT(*) as count FROM lines WHERE is_active = 1 GROUP BY type
  `).all();

  res.render('dashboard/index', {
    title: 'لوحة التحكم',
    totalLines: totalLines.count,
    totalSubscribers: totalSubscribers.count,
    totalTasks: totalTasks.count,
    totalPaymentsMonth: totalPaymentsMonth.total,
    renewalsDay1,
    renewalsDay15,
    recentPayments,
    pendingTasks,
    linesByType
  });
});

module.exports = router;
