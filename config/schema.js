const { getDatabase } = require('./database');
const bcrypt = require('bcryptjs');

function initializeDatabase() {
  const db = getDatabase();

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'employee',
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      line_number TEXT UNIQUE NOT NULL,
      type TEXT NOT NULL,
      owner_name TEXT NOT NULL,
      national_id TEXT,
      deposit_amount REAL DEFAULT 0,
      deposit_type TEXT,
      discount_expiry_date DATE,
      renewal_day INTEGER NOT NULL,
      max_subscribers INTEGER DEFAULT 7,
      notes TEXT,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS line_addons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      line_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      phone_number TEXT,
      notes TEXT,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (line_id) REFERENCES lines(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS packages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      price REAL NOT NULL,
      minutes INTEGER DEFAULT 0,
      internet_mb INTEGER DEFAULT 0,
      description TEXT,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS subscribers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      line_id INTEGER,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      package_id INTEGER,
      package_price REAL DEFAULT 0,
      package_minutes INTEGER DEFAULT 0,
      package_internet_mb INTEGER DEFAULT 0,
      renewal_day INTEGER NOT NULL,
      start_date DATE,
      is_active INTEGER DEFAULT 1,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (line_id) REFERENCES lines(id) ON DELETE SET NULL,
      FOREIGN KEY (package_id) REFERENCES packages(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subscriber_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      payment_method TEXT NOT NULL,
      payment_date DATE NOT NULL,
      renewal_period TEXT,
      notes TEXT,
      recorded_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (subscriber_id) REFERENCES subscribers(id) ON DELETE CASCADE,
      FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      task_type TEXT,
      related_line_id INTEGER,
      due_date DATE,
      assigned_to INTEGER,
      status TEXT DEFAULT 'pending',
      priority TEXT DEFAULT 'medium',
      notes TEXT,
      created_by INTEGER,
      completed_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (related_line_id) REFERENCES lines(id) ON DELETE SET NULL,
      FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS line_points (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      line_id INTEGER NOT NULL,
      points_amount INTEGER NOT NULL,
      received_date DATE NOT NULL,
      renewal_date DATE NOT NULL,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (line_id) REFERENCES lines(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS purchase_vouchers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      line_id INTEGER NOT NULL,
      voucher_month TEXT NOT NULL,
      amount REAL DEFAULT 400,
      is_used INTEGER DEFAULT 0,
      used_date DATE,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (line_id) REFERENCES lines(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS line_invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      line_id INTEGER NOT NULL,
      invoice_month TEXT NOT NULL,
      amount REAL NOT NULL,
      status TEXT DEFAULT 'pending',
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (line_id) REFERENCES lines(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS communications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subscriber_id INTEGER,
      line_id INTEGER,
      type TEXT NOT NULL,
      direction TEXT DEFAULT 'outgoing',
      message TEXT,
      status TEXT DEFAULT 'pending',
      sent_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (subscriber_id) REFERENCES subscribers(id) ON DELETE SET NULL,
      FOREIGN KEY (line_id) REFERENCES lines(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS message_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      content TEXT NOT NULL,
      category TEXT DEFAULT 'general',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const existingAdmin = db.prepare('SELECT id FROM users WHERE username = ?').get('admin');
  if (!existingAdmin) {
    const hashedPassword = bcrypt.hashSync('admin123', 10);
    db.prepare('INSERT INTO users (username, password, name, role) VALUES (?, ?, ?, ?)').run(
      'admin', hashedPassword, 'المدير', 'admin'
    );
  }

  const existingPackages = db.prepare('SELECT COUNT(*) as count FROM packages').get();
  if (existingPackages.count === 0) {
    const insertPackage = db.prepare('INSERT INTO packages (name, price, minutes, internet_mb, description) VALUES (?, ?, ?, ?, ?)');
    insertPackage.run('باقة Basic', 50, 300, 5000, '300 دقيقة + 5 جيجا');
    insertPackage.run('باقة Standard', 100, 700, 15000, '700 دقيقة + 15 جيجا');
    insertPackage.run('باقة Premium', 150, 1200, 30000, '1200 دقيقة + 30 جيجا');
    insertPackage.run('باقة Unlimited', 250, 2000, 60000, '2000 دقيقة + 60 جيجا');
  }

  const existingTemplates = db.prepare('SELECT COUNT(*) as count FROM message_templates').get();
  if (existingTemplates.count === 0) {
    const insertTemplate = db.prepare('INSERT INTO message_templates (name, content, category) VALUES (?, ?, ?)');
    insertTemplate.run('تذكير بالتجديد - عام', 'السلام عليكم {{name}}، ده تذكير باقتراب موعد تجديد باقة الموبايل الخاصة بكم يوم {{renewal_day}} من الشهر. يرجى تحويل قيمة الباقة {{price}} ج قبل الموعد لتجنب انقطاع الخدمة. شكراً لثقتكم.', 'renewal_reminder');
    insertTemplate.run('تذكير قبل الموعد بأسبوع', 'السلام عليكم {{name}}، متبقي أسبوع على موعد تجديد باقة الموبايل ({{renewal_day}}). قيمة الباقة {{price}} ج. نأمل تحويل المبلغ عن طريق المحفظة أو إنستاباي. جزاكم الله خيراً.', 'renewal_reminder');
    insertTemplate.run('تأكيد استلام الدفعة', 'السلام عليكم {{name}}، تم استلام قيمة باقة شهر {{month}} بنجاح. سيتم تجديد الباقة في موعدها. شكراً لثقتكم.', 'payment_confirmation');
    insertTemplate.run('تذكير بعد الموعد', 'السلام عليكم {{name}}، لم يتم استلام قيمة تجديد الباقة لهذا الشهر. يرجى التواصل معنا لترتيب عملية التجديد.', 'renewal_reminder');
  }

  console.log('Database initialized successfully');
}

module.exports = { initializeDatabase };
