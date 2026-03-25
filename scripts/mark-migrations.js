const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();

const migrationsDir = path.join(__dirname, '..', 'migrations');
const dbPath = path.join(__dirname, '..', 'data.sqlite');

if (!fs.existsSync(migrationsDir)) {
  console.error('No migrations directory found.');
  process.exit(1);
}

const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.js'));
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS knex_migrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    batch INTEGER,
    migration_time TEXT
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS knex_migrations_lock (
    index_lock INTEGER
  )`);

  files.forEach((name, idx) => {
    db.get('SELECT COUNT(*) as cnt FROM knex_migrations WHERE name = ?', [name], (err, row) => {
      if (err) {
        console.error('db error', err);
        return;
      }
      if (row && row.cnt === 0) {
        const batch = 1;
        const t = new Date().toISOString();
        db.run(
          'INSERT INTO knex_migrations (name, batch, migration_time) VALUES (?, ?, ?)',
          [name, batch, t],
          (e) => {
            if (e) console.error('insert error', e);
            else console.log('Marked migration applied:', name);
          }
        );
      } else {
        console.log('Already recorded:', name);
      }
    });
  });
});

db.close();
