const express = require('express');
const { requireAuth, requireAdmin } = require('./auth');

function toNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

async function logAudit(db, actorId, action, entityType, entityId, details) {
  await db.run(
    'INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
    [actorId, action, entityType, entityId, typeof details === 'string' ? details : JSON.stringify(details)]
  );
}

module.exports = function createApiRoutes(db) {
  const router = express.Router();

  router.get('/dashboard', requireAuth, async (req, res) => {
    try {
      const totalPatients = await db.get('SELECT COUNT(*) AS total FROM patients');
      const today = new Date().toISOString().slice(0, 10);
      const todaysAppointments = await db.get('SELECT COUNT(*) AS total FROM appointments WHERE appointment_date = ?', [today]);
      const upcomingAppointments = await db.get('SELECT COUNT(*) AS total FROM appointments WHERE appointment_date >= ? AND status IN (?, ?, ?)', [today, 'Scheduled', 'Confirmed', 'No-show']);
      const completedAppointments = await db.get('SELECT COUNT(*) AS total FROM appointments WHERE status = ?', ['Completed']);
      const cancelledAppointments = await db.get('SELECT COUNT(*) AS total FROM appointments WHERE status = ?', ['Cancelled']);
      const todayAgenda = await db.query(
        `SELECT a.id, a.appointment_time, a.status, a.reason, p.full_name AS patient_name
         FROM appointments a
         JOIN patients p ON p.id = a.patient_id
         WHERE a.appointment_date = ?
         ORDER BY a.appointment_time ASC LIMIT 10`,
        [today]
      );

      res.json({
        summary: {
          totalPatients: Number(totalPatients.total),
          todaysAppointments: Number(todaysAppointments.total),
          upcomingAppointments: Number(upcomingAppointments.total),
          completedAppointments: Number(completedAppointments.total),
          cancelledAppointments: Number(cancelledAppointments.total),
        },
        agenda: todayAgenda.rows,
      });
    } catch (error) {
      console.error('Dashboard error:', error);
      res.status(500).json({ message: 'Unable to load dashboard data.' });
    }
  });

  router.get('/patients', requireAuth, async (req, res) => {
    try {
      const search = String(req.query.search || '').trim();
      const page = Math.max(1, toNumber(req.query.page, 1));
      const limit = Math.min(50, Math.max(5, toNumber(req.query.limit, 10)));
      const offset = (page - 1) * limit;
      const sort = ['full_name', 'created_at', 'dob'].includes(req.query.sort) ? req.query.sort : 'full_name';
      const direction = req.query.direction === 'desc' ? 'DESC' : 'ASC';

      let whereClause = '1 = 1';
      const params = [];
      if (search) {
        whereClause += ' AND (full_name LIKE ? OR phone LIKE ? OR email LIKE ?)';
        const qs = `%${search}%`;
        params.push(qs, qs, qs);
      }

      const totalResult = await db.get(`SELECT COUNT(*) AS total FROM patients WHERE ${whereClause}`, params);
      const total = Number(totalResult.total);
      const query = `SELECT * FROM patients WHERE ${whereClause} ORDER BY ${sort} ${direction} LIMIT ? OFFSET ?`;
      const rowsResult = await db.query(query, [...params, limit, offset]);

      res.json({
        page,
        limit,
        total,
        rows: rowsResult.rows,
      });
    } catch (error) {
      console.error('Get patients error:', error);
      res.status(500).json({ message: 'Unable to load patients.' });
    }
  });

  router.post('/patients', requireAuth, async (req, res) => {
    try {
      const fullName = String(req.body.fullName || '').trim();
      const dob = String(req.body.dob || '').trim();
      const phone = String(req.body.phone || '').trim();
      const email = String(req.body.email || '').trim();
      const address = String(req.body.address || '').trim();
      const emergencyContact = String(req.body.emergencyContact || '').trim();
      const adminNotes = String(req.body.adminNotes || '').trim();

      if (!fullName || !dob || !phone) {
        return res.status(400).json({ message: 'Full name, date of birth, and phone number are required.' });
      }

      const sql = db.engine === 'postgres'
        ? 'INSERT INTO patients (full_name, dob, phone, email, address, emergency_contact, admin_notes) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id'
        : 'INSERT INTO patients (full_name, dob, phone, email, address, emergency_contact, admin_notes) VALUES (?, ?, ?, ?, ?, ?, ?)';
      const params = [fullName, dob, phone, email || null, address || null, emergencyContact || null, adminNotes || null];
      let patientId;
      if (db.engine === 'postgres') {
        const result = await db.run(sql, params);
        patientId = result.rows[0].id;
      } else {
        const result = await db.run(sql, params);
        patientId = result.insertId;
      }

      await logAudit(db, req.session.user.id, 'create_patient', 'patient', patientId, { fullName });
      res.status(201).json({ message: 'Patient created successfully.', patientId });
    } catch (error) {
      console.error('Create patient error:', error);
      res.status(500).json({ message: 'Unable to create patient record.' });
    }
  });

  router.get('/patients/:id', requireAuth, async (req, res) => {
    try {
      const patientResult = await db.get('SELECT * FROM patients WHERE id = ?', [req.params.id]);
      if (!patientResult) {
        return res.status(404).json({ message: 'Patient not found.' });
      }
      const appointments = await db.query(
        'SELECT * FROM appointments WHERE patient_id = ? ORDER BY appointment_date DESC, appointment_time DESC',
        [req.params.id]
      );
      const notes = await db.query(
        `SELECT n.*, u.full_name AS author_name
         FROM notes n
         JOIN users u ON u.id = n.author_id
         WHERE n.patient_id = ?
         ORDER BY n.created_at DESC`,
        [req.params.id]
      );
      res.json({ patient: patientResult, appointments: appointments.rows, notes: notes.rows });
    } catch (error) {
      console.error('Single patient error:', error);
      res.status(500).json({ message: 'Unable to load patient details.' });
    }
  });

  router.put('/patients/:id', requireAuth, async (req, res) => {
    try {
      const patientId = req.params.id;
      const { fullName, dob, phone, email, address, emergencyContact, adminNotes } = req.body;
      await db.run(
        `UPDATE patients SET full_name = ?, dob = ?, phone = ?, email = ?, address = ?, emergency_contact = ?, admin_notes = ?, updated_at = datetime('now')
         WHERE id = ?`,
        [fullName, dob, phone, email || null, address || null, emergencyContact || null, adminNotes || null, patientId]
      );
      await logAudit(db, req.session.user.id, 'update_patient', 'patient', patientId, { fullName });
      res.json({ message: 'Patient updated successfully.' });
    } catch (error) {
      console.error('Update patient error:', error);
      res.status(500).json({ message: 'Unable to update patient.' });
    }
  });

  router.get('/appointments', requireAuth, async (req, res) => {
    try {
      const search = String(req.query.search || '').trim();
      const status = req.query.status || 'all';
      const page = Math.max(1, toNumber(req.query.page, 1));
      const limit = Math.min(50, Math.max(5, toNumber(req.query.limit, 10)));
      const offset = (page - 1) * limit;

      let whereClause = '1 = 1';
      const params = [];
      if (search) {
        whereClause += ' AND (p.full_name LIKE ? OR a.reason LIKE ? OR a.clinician_name LIKE ?)';
        const qr = `%${search}%`;
        params.push(qr, qr, qr);
      }
      if (status !== 'all') {
        whereClause += ' AND a.status = ?';
        params.push(status);
      }

      const totalResult = await db.get(`SELECT COUNT(*) AS total FROM appointments a JOIN patients p ON p.id = a.patient_id WHERE ${whereClause}`, params);
      const total = Number(totalResult.total);
      const rowsResult = await db.query(
        `SELECT a.*, p.full_name AS patient_name
         FROM appointments a
         JOIN patients p ON p.id = a.patient_id
         WHERE ${whereClause}
         ORDER BY a.appointment_date DESC, a.appointment_time DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      );

      res.json({ page, limit, total, rows: rowsResult.rows });
    } catch (error) {
      console.error('Get appointments error:', error);
      res.status(500).json({ message: 'Unable to load appointments.' });
    }
  });

  router.post('/appointments', requireAuth, async (req, res) => {
    try {
      const patientId = toNumber(req.body.patientId, null);
      const appointmentDate = String(req.body.appointmentDate || '').trim();
      const appointmentTime = String(req.body.appointmentTime || '').trim();
      const durationMinutes = toNumber(req.body.durationMinutes, 30);
      const clinicianName = String(req.body.clinicianName || '').trim();
      const reason = String(req.body.reason || '').trim();
      const status = String(req.body.status || 'Scheduled').trim();
      const comments = String(req.body.comments || '').trim();

      if (!patientId || !appointmentDate || !appointmentTime || !clinicianName || !reason) {
        return res.status(400).json({ message: 'Please fill in the required appointment details.' });
      }

      const sql = db.engine === 'postgres'
        ? 'INSERT INTO appointments (patient_id, appointment_date, appointment_time, duration_minutes, clinician_name, reason, status, comments) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id'
        : 'INSERT INTO appointments (patient_id, appointment_date, appointment_time, duration_minutes, clinician_name, reason, status, comments) VALUES (?, ?, ?, ?, ?, ?, ?, ?)';
      const params = [patientId, appointmentDate, appointmentTime, durationMinutes, clinicianName, reason, status, comments || null];
      let appointmentId;
      if (db.engine === 'postgres') {
        const result = await db.run(sql, params);
        appointmentId = result.rows[0].id;
      } else {
        const result = await db.run(sql, params);
        appointmentId = result.insertId;
      }

      await logAudit(db, req.session.user.id, 'create_appointment', 'appointment', appointmentId, { patientId, appointmentDate, clinicianName });
      res.status(201).json({ message: 'Appointment saved successfully.', appointmentId });
    } catch (error) {
      console.error('Create appointment error:', error);
      res.status(500).json({ message: 'Unable to save the appointment.' });
    }
  });

  router.put('/appointments/:id', requireAuth, async (req, res) => {
    try {
      const appointmentId = req.params.id;
      const { patientId, appointmentDate, appointmentTime, durationMinutes, clinicianName, reason, status, comments } = req.body;
      await db.run(
        `UPDATE appointments SET patient_id = ?, appointment_date = ?, appointment_time = ?, duration_minutes = ?, clinician_name = ?, reason = ?, status = ?, comments = ?, updated_at = datetime('now') WHERE id = ?`,
        [patientId, appointmentDate, appointmentTime, durationMinutes, clinicianName, reason, status, comments || null, appointmentId]
      );
      await logAudit(db, req.session.user.id, 'update_appointment', 'appointment', appointmentId, { patientId, status });
      res.json({ message: 'Appointment updated successfully.' });
    } catch (error) {
      console.error('Update appointment error:', error);
      res.status(500).json({ message: 'Unable to update appointment.' });
    }
  });

  router.patch('/appointments/:id/status', requireAuth, async (req, res) => {
    try {
      const status = String(req.body.status || '').trim();
      if (!status) {
        return res.status(400).json({ message: 'Appointment status is required.' });
      }
      await db.run('UPDATE appointments SET status = ?, updated_at = datetime("now") WHERE id = ?', [status, req.params.id]);
      await logAudit(db, req.session.user.id, 'status_update', 'appointment', req.params.id, { status });
      res.json({ message: 'Appointment status updated.' });
    } catch (error) {
      console.error('Update appointment status error:', error);
      res.status(500).json({ message: 'Unable to update appointment status.' });
    }
  });

  router.get('/notes/:patientId', requireAuth, async (req, res) => {
    try {
      const rows = await db.query(
        `SELECT n.*, u.full_name AS author_name
         FROM notes n
         JOIN users u ON u.id = n.author_id
         WHERE n.patient_id = ?
         ORDER BY n.created_at DESC`,
        [req.params.patientId]
      );
      res.json({ rows: rows.rows });
    } catch (error) {
      console.error('Get notes error:', error);
      res.status(500).json({ message: 'Unable to load patient notes.' });
    }
  });

  router.post('/notes/:patientId', requireAuth, async (req, res) => {
    try {
      const content = String(req.body.content || '').trim();
      if (!content) {
        return res.status(400).json({ message: 'Note content is required.' });
      }
      const patientId = req.params.patientId;
      const sql = db.engine === 'postgres'
        ? 'INSERT INTO notes (patient_id, author_id, content) VALUES ($1, $2, $3) RETURNING id'
        : 'INSERT INTO notes (patient_id, author_id, content) VALUES (?, ?, ?)';
      const params = [patientId, req.session.user.id, content];
      let noteId;
      if (db.engine === 'postgres') {
        const result = await db.run(sql, params);
        noteId = result.rows[0].id;
      } else {
        const result = await db.run(sql, params);
        noteId = result.insertId;
      }
      await logAudit(db, req.session.user.id, 'create_note', 'note', noteId, { patientId });
      res.status(201).json({ message: 'Patient note saved successfully.' });
    } catch (error) {
      console.error('Create note error:', error);
      res.status(500).json({ message: 'Unable to save the patient note.' });
    }
  });

  router.get('/users', requireAdmin, async (req, res) => {
    try {
      const rows = await db.query('SELECT id, full_name, username, role, status, created_at FROM users ORDER BY created_at DESC');
      res.json({ rows: rows.rows });
    } catch (error) {
      console.error('Get users error:', error);
      res.status(500).json({ message: 'Unable to load user records.' });
    }
  });

  router.patch('/users/:id/approve', requireAdmin, async (req, res) => {
    try {
      const userId = Number(req.params.id);
      await db.run('UPDATE users SET status = ?, role = ?, updated_at = ? WHERE id = ?', ['approved', 'staff', new Date().toISOString(), userId]);
      await logAudit(db, req.session.user.id, 'approve_user', 'user', userId, { status: 'approved' });
      res.json({ message: 'User approved successfully.' });
    } catch (error) {
      console.error('Approve user error:', error);
      res.status(500).json({ message: 'Could not approve the user.' });
    }
  });

  return router;
};
