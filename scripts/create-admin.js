require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('../server/db');

async function createAdmin() {
  await db.init();

  const fullName = process.env.ADMIN_FULL_NAME || 'Clinic Administrator';
  const username = process.env.ADMIN_USERNAME || 'admin';
  const password = process.env.ADMIN_PASSWORD || 'ChangeMe123!';

  const existing = await db.get('SELECT id FROM users WHERE username = ?', [username.toLowerCase()]);
  const hash = await bcrypt.hash(password, 12);

  if (existing) {
    await db.run('UPDATE users SET full_name = ?, password_hash = ?, status = ?, role = ? WHERE username = ?', [fullName, hash, 'approved', 'admin', username.toLowerCase()]);
    console.log(`Administrator updated: ${username}`);
    await db.close();
    return;
  }

  await db.run(
    'INSERT INTO users (full_name, username, password_hash, role, status) VALUES (?, ?, ?, ?, ?)',
    [fullName, username.toLowerCase(), hash, 'admin', 'approved']
  );
  console.log(`Administrator created: ${username}`);
  await db.close();
}

createAdmin().catch((error) => {
  console.error('Admin creation failed:', error);
  process.exit(1);
});
