const bcrypt = require('bcryptjs');

async function main() {
  const fullName = (process.env.ADMIN_FULL_NAME || 'Clinic Administrator').trim();
  const username = (process.env.ADMIN_USERNAME || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';

  if (!/^[a-zA-Z0-9._-]+$/.test(username)) {
    throw new Error('Set ADMIN_USERNAME to a value containing only letters, numbers, periods, underscores, or dashes.');
  }
  if (password.length < 8) {
    throw new Error('Set ADMIN_PASSWORD to a password with at least 8 characters.');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const sqlValue = value => `'${String(value).replace(/'/g, "''")}'`;
  console.log(
    `INSERT INTO users (full_name, username, password_hash, role, status) VALUES ` +
    `(${sqlValue(fullName)}, ${sqlValue(username)}, ${sqlValue(passwordHash)}, 'admin', 'approved');`
  );
  console.error('Run this SQL once in the Cloudflare D1 console. The output contains a password hash; do not share or commit it.');
}

main().catch(error => {
  console.error('Unable to prepare administrator SQL:', error.message);
  process.exitCode = 1;
});
