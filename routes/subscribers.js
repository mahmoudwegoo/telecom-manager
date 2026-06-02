const express = require('express');
const { getDatabase } = require('../config/database');
const { requireAuth } = require('../middleware/auth');
const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const db = getDatabase();
  const renewalDay = req.query.renewal_day || null;
  const lineId = req.query.line_id || null;
  const search = req.query.search || null;

  let query = `
    SELECT s.*, l.line_number as line_number, l.type as line_type, p.name as package_name
    FROM subscribers s
    LEFT JOIN lines l ON s.line_id = l.id
    LEFT JOIN packages p ON s.package_id = p.id
    WHERE s.is_active = 1
  `;
  const params = [];

  if (renewalDay) {
    query += ' AND s.renewal_day = ?';
    params.push(parseInt(renewalDay));
  }
  if (lineId) {
    query += ' AND s.line_id = ?';
    params.push(parseInt(lineId));
  }
  if (search) {
    query += ' AND (s.name LIKE ? OR s.phone LIKE ?)';
    params.push(`%${search}%`, `%${search}%`);
  }

  query += ' ORDER BY s.renewal_day, s.name';
  const subscribers = db.prepare(query).all(...params);
  const lines = db.prepare('SELECT id, line_number FROM lines WHERE is_active = 1 ORDER BY line_number').all();

  res.render('subscribers/index', {
    title: 'إدارة المشتركين',
    subscribers,
    lines,
    filters: { renewalDay, lineId, search }
  });
});

router.get('/new', requireAuth, (req, res) => {
  const db = getDatabase();
  const lines = db.prepare('SELECT * FROM lines WHERE is_active = 1 ORDER BY line_number').all();
  const packages = db.prepare('SELECT * FROM packages WHERE is_active = 1').all();
  res.render('subscribers/form', { title: 'إضافة مشترك جديد', subscriber: null, lines, packages, errors: [] });
});

router.post('/new', requireAuth, (req, res) => {
  const { line_id, name, phone, package_id, package_price, package_minutes, package_internet_mb, renewal_day, start_date, notes } = req.body;
  const errors = [];

  if (!name) errors.push('اسم المشترك مطلوب');
  if (!phone) errors.push('رقم الهاتف مطلوب');
  if (!renewal_day) errors.push('موعد التجديد مطلوب');

  if (errors.length > 0) {
    const db = getDatabase();
    const lines = db.prepare('SELECT * FROM lines WHERE is_active = 1 ORDER BY line_number').all();
    const packages = db.prepare('SELECT * FROM packages WHERE is_active = 1').all();
    return res.render('subscribers/form', { title: 'إضافة مشترك جديد', subscriber: req.body, lines, packages, errors });
  }

  const db = getDatabase();

  if (line_id) {
    const line = db.prepare('SELECT * FROM lines WHERE id = ?').get(line_id);
    if (line) {
      const activeSubs = db.prepare('SELECT COUNT(*) as count FROM subscribers WHERE line_id = ? AND is_active = 1').get(line_id);
      if (activeSubs.count >= line.max_subscribers) {
        errors.push('الخط ممتلئ، لا يمكن إضافة المزيد من المشتركين (الحد الأقصى: ' + line.max_subscribers + ')');
        const lines = db.prepare('SELECT * FROM lines WHERE is_active = 1 ORDER BY line_number').all();
        const packages = db.prepare('SELECT * FROM packages WHERE is_active = 1').all();
        return res.render('subscribers/form', { title: 'إضافة مشترك جديد', subscriber: req.body, lines, packages, errors });
      }
    }
  }

  let finalPrice = parseFloat(package_price) || 0;
  let finalMinutes = parseInt(package_minutes) || 0;
  let finalInternet = parseInt(package_internet_mb) || 0;

  if (package_id) {
    const pkg = db.prepare('SELECT * FROM packages WHERE id = ?').get(package_id);
    if (pkg) {
      finalPrice = pkg.price;
      finalMinutes = pkg.minutes;
      finalInternet = pkg.internet_mb;
    }
  }

  db.prepare(`
    INSERT INTO subscribers (line_id, name, phone, package_id, package_price, package_minutes, package_internet_mb, renewal_day, start_date, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(line_id || null, name, phone, package_id || null, finalPrice, finalMinutes, finalInternet, parseInt(renewal_day), start_date || null, notes || null);

  req.flash('success', 'تم إضافة المشترك بنجاح');
  res.redirect('/subscribers');
});

router.get('/:id/edit', requireAuth, (req, res) => {
  const db = getDatabase();
  const subscriber = db.prepare('SELECT * FROM subscribers WHERE id = ?').get(req.params.id);
  if (!subscriber) return res.redirect('/subscribers');
  const lines = db.prepare('SELECT * FROM lines WHERE is_active = 1 ORDER BY line_number').all();
  const packages = db.prepare('SELECT * FROM packages WHERE is_active = 1').all();
  res.render('subscribers/form', { title: 'تعديل المشترك', subscriber, lines, packages, errors: [] });
});

router.post('/:id/edit', requireAuth, (req, res) => {
  const { line_id, name, phone, package_id, package_price, package_minutes, package_internet_mb, renewal_day, start_date, notes, is_active } = req.body;
  const errors = [];

  if (!name) errors.push('اسم المشترك مطلوب');
  if (!phone) errors.push('رقم الهاتف مطلوب');
  if (!renewal_day) errors.push('موعد التجديد مطلوب');

  if (errors.length > 0) {
    const db = getDatabase();
    const lines = db.prepare('SELECT * FROM lines WHERE is_active = 1 ORDER BY line_number').all();
    const packages = db.prepare('SELECT * FROM packages WHERE is_active = 1').all();
    return res.render('subscribers/form', { title: 'تعديل المشترك', subscriber: { ...req.body, id: req.params.id }, lines, packages, errors });
  }

  const db = getDatabase();
  let finalPrice = parseFloat(package_price) || 0;
  let finalMinutes = parseInt(package_minutes) || 0;
  let finalInternet = parseInt(package_internet_mb) || 0;

  if (package_id) {
    const pkg = db.prepare('SELECT * FROM packages WHERE id = ?').get(package_id);
    if (pkg) {
      finalPrice = pkg.price;
      finalMinutes = pkg.minutes;
      finalInternet = pkg.internet_mb;
    }
  }

  db.prepare(`
    UPDATE subscribers SET line_id=?, name=?, phone=?, package_id=?, package_price=?, package_minutes=?, package_internet_mb=?, renewal_day=?, start_date=?, notes=?, is_active=?
    WHERE id=?
  `).run(line_id || null, name, phone, package_id || null, finalPrice, finalMinutes, finalInternet, parseInt(renewal_day), start_date || null, notes || null, is_active !== undefined ? parseInt(is_active) : 1, req.params.id);

  req.flash('success', 'تم تحديث المشترك بنجاح');
  res.redirect('/subscribers');
});

router.post('/:id/delete', requireAuth, (req, res) => {
  const db = getDatabase();
  db.prepare('UPDATE subscribers SET is_active = 0 WHERE id = ?').run(req.params.id);
  req.flash('success', 'تم حذف المشترك بنجاح');
  res.redirect('/subscribers');
});

router.get('/:id/payments', requireAuth, (req, res) => {
  const db = getDatabase();
  const subscriber = db.prepare(`
    SELECT s.*, l.line_number FROM subscribers s 
    LEFT JOIN lines l ON s.line_id = l.id 
    WHERE s.id = ?
  `).get(req.params.id);
  if (!subscriber) return res.redirect('/subscribers');
  const payments = db.prepare('SELECT * FROM payments WHERE subscriber_id = ? ORDER BY payment_date DESC').all(subscriber.id);
  res.render('subscribers/payments', { title: 'مدفوعات - ' + subscriber.name, subscriber, payments });
});

module.exports = router;
