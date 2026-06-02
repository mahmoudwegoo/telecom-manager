const express = require('express');
const bcrypt = require('bcryptjs');
const { getDatabase } = require('../config/database');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const router = express.Router();

router.get('/', requireAuth, requireAdmin, (req, res) => {
  const db = getDatabase();
  const users = db.prepare('SELECT id, username, name, role, is_active, created_at FROM users ORDER BY name').all();
  res.render('users/index', { title: 'إدارة المستخدمين', users });
});

router.get('/new', requireAuth, requireAdmin, (req, res) => {
  res.render('users/form', { title: 'إضافة مستخدم جديد', user: null, errors: [] });
});

router.post('/new', requireAuth, requireAdmin, (req, res) => {
  const { username, password, name, role } = req.body;
  const errors = [];
  if (!username) errors.push('اسم المستخدم مطلوب');
  if (!password || password.length < 4) errors.push('كلمة المرور مطلوبة (4 أحرف على الأقل)');
  if (!name) errors.push('الاسم مطلوب');

  if (errors.length > 0) return res.render('users/form', { title: 'إضافة مستخدم جديد', user: req.body, errors });

  const db = getDatabase();
  try {
    const hashed = bcrypt.hashSync(password, 10);
    db.prepare('INSERT INTO users (username, password, name, role) VALUES (?, ?, ?, ?)').run(username, hashed, name, role || 'employee');
    req.flash('success', 'تم إضافة المستخدم');
    res.redirect('/users');
  } catch (err) {
    errors.push(err.message.includes('UNIQUE') ? 'اسم المستخدم موجود بالفعل' : err.message);
    res.render('users/form', { title: 'إضافة مستخدم جديد', user: req.body, errors });
  }
});

router.get('/:id/edit', requireAuth, requireAdmin, (req, res) => {
  const db = getDatabase();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.redirect('/users');
  res.render('users/form', { title: 'تعديل المستخدم', user, errors: [] });
});

router.post('/:id/edit', requireAuth, requireAdmin, (req, res) => {
  const { username, password, name, role, is_active } = req.body;
  const errors = [];
  if (!username) errors.push('اسم المستخدم مطلوب');
  if (!name) errors.push('الاسم مطلوب');

  if (errors.length > 0) return res.render('users/form', { title: 'تعديل المستخدم', user: { ...req.body, id: req.params.id }, errors });

  const db = getDatabase();
  try {
    if (password && password.length >= 4) {
      const hashed = bcrypt.hashSync(password, 10);
      db.prepare('UPDATE users SET username=?, password=?, name=?, role=?, is_active=? WHERE id=?').run(username, hashed, name, role || 'employee', is_active !== undefined ? parseInt(is_active) : 1, req.params.id);
    } else {
      db.prepare('UPDATE users SET username=?, name=?, role=?, is_active=? WHERE id=?').run(username, name, role || 'employee', is_active !== undefined ? parseInt(is_active) : 1, req.params.id);
    }
    req.flash('success', 'تم تحديث المستخدم');
    res.redirect('/users');
  } catch (err) {
    errors.push(err.message.includes('UNIQUE') ? 'اسم المستخدم موجود بالفعل' : err.message);
    res.render('users/form', { title: 'تعديل المستخدم', user: { ...req.body, id: req.params.id }, errors });
  }
});

router.post('/:id/toggle', requireAuth, requireAdmin, (req, res) => {
  const db = getDatabase();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (user) {
    db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(user.is_active ? 0 : 1, req.params.id);
    req.flash('success', user.is_active ? 'تم تعطيل المستخدم' : 'تم تفعيل المستخدم');
  }
  res.redirect('/users');
});

module.exports = router;
