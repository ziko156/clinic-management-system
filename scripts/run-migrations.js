const fs = require('fs');
const path = require('path');
const db = require('../server/db');

async function runMigrations() {
  await db.init();
  const dir = path.join(__dirname, '..', 'migrations');
  const files = fs.readdirSync(dir).filter(file => file.endsWith('.sql')).sort();

  for (const file of files) {
    const sql = fs.readFileSync(path.join(dir, file), 'utf8');
    if (db.engine === 'postgres') {
      await db.pool.query(sql);
    } else {
      db.sqlite.exec(sql);
    }
    console.log(`Applied migration: ${file}`);
  }

  console.log('All migrations applied.');
  await db.close();
}

runMigrations().catch((error) => {
  console.error('Migration failed:', error);
  process.exit(1);
});
