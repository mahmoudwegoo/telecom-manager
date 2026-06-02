function requireAuth(req, res, next) {
  if (!req.session.user) {
    return res.redirect('/auth/login');
  }
  res.locals.user = req.session.user;
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session.user || req.session.user.role !== 'admin') {
    req.flash('error', 'غير مصرح لك بهذه الصفحة');
    return res.redirect('/');
  }
  next();
}

module.exports = { requireAuth, requireAdmin };
