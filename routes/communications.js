const express = require('express');
const { getDatabase } = require('../config/database');
const { requireAuth } = require('../middleware/auth');
const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const db = getDatabase();
  const day = req.query.day || null;

  let subscribers = [];
  if (day) {
    subscribers = db.prepare(`
      SELECT s.*, l.line_number,
        (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE subscriber_id = s.id AND strftime('%Y-%m', payment_date) = strftime('%Y-%m', 'now')) as paid_this_month
      FROM subscribers s
      LEFT JOIN lines l ON s.line_id = l.id
      WHERE s.renewal_day = ? AND s.is_active = 1
      ORDER BY s.name
    `).all(parseInt(day));
  } else {
    subscribers = db.prepare(`
      SELECT s.*, l.line_number,
        (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE subscriber_id = s.id AND strftime('%Y-%m', payment_date) = strftime('%Y-%m', 'now')) as paid_this_month
      FROM subscribers s
      LEFT JOIN lines l ON s.line_id = l.id
      WHERE s.is_active = 1
      ORDER BY s.renewal_day, s.name
    `).all();
  }

  const templates = db.prepare('SELECT * FROM message_templates ORDER BY category, name').all();
  const recentComm = db.prepare(`
    SELECT c.*, s.name as subscriber_name, s.phone as subscriber_phone
    FROM communications c
    LEFT JOIN subscribers s ON c.subscriber_id = s.id
    ORDER BY c.created_at DESC LIMIT 50
  `).all();

  res.render('communications/index', {
    title: 'التواصل مع العملاء',
    subscribers,
    templates,
    recentComm,
    filters: { day }
  });
});

router.get('/send/:subscriberId', requireAuth, (req, res) => {
  const db = getDatabase();
  const subscriber = db.prepare(`
    SELECT s.*, l.line_number 
    FROM subscribers s 
    LEFT JOIN lines l ON s.line_id = l.id 
    WHERE s.id = ?
  `).get(req.params.subscriberId);
  if (!subscriber) return res.redirect('/communications');

  const templates = db.prepare('SELECT * FROM message_templates ORDER BY category, name').all();

  res.render('communications/send', {
    title: 'إرسال رسالة - ' + subscriber.name,
    subscriber,
    templates,
    now: new Date().toISOString().slice(0, 10)
  });
});

router.post('/send/:subscriberId', requireAuth, (req, res) => {
  const { message, type } = req.body;
  const db = getDatabase();
  const subscriber = db.prepare('SELECT * FROM subscribers WHERE id = ?').get(req.params.subscriberId);
  if (!subscriber) return res.redirect('/communications');

  db.prepare(`
    INSERT INTO communications (subscriber_id, type, message, status, direction, sent_at)
    VALUES (?, ?, ?, 'sent', 'outgoing', datetime('now'))
  `).run(subscriber.id, type || 'whatsapp', message);

  req.flash('success', 'تم تسجيل الرسالة');
  res.redirect('/communications');
});

router.post('/log-message', requireAuth, (req, res) => {
  const { subscriber_id, message, type } = req.body;
  const db = getDatabase();
  db.prepare(`
    INSERT INTO communications (subscriber_id, type, message, status, direction, sent_at)
    VALUES (?, ?, ?, 'sent', 'outgoing', datetime('now'))
  `).run(subscriber_id, type || 'whatsapp', message);
  res.json({ success: true });
});

router.get('/templates', requireAuth, (req, res) => {
  const db = getDatabase();
  const templates = db.prepare('SELECT * FROM message_templates ORDER BY category, name').all();
  res.render('communications/templates', { title: 'قوالب الرسائل', templates });
});

router.get('/templates/new', requireAuth, (req, res) => {
  res.render('communications/template-form', { title: 'إضافة قالب جديد', template: null });
});

router.post('/templates/new', requireAuth, (req, res) => {
  const { name, content, category } = req.body;
  const db = getDatabase();
  db.prepare('INSERT INTO message_templates (name, content, category) VALUES (?, ?, ?)').run(name, content, category || 'general');
  req.flash('success', 'تم إضافة القالب');
  res.redirect('/communications/templates');
});

router.get('/templates/:id/edit', requireAuth, (req, res) => {
  const db = getDatabase();
  const template = db.prepare('SELECT * FROM message_templates WHERE id = ?').get(req.params.id);
  if (!template) return res.redirect('/communications/templates');
  res.render('communications/template-form', { title: 'تعديل القالب', template });
});

router.post('/templates/:id/edit', requireAuth, (req, res) => {
  const { name, content, category } = req.body;
  const db = getDatabase();
  db.prepare('UPDATE message_templates SET name=?, content=?, category=? WHERE id=?').run(name, content, category || 'general', req.params.id);
  req.flash('success', 'تم تحديث القالب');
  res.redirect('/communications/templates');
});

router.post('/templates/:id/delete', requireAuth, (req, res) => {
  const db = getDatabase();
  db.prepare('DELETE FROM message_templates WHERE id = ?').run(req.params.id);
  req.flash('success', 'تم حذف القالب');
  res.redirect('/communications/templates');
});

router.get('/history', requireAuth, (req, res) => {
  const db = getDatabase();
  const subscriberId = req.query.subscriber_id || null;

  let query = `
    SELECT c.*, s.name as subscriber_name, s.phone as subscriber_phone
    FROM communications c
    LEFT JOIN subscribers s ON c.subscriber_id = s.id
  `;
  const params = [];
  if (subscriberId) {
    query += ' WHERE c.subscriber_id = ?';
    params.push(subscriberId);
  }
  query += ' ORDER BY c.created_at DESC LIMIT 100';
  const logs = db.prepare(query).all(...params);

  res.render('communications/history', { title: 'سجل التواصل', logs, subscriberId });
});

module.exports = router;
