const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const Database = require('better-sqlite3');

class ClinicDatabase {
  constructor() {
    this.engine = process.env.DATABASE_URL && process.env.DATABASE_URL.startsWith('postgres') ? 'postgres' : 'sqlite';
    this.dbPath = path.join(__dirname, '../../data/clinic.db');
    this.pool = null;
    this.sqlite = null;
  }

  async init() {
    if (this.engine === 'postgres') {
      this.pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
      });
      await this.pool.query('SELECT 1');
      await this.runSchema();
      return;
    }

    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    this.sqlite = new Database(this.dbPath);
    this.sqlite.pragma('journal_mode = WAL');
    await this.runSchema();
  }

  async runSchema() {
    if (this.engine === 'postgres') {
      const sql = `
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          full_name VARCHAR(200) NOT NULL,
          username VARCHAR(80) NOT NULL UNIQUE,
          password_hash VARCHAR(255) NOT NULL,
          role VARCHAR(30) NOT NULL DEFAULT 'staff',
          status VARCHAR(30) NOT NULL DEFAULT 'pending',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS patients (
          id SERIAL PRIMARY KEY,
          full_name VARCHAR(200) NOT NULL,
          dob DATE,
          phone VARCHAR(50),
          email VARCHAR(200),
          address TEXT,
          emergency_contact VARCHAR(200),
          admin_notes TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS appointments (
          id SERIAL PRIMARY KEY,
          patient_id INTEGER NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
          appointment_date DATE NOT NULL,
          appointment_time TIME NOT NULL,
          duration_minutes INTEGER NOT NULL DEFAULT 30,
          clinician_name VARCHAR(200) NOT NULL,
          reason TEXT NOT NULL,
          status VARCHAR(30) NOT NULL DEFAULT 'Scheduled',
          comments TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS notes (
          id SERIAL PRIMARY KEY,
          patient_id INTEGER NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
          author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
          content TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS audit_logs (
          id SERIAL PRIMARY KEY,
          actor_id INTEGER REFERENCES users(id),
          action VARCHAR(100) NOT NULL,
          entity_type VARCHAR(80) NOT NULL,
          entity_id INTEGER,
          details TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS sessions (
          sid VARCHAR(255) NOT NULL PRIMARY KEY,
          sess JSON NOT NULL,
          expire TIMESTAMPTZ NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_appointments_patient_date ON appointments(patient_id, appointment_date, appointment_time);
        CREATE INDEX IF NOT EXISTS idx_patients_search ON patients(full_name, phone, email);
        CREATE INDEX IF NOT EXISTS idx_notes_patient ON notes(patient_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
      `;

      await this.pool.query(sql);
      return;
    }

    const sql = `
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        full_name TEXT NOT NULL,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'staff',
        status TEXT NOT NULL DEFAULT 'pending',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS patients (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        full_name TEXT NOT NULL,
        dob TEXT,
        phone TEXT,
        email TEXT,
        address TEXT,
        emergency_contact TEXT,
        admin_notes TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS appointments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        patient_id INTEGER NOT NULL,
        appointment_date TEXT NOT NULL,
        appointment_time TEXT NOT NULL,
        duration_minutes INTEGER NOT NULL DEFAULT 30,
        clinician_name TEXT NOT NULL,
        reason TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'Scheduled',
        comments TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY(patient_id) REFERENCES patients(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS notes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        patient_id INTEGER NOT NULL,
        author_id INTEGER NOT NULL,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY(patient_id) REFERENCES patients(id) ON DELETE CASCADE,
        FOREIGN KEY(author_id) REFERENCES users(id) ON DELETE RESTRICT
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        actor_id INTEGER,
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id INTEGER,
        details TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY(actor_id) REFERENCES users(id)
      );

      CREATE TABLE IF NOT EXISTS sessions (
        sid TEXT PRIMARY KEY,
        sess TEXT NOT NULL,
        expire TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_appointments_patient_date ON appointments(patient_id, appointment_date, appointment_time);
      CREATE INDEX IF NOT EXISTS idx_patients_search ON patients(full_name, phone, email);
      CREATE INDEX IF NOT EXISTS idx_notes_patient ON notes(patient_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
    `;

    this.sqlite.exec(sql);
  }

  async query(sql, params = []) {
    if (this.engine === 'postgres') {
      return this.pool.query(sql, params);
    }
    const stmt = this.sqlite.prepare(sql);
    return { rows: stmt.all(...params) };
  }

  async get(sql, params = []) {
    if (this.engine === 'postgres') {
      const result = await this.pool.query(sql, params);
      return result.rows[0] || null;
    }
    const stmt = this.sqlite.prepare(sql);
    return stmt.get(...params) || null;
  }

  async run(sql, params = []) {
    if (this.engine === 'postgres') {
      return this.pool.query(sql, params);
    }
    const stmt = this.sqlite.prepare(sql);
    const info = stmt.run(...params);
    return { insertId: info.lastInsertRowid, rowsAffected: info.changes };
  }

  async close() {
    if (this.pool) {
      await this.pool.end();
    }
    if (this.sqlite) {
      this.sqlite.close();
    }
  }
}

module.exports = new ClinicDatabase();
