require('dotenv').config();
const express = require('express');
const session = require('express-session');
const path = require('path');
const helmet = require('helmet');
const db = require('./server/db');
const createAuthRoutes = require('./server/routes/auth');
const createApiRoutes = require('./server/routes/api');

async function start() {
  await db.init();

  const app = express();
  const sessionStore = require('connect-pg-simple')(session);

  app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: false,
  }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.use(session({
    store: db.engine === 'postgres'
      ? new sessionStore({
          pool: db.pool,
          tableName: 'sessions',
          pruneSessionInterval: 60,
        })
      : undefined,
    secret: process.env.SESSION_SECRET || 'clinic-session-secret-change-me',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 1000 * 60 * 60 * 8,
    },
  }));

  app.get('/health', (req, res) => res.json({ ok: true, database: db.engine }));
  app.use('/api/auth', createAuthRoutes(db).router);
  app.use('/api', createApiRoutes(db));

  app.use(express.static(path.join(__dirname, 'public')));
  app.get('/', (req, res) => {
    res.redirect('/login.html');
  });
  app.get('/dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
  });
  app.get('/appointments', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'appointments.html'));
  });
  app.get('/patients', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'patients.html'));
  });
  app.get('/patient-details', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'patient-details.html'));
  });
  app.get('/user-management', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'user-management.html'));
  });
  app.get('/account', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'account.html'));
  });

  const port = process.env.PORT || 3000;
  app.listen(port, () => {
    const url = process.env.RENDER_EXTERNAL_URL || `http://localhost:${port}`;
    console.log(`Clinic management app listening on ${url}`);
  });
}

start().catch((error) => {
  console.error('Failed to start clinic app:', error);
  process.exit(1);
});
