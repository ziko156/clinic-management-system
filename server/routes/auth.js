const express = require('express');
const bcrypt = require('bcryptjs');

function requireAuth(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ message: 'Authentication required.' });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session || !req.session.user || req.session.user.role !== 'admin') {
    return res.status(403).json({ message: 'Administrator access required.' });
  }
  next();
}

module.exports = function createAuthRoutes(db) {
  const router = express.Router();

  router.post('/register', async (req, res) => {
    try {
      const fullName = String(req.body.fullName || '').trim();
      const username = String(req.body.username || '').trim();
      const password = String(req.body.password || '');
      const confirmPassword = String(req.body.confirmPassword || '');

      if (!fullName || !username || !password || !confirmPassword) {
        return res.status(400).json({ message: 'Please complete all required fields.' });
      }
      if (password.length < 8) {
        return res.status(400).json({ message: 'Password must be at least 8 characters long.' });
      }
      if (password !== confirmPassword) {
        return res.status(400).json({ message: 'Passwords do not match.' });
      }
      if (!/^[a-zA-Z0-9._-]+$/.test(username)) {
        return res.status(400).json({ message: 'Username may only use letters, numbers, periods, underscores, and dashes.' });
      }

      const existing = await db.get('SELECT id FROM users WHERE username = ?', [username.toLowerCase()]);
      if (existing) {
        return res.status(409).json({ message: 'That username is already in use.' });
      }

      const hash = await bcrypt.hash(password, 12);
      const insertSql = db.engine === 'postgres'
        ? 'INSERT INTO users (full_name, username, password_hash, role, status) VALUES ($1, $2, $3, $4, $5) RETURNING id'
        : 'INSERT INTO users (full_name, username, password_hash, role, status) VALUES (?, ?, ?, ?, ?)';
      const params = [fullName, username.toLowerCase(), hash, 'staff', 'pending'];
      let createdUser;
      if (db.engine === 'postgres') {
        const result = await db.run(insertSql, params);
        createdUser = result.rows[0];
      } else {
        const created = await db.run(insertSql, params);
        createdUser = { id: created.insertId };
      }

      await db.run(
        'INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
        [null, 'register', 'user', createdUser.id, JSON.stringify({ username: username.toLowerCase() })]
      );

      res.status(201).json({ message: 'Account created. It requires administrator approval before access is granted.' });
    } catch (err) {
      console.error('Register error:', err);
      res.status(500).json({ message: 'Unable to create the account. Please try again.' });
    }
  });

  router.post('/login', async (req, res) => {
    try {
      const username = String(req.body.username || '').trim().toLowerCase();
      const password = String(req.body.password || '');

      if (!username || !password) {
        return res.status(400).json({ message: 'Username and password are required.' });
      }

      const user = await db.get('SELECT * FROM users WHERE username = ?', [username]);
      if (!user) {
        return res.status(401).json({ message: 'Invalid username or password.' });
      }

      const matches = await bcrypt.compare(password, user.password_hash);
      if (!matches) {
        return res.status(401).json({ message: 'Invalid username or password.' });
      }

      if (user.status !== 'approved') {
        return res.status(403).json({ message: 'Your account is waiting for administrator approval.' });
      }

      req.session.user = {
        id: user.id,
        username: user.username,
        fullName: user.full_name,
        role: user.role,
        status: user.status,
      };

      await db.run(
        'INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
        [user.id, 'login', 'user', user.id, JSON.stringify({ username: user.username })]
      );

      res.json({ message: 'Signed in successfully.', user: req.session.user });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ message: 'Unable to log in right now. Please try again later.' });
    }
  });

  router.post('/logout', (req, res) => {
    req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({ message: 'Unable to log out right now.' });
      }
      res.clearCookie('connect.sid');
      res.json({ message: 'Logged out.' });
    });
  });

  router.get('/me', requireAuth, (req, res) => {
    res.json({ user: req.session.user });
  });

  return { router, requireAuth, requireAdmin };
};

module.exports.requireAuth = requireAuth;
module.exports.requireAdmin = requireAdmin;
