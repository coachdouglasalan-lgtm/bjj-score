const path = require('path');
const bcrypt = require('bcryptjs');

// Decide between Postgres (production/migration) and SQLite (default)
const USE_PG = !!(process.env.PGHOST || process.env.PGDATABASE || process.env.PGUSER);

if (USE_PG) {
  const { Pool } = require('pg');
  const pool = new Pool({
    host: process.env.PGHOST || 'localhost',
    user: process.env.PGUSER || 'bjj',
    password: process.env.PGPASSWORD || 'bjjpass',
    database: process.env.PGDATABASE || 'bjjdb',
    port: process.env.PGPORT ? parseInt(process.env.PGPORT, 10) : 5432,
  });

  async function init() {
    // create tables if not exist (simple schema)
    const createStatements = [
      `CREATE TABLE IF NOT EXISTS competitions (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        date TEXT,
        location TEXT,
        description TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS athletes (
        id TEXT PRIMARY KEY,
        firstName TEXT,
        lastName TEXT,
        dob TEXT,
        belt TEXT,
        address TEXT,
        city TEXT,
        state TEXT,
        country TEXT,
        school TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE,
        passwordHash TEXT,
        athleteId TEXT,
        role TEXT DEFAULT 'user',
        createdAt TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS registrations (
        id TEXT PRIMARY KEY,
        athleteId TEXT,
        competitionId TEXT,
        category TEXT,
        weight TEXT,
        division TEXT,
        createdAt TEXT
      )`,
    ];
    for (const s of createStatements) {
      await pool.query(s);
    }

    // seed competitions if empty
    const { rows } = await pool.query('SELECT COUNT(*)::int as cnt FROM competitions');
    if (rows && rows[0] && rows[0].cnt === 0) {
      await pool.query(
        'INSERT INTO competitions (id, name, date, location, description) VALUES ($1,$2,$3,$4,$5)',
        [
          'comp-1',
          'Campeonato Estadual',
          '2026-06-12',
          'Ginásio Central',
          'Campeonato aberto por categorias',
        ]
      );
      await pool.query(
        'INSERT INTO competitions (id, name, date, location, description) VALUES ($1,$2,$3,$4,$5)',
        [
          'comp-2',
          'Copa Metropolitana',
          '2026-08-05',
          'Centro Esportivo',
          'Categorias por faixa e peso',
        ]
      );
    }

    // seed admin user if none
    const u = await pool.query('SELECT COUNT(*)::int as cnt FROM users');
    if (u && u.rows && u.rows[0] && u.rows[0].cnt === 0) {
      const adminId = 'user-admin-1';
      const adminEmail = 'admin@bjj.local';
      const adminPassword = 'adminpass';
      const passwordHash = bcrypt.hashSync(adminPassword, 10);
      const createdAt = new Date().toISOString();
      await pool.query(
        'INSERT INTO users (id, email, passwordHash, athleteId, role, createdAt) VALUES ($1,$2,$3,$4,$5,$6)',
        [adminId, adminEmail, passwordHash, null, 'admin', createdAt]
      );
      console.log('Seeded admin user:', adminEmail);
    }
  }

  // initialize but don't block export
  init().catch((err) => console.error('DB init error (pg):', err));

  // wrapper with callback-style methods similar to sqlite3 API used in server.js
  const db = {
    run(sql, params, cb) {
      if (typeof params === 'function') {
        cb = params;
        params = [];
      }
      pool
        .query(sql, params || [])
        .then((res) => cb && cb(null, res))
        .catch((err) => cb && cb(err));
    },
    get(sql, params, cb) {
      if (typeof params === 'function') {
        cb = params;
        params = [];
      }
      pool
        .query(sql, params || [])
        .then((res) => cb && cb(null, res.rows[0]))
        .catch((err) => cb && cb(err));
    },
    all(sql, params, cb) {
      if (typeof params === 'function') {
        cb = params;
        params = [];
      }
      pool
        .query(sql, params || [])
        .then((res) => cb && cb(null, res.rows))
        .catch((err) => cb && cb(err));
    },
    prepare(sql) {
      return {
        run: (/* ...params, cb */) => {
          const args = Array.from(arguments);
          let cb = null;
          if (typeof args[args.length - 1] === 'function') cb = args.pop();
          const params = args;
          pool
            .query(sql, params)
            .then((res) => cb && cb(null, res))
            .catch((err) => cb && cb(err));
        },
      };
    },
  };

  module.exports = db;
} else {
  // SQLite fallback (existing behavior)
  const sqlite3 = require('sqlite3').verbose();
  const dbPath = path.join(__dirname, 'data.sqlite');
  const db = new sqlite3.Database(dbPath);

  db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS competitions (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      date TEXT,
      location TEXT,
      description TEXT
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS athletes (
      id TEXT PRIMARY KEY,
      firstName TEXT,
      lastName TEXT,
      dob TEXT,
      belt TEXT,
      address TEXT,
      city TEXT,
      state TEXT,
      country TEXT,
      school TEXT
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE,
      passwordHash TEXT,
      athleteId TEXT,
      role TEXT DEFAULT 'user',
      createdAt TEXT,
      FOREIGN KEY(athleteId) REFERENCES athletes(id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS registrations (
      id TEXT PRIMARY KEY,
      athleteId TEXT,
      competitionId TEXT,
      category TEXT,
      weight TEXT,
      division TEXT,
      createdAt TEXT,
      FOREIGN KEY(athleteId) REFERENCES athletes(id),
      FOREIGN KEY(competitionId) REFERENCES competitions(id)
    )`);

    // Insert a sample competition if none exist
    db.get('SELECT COUNT(*) as cnt FROM competitions', (err, row) => {
      if (!err && row && row.cnt === 0) {
        const stmt = db.prepare(
          'INSERT INTO competitions (id, name, date, location, description) VALUES (?, ?, ?, ?, ?)'
        );
        stmt.run(
          'comp-1',
          'Campeonato Estadual',
          '2026-06-12',
          'Ginásio Central',
          'Campeonato aberto por categorias'
        );
        stmt.run(
          'comp-2',
          'Copa Metropolitana',
          '2026-08-05',
          'Centro Esportivo',
          'Categorias por faixa e peso'
        );
        stmt.finalize();
      }
    });

    // Seed admin user if no users exist
    db.get('SELECT COUNT(*) as cnt FROM users', (err, row) => {
      if (err) return;
      if (row && row.cnt === 0) {
        const adminId = 'user-admin-1';
        const adminEmail = 'admin@bjj.local';
        const adminPassword = 'adminpass';
        const passwordHash = bcrypt.hashSync(adminPassword, 10);
        const createdAt = new Date().toISOString();
        db.run(
          `INSERT INTO users (id, email, passwordHash, athleteId, role, createdAt) VALUES (?, ?, ?, ?, ?, ?)`,
          [adminId, adminEmail, passwordHash, null, 'admin', createdAt]
        );
        console.log('Seeded admin user:', adminEmail);
      }
    });
  });

  module.exports = db;
}
