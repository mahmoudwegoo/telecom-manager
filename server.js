const express = require('express');
const session = require('express-session');
const flash = require('connect-flash');
const path = require('path');
const expressLayouts = require('express-ejs-layouts');
const { initializeDatabase } = require('./config/schema');

require('dotenv').config({ path: path.join(__dirname, '.env') });

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
  secret: process.env.SESSION_SECRET || 'telecom-manager-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 24 * 60 * 60 * 1000 }
}));

app.use(flash());

app.use((req, res, next) => {
  res.locals.success = req.flash('success');
  res.locals.error = req.flash('error');
  res.locals.user = req.session.user || null;
  res.locals.currentPath = req.path;
  next();
});

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.set('layout', 'layouts/main');
app.use(expressLayouts);

initializeDatabase();

const authRoutes = require('./routes/auth');
const dashboardRoutes = require('./routes/dashboard');
const linesRoutes = require('./routes/lines');
const subscribersRoutes = require('./routes/subscribers');
const paymentsRoutes = require('./routes/payments');
const tasksRoutes = require('./routes/tasks');
const renewalsRoutes = require('./routes/renewals');
const communicationsRoutes = require('./routes/communications');
const invoicesRoutes = require('./routes/invoices');
const usersRoutes = require('./routes/users');

app.use('/auth', authRoutes);
app.use('/', dashboardRoutes);
app.use('/lines', linesRoutes);
app.use('/subscribers', subscribersRoutes);
app.use('/payments', paymentsRoutes);
app.use('/tasks', tasksRoutes);
app.use('/renewals', renewalsRoutes);
app.use('/communications', communicationsRoutes);
app.use('/invoices', invoicesRoutes);
app.use('/users', usersRoutes);

app.use((req, res) => {
  res.status(404).render('404', { title: 'الصفحة غير موجودة' });
});

app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).send('حدث خطأ في السيرفر: ' + err.message);
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Telecom Manager running on http://0.0.0.0:${PORT}`);
});
