const express = require('express');
const cors = require('cors');
const path = require('path');
const { randomUUID } = require('crypto');
const db = require('./db');
const STRIPE_SECRET = process.env.STRIPE_SECRET || null;
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || null;
let stripe = null;
if (STRIPE_SECRET) {
  try {
    stripe = require('stripe')(STRIPE_SECRET);
    console.log('Stripe enabled');
  } catch (e) {
    console.warn('Stripe SDK not available or failed to load:', e.message);
  }
}
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'change_this_secret';

const app = express();
app.use(cors());
app.use(express.json());

// Serve static frontend
app.use('/', express.static(path.join(__dirname, 'public')));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// ----- Authentication -----
app.post('/api/signup', (req, res) => {
  const { email, password, firstName, lastName, dob, belt, address, city, state, country, school } =
    req.body;
  if (!email || !password) return res.status(400).json({ error: 'email and password required' });
  const userId = randomUUID();
  const athleteId = randomUUID();
  const createdAt = new Date().toISOString();
  const passwordHash = bcrypt.hashSync(password, 10);

  const insertAthlete = db.prepare(
    `INSERT INTO athletes (id, firstName, lastName, dob, belt, address, city, state, country, school)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertAthlete.run(
    athleteId,
    firstName,
    lastName,
    dob,
    belt,
    address,
    city,
    state,
    country,
    school,
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      const insertUser = db.prepare(
        `INSERT INTO users (id, email, passwordHash, athleteId, createdAt) VALUES (?, ?, ?, ?, ?)`
      );
      insertUser.run(userId, email, passwordHash, athleteId, createdAt, function (err2) {
        if (err2) return res.status(500).json({ error: err2.message });
        const role = 'user';
        const token = jwt.sign({ userId, athleteId, email, role }, JWT_SECRET, { expiresIn: '7d' });
        res.json({ userId, athleteId, token });
      });
    }
  );
});

app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'email and password required' });
  db.get('SELECT * FROM users WHERE email = ?', [email], (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!user) return res.status(401).json({ error: 'invalid credentials' });
    const match = bcrypt.compareSync(password, user.passwordHash);
    if (!match) return res.status(401).json({ error: 'invalid credentials' });
    const token = jwt.sign(
      { userId: user.id, athleteId: user.athleteId, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );
    res.json({ token, userId: user.id, athleteId: user.athleteId, role: user.role });
  });
});

app.get('/api/me', authenticate, (req, res) => {
  const userId = req.user && req.user.userId;
  if (!userId) return res.status(401).json({ error: 'unauthorized' });
  db.get(
    'SELECT id, email, athleteId, role, createdAt FROM users WHERE id = ?',
    [userId],
    (err, user) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!user) return res.status(404).json({ error: 'user not found' });
      if (user.athleteId) {
        db.get('SELECT * FROM athletes WHERE id = ?', [user.athleteId], (err2, athlete) => {
          if (err2) return res.status(500).json({ error: err2.message });
          res.json({ user, athlete });
        });
      } else {
        res.json({ user, athlete: null });
      }
    }
  );
});

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: 'missing authorization header' });
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer')
    return res.status(401).json({ error: 'invalid authorization format' });
  const token = parts[1];
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'invalid token' });
  }
}

function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'unauthorized' });
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'forbidden' });
  next();
}

// Admin-only: list registrations with optional filters
app.get('/api/admin/registrations', authenticate, requireAdmin, (req, res) => {
  const { competitionId, category, school, page = '1', limit = '20' } = req.query;
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 20));

  const baseFrom = `FROM registrations r
    JOIN athletes a ON a.id = r.athleteId
    JOIN competitions c ON c.id = r.competitionId`;

  const conditions = [];
  const params = [];
  if (competitionId) {
    conditions.push('c.id = ?');
    params.push(competitionId);
  }
  if (category) {
    conditions.push('r.category = ?');
    params.push(category);
  }
  if (school) {
    conditions.push('a.school = ?');
    params.push(school);
  }

  const where = conditions.length ? ' WHERE ' + conditions.join(' AND ') : '';

  // total count
  const countSql = `SELECT COUNT(*) as total ${baseFrom} ${where}`;
  db.get(countSql, params, (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    const total = row ? row.total : 0;

    const offset = (pageNum - 1) * limitNum;
    const sql = `SELECT r.id as regId, r.category, r.weight, r.division, r.createdAt,
      a.id as athleteId, a.firstName, a.lastName, a.belt, a.school, a.address, a.city, a.state, a.country,
      c.id as competitionId, c.name as competitionName
      ${baseFrom} ${where} ORDER BY r.createdAt DESC LIMIT ? OFFSET ?`;
    const dataParams = params.slice();
    dataParams.push(limitNum, offset);
    db.all(sql, dataParams, (err2, rows) => {
      if (err2) return res.status(500).json({ error: err2.message });
      res.json({ total, rows, page: pageNum, limit: limitNum });
    });
  });
});

// Payments: create a payment record for a registration (simulated/offline)
app.post('/api/payments/create', authenticate, (req, res) => {
  const { registrationId, amount, currency = 'BRL', method = 'offline' } = req.body;
  if (!registrationId || !amount)
    return res.status(400).json({ error: 'registrationId and amount required' });
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  const insertStmt = db.prepare(
    `INSERT INTO payments (id, registrationId, athleteId, method, status, amount, currency, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  // get athleteId from registration
  db.get('SELECT athleteId FROM registrations WHERE id = ?', [registrationId], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    const athleteId = row ? row.athleteId : null;
    insertStmt.run(
      id,
      registrationId,
      athleteId,
      method,
      'pending',
      amount,
      currency,
      createdAt,
      function (err2) {
        if (err2) return res.status(500).json({ error: err2.message });
        res.json({ paymentId: id, status: 'pending' });
      }
    );
  });
});

// Create a Stripe PaymentIntent and local payment record (if STRIPE_SECRET configured)
app.post('/api/payments/stripe-create', authenticate, async (req, res) => {
  const { registrationId, amount, currency = 'BRL' } = req.body;
  if (!registrationId || !amount)
    return res.status(400).json({ error: 'registrationId and amount required' });
  if (!stripe) {
    // fallback to local pending payment
    return app._router.handle(req, res, () => {});
  }
  const paymentId = randomUUID();
  const createdAt = new Date().toISOString();
  // create local record first
  const insertStmt = db.prepare(
    `INSERT INTO payments (id, registrationId, athleteId, method, status, amount, currency, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  db.get('SELECT athleteId FROM registrations WHERE id = ?', [registrationId], async (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    const athleteId = row ? row.athleteId : null;
    insertStmt.run(
      paymentId,
      registrationId,
      athleteId,
      'stripe',
      'pending',
      amount,
      currency,
      createdAt,
      async function (err2) {
        if (err2) return res.status(500).json({ error: err2.message });
        try {
          const intent = await stripe.paymentIntents.create({
            amount: Math.round(Number(amount) * 100),
            currency: (currency || 'BRL').toLowerCase(),
            metadata: { paymentId },
          });
          // store transactionRef
          db.run(
            'UPDATE payments SET transactionRef = ? WHERE id = ?',
            [intent.id, paymentId],
            (uerr) => {
              if (uerr) console.warn('Failed to update transactionRef', uerr.message);
            }
          );
          res.json({ paymentId, clientSecret: intent.client_secret });
        } catch (e) {
          res.status(500).json({ error: e.message });
        }
      }
    );
  });
});

// Payments: confirm (mark as paid) - usually called by webhook/payment provider
app.post('/api/payments/confirm', authenticate, (req, res) => {
  const { paymentId, transactionRef } = req.body;
  if (!paymentId) return res.status(400).json({ error: 'paymentId required' });
  const paidAt = new Date().toISOString();
  db.run(
    'UPDATE payments SET status = ?, transactionRef = ?, paidAt = ? WHERE id = ?',
    ['paid', transactionRef || null, paidAt, paymentId],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ paymentId, status: 'paid' });
    }
  );
});

// Stripe webhook endpoint (verify signature if configured)
app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  if (!stripe || !STRIPE_WEBHOOK_SECRET) return res.status(501).send('webhook not configured');
  const sig = req.headers['stripe-signature'];
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.warn('Webhook signature verification failed.', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }
  // Handle the event
  if (event.type === 'payment_intent.succeeded') {
    const paymentIntent = event.data.object;
    const paymentId = paymentIntent.metadata && paymentIntent.metadata.paymentId;
    if (paymentId) {
      const paidAt = new Date().toISOString();
      db.run(
        'UPDATE payments SET status = ?, transactionRef = ?, paidAt = ? WHERE id = ?',
        ['paid', paymentIntent.id, paidAt, paymentId],
        (err) => {
          if (err) console.error('Failed to mark payment paid:', err.message);
        }
      );
    }
  }
  res.json({ received: true });
});

// Admin: list payments with filters
app.get('/api/admin/payments', authenticate, requireAdmin, (req, res) => {
  const { status, athleteId, page = '1', limit = '20' } = req.query;
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 20));
  const conditions = [];
  const params = [];
  if (status) {
    conditions.push('p.status = ?');
    params.push(status);
  }
  if (athleteId) {
    conditions.push('p.athleteId = ?');
    params.push(athleteId);
  }
  const where = conditions.length ? ' WHERE ' + conditions.join(' AND ') : '';
  const baseFrom = `FROM payments p JOIN athletes a ON a.id = p.athleteId LEFT JOIN registrations r ON r.id = p.registrationId`;
  const countSql = `SELECT COUNT(*) as total ${baseFrom} ${where}`;
  db.get(countSql, params, (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    const total = row ? row.total : 0;
    const offset = (pageNum - 1) * limitNum;
    const sql = `SELECT p.*, a.firstName, a.lastName, r.competitionId ${baseFrom} ${where} ORDER BY p.createdAt DESC LIMIT ? OFFSET ?`;
    const dataParams = params.slice();
    dataParams.push(limitNum, offset);
    db.all(sql, dataParams, (err2, rows) => {
      if (err2) return res.status(500).json({ error: err2.message });
      res.json({ total, rows, page: pageNum, limit: limitNum });
    });
  });
});

// Admin-only: CSV export of registrations
app.get('/api/admin/registrations.csv', authenticate, requireAdmin, (req, res) => {
  const { competitionId, category, school, page, limit } = req.query;
  const conditions = [];
  const params = [];
  if (competitionId) {
    conditions.push('c.id = ?');
    params.push(competitionId);
  }
  if (category) {
    conditions.push('r.category = ?');
    params.push(category);
  }
  if (school) {
    conditions.push('a.school = ?');
    params.push(school);
  }
  const where = conditions.length ? ' WHERE ' + conditions.join(' AND ') : '';

  const baseFrom = `FROM registrations r
    JOIN athletes a ON a.id = r.athleteId
    JOIN competitions c ON c.id = r.competitionId`;

  let paging = '';
  const pageNum = page ? Math.max(1, parseInt(page, 10) || 1) : null;
  const limitNum = limit ? Math.max(1, Math.min(100, parseInt(limit, 10) || 100)) : null;
  if (limitNum !== null) {
    const offset = ((pageNum || 1) - 1) * limitNum;
    paging = ` LIMIT ${limitNum} OFFSET ${offset}`;
  }

  const sql = `SELECT r.id as regId, r.createdAt, a.firstName, a.lastName, a.belt, a.school, a.address, a.city, a.state, a.country,
    c.name as competitionName, r.category, r.weight, r.division
    ${baseFrom} ${where} ORDER BY r.createdAt DESC ${paging}`;
  db.all(sql, params, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="registrations.csv"');
    const header = [
      'regId',
      'createdAt',
      'firstName',
      'lastName',
      'belt',
      'school',
      'address',
      'city',
      'state',
      'country',
      'competitionName',
      'category',
      'weight',
      'division',
    ];
    const lines = [header.join(',')];
    for (const r of rows) {
      const row = header.map((h) => {
        const v = r[h] !== undefined ? r[h] : '';
        return '"' + String(v).replace(/"/g, '""') + '"';
      });
      lines.push(row.join(','));
    }
    res.send(lines.join('\n'));
  });
});

app.get('/api/competitions', (req, res) => {
  db.all('SELECT * FROM competitions ORDER BY date', (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post('/api/athletes', (req, res) => {
  const id = randomUUID();
  const { firstName, lastName, dob, belt, address, city, state, country, school } = req.body;
  const stmt = db.prepare(
    `INSERT INTO athletes (id, firstName, lastName, dob, belt, address, city, state, country, school)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  stmt.run(
    id,
    firstName,
    lastName,
    dob,
    belt,
    address,
    city,
    state,
    country,
    school,
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id });
    }
  );
});

app.get('/api/athletes', (req, res) => {
  const { school } = req.query;
  let sql = 'SELECT * FROM athletes';
  const params = [];
  if (school) {
    sql += ' WHERE school = ?';
    params.push(school);
  }
  db.all(sql, params, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post('/api/registrations', authenticate, (req, res) => {
  const id = randomUUID();
  // prefer authenticated athleteId
  const authAthleteId = req.user && req.user.athleteId;
  const { athleteId: bodyAthleteId, competitionId, category, weight, division } = req.body;
  const athleteId = authAthleteId || bodyAthleteId;
  if (!athleteId) return res.status(400).json({ error: 'athleteId required' });
  const createdAt = new Date().toISOString();
  const stmt = db.prepare(
    `INSERT INTO registrations (id, athleteId, competitionId, category, weight, division, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  stmt.run(id, athleteId, competitionId, category, weight, division, createdAt, function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ id });
  });
});

app.get('/api/registrations', (req, res) => {
  const { competitionId, category, school } = req.query;
  let sql = `SELECT r.id as regId, r.category, r.weight, r.division, r.createdAt,
    a.id as athleteId, a.firstName, a.lastName, a.belt, a.school,
    c.id as competitionId, c.name as competitionName
    FROM registrations r
    JOIN athletes a ON a.id = r.athleteId
    JOIN competitions c ON c.id = r.competitionId`;
  const conditions = [];
  const params = [];
  if (competitionId) {
    conditions.push('c.id = ?');
    params.push(competitionId);
  }
  if (category) {
    conditions.push('r.category = ?');
    params.push(category);
  }
  if (school) {
    conditions.push('a.school = ?');
    params.push(school);
  }
  if (conditions.length) sql += ' WHERE ' + conditions.join(' AND ');
  sql += ' ORDER BY r.createdAt DESC';
  db.all(sql, params, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

const PORT = process.env.PORT || 3000;
const DB_MODE =
  process.env.PGHOST || process.env.PGDATABASE || process.env.PGUSER ? 'postgres' : 'sqlite';
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT} (db: ${DB_MODE})`));

// Admin: DB info
app.get('/api/admin/dbinfo', authenticate, requireAdmin, (req, res) => {
  res.json({ mode: DB_MODE });
});

// Admin: download SQLite backup
app.get('/api/admin/backup', authenticate, requireAdmin, (req, res) => {
  if (DB_MODE !== 'sqlite')
    return res.status(501).json({ error: 'backup only available for sqlite mode' });
  const filePath = path.join(__dirname, 'data.sqlite');
  res.download(filePath, 'data.sqlite', (err) => {
    if (err) res.status(500).json({ error: 'failed to download backup' });
  });
});
