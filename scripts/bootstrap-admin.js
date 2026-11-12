require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('../server/db');

async function bootstrapAdmin() {
  const username = process.env.ADMIN_USERNAME?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!username || !password) {
    throw new Error('ADMIN_USERNAME and ADMIN_PASSWORD must be set.');
  }

  await db.init();
  try {
    const existing = await db.get('SELECT id FROM users WHERE username = ?', [username]);
    if (existing) {
      console.log(`Administrator already exists: ${username}`);
      return;
    }

    const fullName = process.env.ADMIN_FULL_NAME || 'Clinic Administrator';
    const hash = await bcrypt.hash(password, 12);
    await db.run(
      'INSERT INTO users (full_name, username, password_hash, role, status) VALUES (?, ?, ?, ?, ?)',
      [fullName, username, hash, 'admin', 'approved']
    );
    console.log(`Administrator created: ${username}`);
  } finally {
    await db.close();
  }
}

bootstrapAdmin().catch((error) => {
  console.error('Administrator bootstrap failed:', error);
  process.exit(1);
});
