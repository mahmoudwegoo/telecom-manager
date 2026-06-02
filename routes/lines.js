const express = require('express');
const { getDatabase } = require('../config/database');
const { requireAuth } = require('../middleware/auth');
const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const db = getDatabase();
  const lines = db.prepare(`
    SELECT l.*, 
      (SELECT COUNT(*) FROM subscribers WHERE line_id = l.id AND is_active = 1) as subscriber_count
    FROM lines l WHERE l.is_active = 1 ORDER BY l.renewal_day, l.line_number
  `).all();
  res.render('lines/index', { title: 'إدارة الخطوط', lines });
});

router.get('/new', requireAuth, (req, res) => {
  res.render('lines/form', { title: 'إضافة خط جديد', line: null, errors: [] });
});

router.post('/new', requireAuth, (req, res) => {
  const { line_number, type, owner_name, national_id, deposit_amount, deposit_type, discount_expiry_date, renewal_day, notes } = req.body;
  const errors = [];
  if (!line_number) errors.push('رقم الخط مطلوب');
  if (!type) errors.push('نوع الخط مطلوب');
  if (!owner_name) errors.push('اسم صاحب الخط مطلوب');
  if (!renewal_day || ![1, 15].includes(parseInt(renewal_day))) errors.push('موعد التجديد يجب أن يكون 1 أو 15');

  if (errors.length > 0) {
    return res.render('lines/form', { title: 'إضافة خط جديد', line: req.body, errors });
  }

  const maxSubscribers = type === 'emerald_3000' ? 7 : 5;
  const db = getDatabase();
  try {
    db.prepare(`
      INSERT INTO lines (line_number, type, owner_name, national_id, deposit_amount, deposit_type, discount_expiry_date, renewal_day, max_subscribers, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(line_number, type, owner_name, national_id, deposit_amount || 0, deposit_type || null, discount_expiry_date || null, parseInt(renewal_day), maxSubscribers, notes || null);
    req.flash('success', 'تم إضافة الخط بنجاح');
    res.redirect('/lines');
  } catch (err) {
    if (err.message.includes('UNIQUE constraint')) {
      errors.push('رقم الخط موجود بالفعل');
    } else {
      errors.push(err.message);
    }
    res.render('lines/form', { title: 'إضافة خط جديد', line: req.body, errors });
  }
});

router.get('/:id', requireAuth, (req, res) => {
  const db = getDatabase();
  const line = db.prepare('SELECT * FROM lines WHERE id = ?').get(req.params.id);
  if (!line) return res.redirect('/lines');
  
  const subscribers = db.prepare('SELECT * FROM subscribers WHERE line_id = ? AND is_active = 1').all(line.id);
  const addons = db.prepare('SELECT * FROM line_addons WHERE line_id = ? AND is_active = 1').all(line.id);
  const points = db.prepare('SELECT * FROM line_points WHERE line_id = ? ORDER BY received_date DESC LIMIT 5').all(line.id);
  const vouchers = db.prepare('SELECT * FROM purchase_vouchers WHERE line_id = ? ORDER BY voucher_month DESC LIMIT 12').all(line.id);
  const invoices = db.prepare('SELECT * FROM line_invoices WHERE line_id = ? ORDER BY invoice_month DESC LIMIT 12').all(line.id);
  
  res.render('lines/show', { title: 'تفاصيل الخط - ' + line.line_number, line, subscribers, addons, points, vouchers, invoices });
});

router.get('/:id/edit', requireAuth, (req, res) => {
  const db = getDatabase();
  const line = db.prepare('SELECT * FROM lines WHERE id = ?').get(req.params.id);
  if (!line) return res.redirect('/lines');
  res.render('lines/form', { title: 'تعديل الخط', line, errors: [] });
});

router.post('/:id/edit', requireAuth, (req, res) => {
  const { line_number, type, owner_name, national_id, deposit_amount, deposit_type, discount_expiry_date, renewal_day, notes } = req.body;
  const errors = [];
  if (!line_number) errors.push('رقم الخط مطلوب');
  if (!type) errors.push('نوع الخط مطلوب');
  if (!owner_name) errors.push('اسم صاحب الخط مطلوب');

  if (errors.length > 0) {
    return res.render('lines/form', { title: 'تعديل الخط', line: { ...req.body, id: req.params.id }, errors });
  }

  const maxSubscribers = type === 'emerald_3000' ? 7 : 5;
  const db = getDatabase();
  try {
    db.prepare(`
      UPDATE lines SET line_number=?, type=?, owner_name=?, national_id=?, deposit_amount=?, deposit_type=?, discount_expiry_date=?, renewal_day=?, max_subscribers=?, notes=?
      WHERE id=?
    `).run(line_number, type, owner_name, national_id, deposit_amount || 0, deposit_type || null, discount_expiry_date || null, parseInt(renewal_day), maxSubscribers, notes || null, req.params.id);
    req.flash('success', 'تم تحديث الخط بنجاح');
    res.redirect('/lines/' + req.params.id);
  } catch (err) {
    errors.push(err.message);
    res.render('lines/form', { title: 'تعديل الخط', line: req.body, errors });
  }
});

router.post('/:id/delete', requireAuth, (req, res) => {
  const db = getDatabase();
  db.prepare('UPDATE lines SET is_active = 0 WHERE id = ?').run(req.params.id);
  req.flash('success', 'تم حذف الخط بنجاح');
  res.redirect('/lines');
});

router.get('/:id/addons/new', requireAuth, (req, res) => {
  const db = getDatabase();
  const line = db.prepare('SELECT * FROM lines WHERE id = ?').get(req.params.id);
  if (!line) return res.redirect('/lines');
  res.render('addons/form', { title: 'إضافة ملحق للخط', line, addon: null });
});

router.post('/:id/addons/new', requireAuth, (req, res) => {
  const { type, phone_number, notes } = req.body;
  const db = getDatabase();
  db.prepare('INSERT INTO line_addons (line_id, type, phone_number, notes) VALUES (?, ?, ?, ?)').run(req.params.id, type, phone_number || null, notes || null);
  req.flash('success', 'تم إضافة الملحق بنجاح');
  res.redirect('/lines/' + req.params.id);
});

router.post('/addons/:id/delete', requireAuth, (req, res) => {
  const db = getDatabase();
  const addon = db.prepare('SELECT * FROM line_addons WHERE id = ?').get(req.params.id);
  db.prepare('UPDATE line_addons SET is_active = 0 WHERE id = ?').run(req.params.id);
  if (addon) req.flash('success', 'تم حذف الملحق');
  res.redirect('/lines/' + addon.line_id);
});

router.post('/:id/points/new', requireAuth, (req, res) => {
  const { points_amount, received_date, renewal_date, notes } = req.body;
  const db = getDatabase();
  db.prepare('INSERT INTO line_points (line_id, points_amount, received_date, renewal_date, notes) VALUES (?, ?, ?, ?, ?)').run(req.params.id, parseInt(points_amount) || 0, received_date, renewal_date, notes || null);
  req.flash('success', 'تم إضافة النقاط');
  res.redirect('/lines/' + req.params.id);
});

router.post('/:id/points/delete/:pointId', requireAuth, (req, res) => {
  const db = getDatabase();
  db.prepare('DELETE FROM line_points WHERE id = ? AND line_id = ?').run(req.params.pointId, req.params.id);
  req.flash('success', 'تم حذف النقاط');
  res.redirect('/lines/' + req.params.id);
});

router.post('/:id/vouchers/new', requireAuth, (req, res) => {
  const { voucher_month, amount, notes } = req.body;
  const db = getDatabase();
  db.prepare('INSERT INTO purchase_vouchers (line_id, voucher_month, amount, notes) VALUES (?, ?, ?, ?)').run(req.params.id, voucher_month, parseFloat(amount) || 400, notes || null);
  req.flash('success', 'تم إضافة قسيمة المشتريات');
  res.redirect('/lines/' + req.params.id);
});

router.post('/:id/vouchers/toggle/:voucherId', requireAuth, (req, res) => {
  const db = getDatabase();
  const voucher = db.prepare('SELECT * FROM purchase_vouchers WHERE id = ? AND line_id = ?').get(req.params.voucherId, req.params.id);
  if (voucher) {
    const newStatus = voucher.is_used ? 0 : 1;
    const usedDate = newStatus ? new Date().toISOString().slice(0, 10) : null;
    db.prepare('UPDATE purchase_vouchers SET is_used = ?, used_date = ? WHERE id = ?').run(newStatus, usedDate, req.params.voucherId);
  }
  req.flash('success', 'تم تحديث حالة القسيمة');
  res.redirect('/lines/' + req.params.id);
});

router.post('/:id/vouchers/delete/:voucherId', requireAuth, (req, res) => {
  const db = getDatabase();
  db.prepare('DELETE FROM purchase_vouchers WHERE id = ? AND line_id = ?').run(req.params.voucherId, req.params.id);
  req.flash('success', 'تم حذف القسيمة');
  res.redirect('/lines/' + req.params.id);
});

router.post('/:id/invoices/new', requireAuth, (req, res) => {
  const { invoice_month, amount, notes } = req.body;
  const db = getDatabase();
  db.prepare('INSERT INTO line_invoices (line_id, invoice_month, amount, notes) VALUES (?, ?, ?, ?)').run(req.params.id, invoice_month, parseFloat(amount) || 0, notes || null);
  req.flash('success', 'تم إضافة الفاتورة');
  res.redirect('/lines/' + req.params.id);
});

router.post('/:id/invoices/status/:invoiceId', requireAuth, (req, res) => {
  const { status } = req.body;
  const db = getDatabase();
  db.prepare('UPDATE line_invoices SET status = ? WHERE id = ? AND line_id = ?').run(status, req.params.invoiceId, req.params.id);
  req.flash('success', 'تم تحديث حالة الفاتورة');
  res.redirect('/lines/' + req.params.id);
});

router.post('/:id/invoices/delete/:invoiceId', requireAuth, (req, res) => {
  const db = getDatabase();
  db.prepare('DELETE FROM line_invoices WHERE id = ? AND line_id = ?').run(req.params.invoiceId, req.params.id);
  req.flash('success', 'تم حذف الفاتورة');
  res.redirect('/lines/' + req.params.id);
});

router.get('/:id/invoices', requireAuth, (req, res) => {
  const db = getDatabase();
  const line = db.prepare('SELECT * FROM lines WHERE id = ?').get(req.params.id);
  if (!line) return res.redirect('/lines');
  const invoices = db.prepare('SELECT * FROM line_invoices WHERE line_id = ? ORDER BY invoice_month DESC').all(line.id);
  const totalPending = db.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM line_invoices WHERE line_id = ? AND status = 'pending'").get(line.id);
  res.render('lines/invoices', { title: 'فواتير - ' + line.line_number, line, invoices, totalPending: totalPending.total });
});

module.exports = router;
