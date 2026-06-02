const express = require('express');
const { getDatabase } = require('../config/database');
const { requireAuth } = require('../middleware/auth');
const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const db = getDatabase();
  const status = req.query.status || null;
  const taskType = req.query.task_type || null;

  let query = `
    SELECT t.*, u.name as assigned_to_name, u2.name as created_by_name, l.line_number
    FROM tasks t
    LEFT JOIN users u ON t.assigned_to = u.id
    LEFT JOIN users u2 ON t.created_by = u2.id
    LEFT JOIN lines l ON t.related_line_id = l.id
    WHERE 1=1
  `;
  const params = [];

  if (status) {
    query += ' AND t.status = ?';
    params.push(status);
  }
  if (taskType) {
    query += ' AND t.task_type = ?';
    params.push(taskType);
  }

  query += ' ORDER BY t.due_date ASC, t.created_at DESC';
  const tasks = db.prepare(query).all(...params);
  const users = db.prepare('SELECT id, name FROM users WHERE is_active = 1').all();

  res.render('tasks/index', { title: 'المهام', tasks, users, filters: { status, taskType } });
});

router.get('/new', requireAuth, (req, res) => {
  const db = getDatabase();
  const lines = db.prepare('SELECT id, line_number FROM lines WHERE is_active = 1').all();
  const users = db.prepare('SELECT id, name FROM users WHERE is_active = 1').all();
  const lineId = req.query.line_id || null;
  res.render('tasks/form', { title: 'إضافة مهمة جديدة', task: null, lines, users, lineId, errors: [] });
});

router.post('/new', requireAuth, (req, res) => {
  const { title, description, task_type, related_line_id, due_date, assigned_to, priority, notes } = req.body;
  const errors = [];
  if (!title) errors.push('عنوان المهمة مطلوب');

  if (errors.length > 0) {
    const db = getDatabase();
    const lines = db.prepare('SELECT id, line_number FROM lines WHERE is_active = 1').all();
    const users = db.prepare('SELECT id, name FROM users WHERE is_active = 1').all();
    return res.render('tasks/form', { title: 'إضافة مهمة جديدة', task: req.body, lines, users, errors });
  }

  const db = getDatabase();
  db.prepare(`
    INSERT INTO tasks (title, description, task_type, related_line_id, due_date, assigned_to, priority, notes, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(title, description || null, task_type || null, related_line_id || null, due_date || null, assigned_to || null, priority || 'medium', notes || null, req.session.user.id);

  req.flash('success', 'تم إضافة المهمة بنجاح');
  res.redirect('/tasks');
});

router.get('/:id/edit', requireAuth, (req, res) => {
  const db = getDatabase();
  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(req.params.id);
  if (!task) return res.redirect('/tasks');
  const lines = db.prepare('SELECT id, line_number FROM lines WHERE is_active = 1').all();
  const users = db.prepare('SELECT id, name FROM users WHERE is_active = 1').all();
  res.render('tasks/form', { title: 'تعديل المهمة', task, lines, users, lineId: task.related_line_id, errors: [] });
});

router.post('/:id/edit', requireAuth, (req, res) => {
  const { title, description, task_type, related_line_id, due_date, assigned_to, status, priority, notes } = req.body;
  const errors = [];
  if (!title) errors.push('عنوان المهمة مطلوب');

  if (errors.length > 0) {
    const db = getDatabase();
    const lines = db.prepare('SELECT id, line_number FROM lines WHERE is_active = 1').all();
    const users = db.prepare('SELECT id, name FROM users WHERE is_active = 1').all();
    return res.render('tasks/form', { title: 'تعديل المهمة', task: { ...req.body, id: req.params.id }, lines, users, errors });
  }

  const db = getDatabase();
  const completedAt = status === 'completed' ? new Date().toISOString() : null;
  db.prepare(`
    UPDATE tasks SET title=?, description=?, task_type=?, related_line_id=?, due_date=?, assigned_to=?, status=?, priority=?, notes=?, completed_at=COALESCE(?, completed_at)
    WHERE id=?
  `).run(title, description || null, task_type || null, related_line_id || null, due_date || null, assigned_to || null, status || 'pending', priority || 'medium', notes || null, completedAt, req.params.id);

  req.flash('success', 'تم تحديث المهمة بنجاح');
  res.redirect('/tasks');
});

router.post('/:id/status', requireAuth, (req, res) => {
  const { status } = req.body;
  const db = getDatabase();
  const completedAt = status === 'completed' ? new Date().toISOString() : null;
  db.prepare('UPDATE tasks SET status=?, completed_at=COALESCE(?, completed_at) WHERE id=?').run(status, completedAt, req.params.id);
  req.flash('success', 'تم تحديث حالة المهمة');
  res.redirect('/tasks');
});

router.post('/:id/delete', requireAuth, (req, res) => {
  const db = getDatabase();
  db.prepare('DELETE FROM tasks WHERE id = ?').run(req.params.id);
  req.flash('success', 'تم حذف المهمة');
  res.redirect('/tasks');
});

module.exports = router;
