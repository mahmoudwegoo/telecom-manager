const express = require('express');
const bcrypt = require('bcryptjs');
const { getDatabase } = require('../config/database');
const router = express.Router();

router.get('/login', (req, res) => {
  if (req.session.user) return res.redirect('/');
  res.render('auth/login', { title: 'تسجيل الدخول', error: req.flash('error'), layout: false });
});

router.post('/login', (req, res) => {
  const { username, password } = req.body;
  const db = getDatabase();
  const user = db.prepare('SELECT * FROM users WHERE username = ? AND is_active = 1').get(username);
  if (!user || !bcrypt.compareSync(password, user.password)) {
    req.flash('error', 'اسم المستخدم أو كلمة المرور غير صحيحة');
    return res.redirect('/auth/login');
  }
  req.session.user = { id: user.id, username: user.username, name: user.name, role: user.role };
  res.redirect('/');
});

router.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/auth/login');
});

module.exports = router;
