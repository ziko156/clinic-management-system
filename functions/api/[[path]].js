import bcrypt from 'bcryptjs';

const SESSION_COOKIE = 'clinic_session';
const SESSION_TTL_SECONDS = 60 * 60 * 8;

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}

function error(message, status) {
  return json({ message }, status);
}

function cookieValue(request, name) {
  const cookies = request.headers.get('Cookie') || '';
  const entry = cookies.split(';').map(value => value.trim()).find(value => value.startsWith(`${name}=`));
  return entry ? entry.slice(name.length + 1) : null;
}

async function getSession(request, db) {
  const sid = cookieValue(request, SESSION_COOKIE);
  if (!sid || !/^[0-9a-f-]{36}$/i.test(sid)) return null;

  const now = Math.floor(Date.now() / 1000);
  const session = await db.prepare(
    `SELECT u.id, u.username, u.full_name, u.role, u.status
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.sid = ? AND s.expires_at > ?`
  ).bind(sid, now).first();

  return session ? {
    id: session.id,
    username: session.username,
    fullName: session.full_name,
    role: session.role,
    status: session.status,
  } : null;
}

async function readJson(request) {
  try {
    return await request.json();
  } catch (cause) {
    console.error('Unable to parse API request body:', cause);
    return null;
  }
}

function number(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

async function audit(db, actorId, action, entityType, entityId, details) {
  await db.prepare(
    'INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)'
  ).bind(actorId, action, entityType, entityId, JSON.stringify(details)).run();
}

async function handle(request, env) {
  const { pathname, searchParams } = new URL(request.url);
  const route = pathname.replace(/^\/api\/?/, '/');
  const method = request.method.toUpperCase();
  const user = await getSession(request, env.DB);
  const needsAuth = !['/auth/register', '/auth/login', '/auth/logout'].includes(route);

  if (needsAuth && !user) return error('Authentication required.', 401);

  if (method !== 'GET' && request.headers.has('Origin')
      && request.headers.get('Origin') !== new URL(request.url).origin) {
    return error('Invalid request origin.', 403);
  }

  if (route === '/auth/register' && method === 'POST') {
    const body = await readJson(request);
    if (!body) return error('A valid JSON request body is required.', 400);
    const fullName = String(body.fullName || '').trim();
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const confirmPassword = String(body.confirmPassword || '');

    if (!fullName || !username || !password || !confirmPassword) {
      return error('Please complete all required fields.', 400);
    }
    if (password.length < 8) return error('Password must be at least 8 characters long.', 400);
    if (password !== confirmPassword) return error('Passwords do not match.', 400);
    if (!/^[a-zA-Z0-9._-]+$/.test(username)) {
      return error('Username may only use letters, numbers, periods, underscores, and dashes.', 400);
    }

    const normalizedUsername = username.toLowerCase();
    const existing = await env.DB.prepare('SELECT id FROM users WHERE username = ?')
      .bind(normalizedUsername).first();
    if (existing) return error('That username is already in use.', 409);

    const passwordHash = await bcrypt.hash(password, 12);
    const result = await env.DB.prepare(
      'INSERT INTO users (full_name, username, password_hash, role, status) VALUES (?, ?, ?, ?, ?)'
    ).bind(fullName, normalizedUsername, passwordHash, 'staff', 'pending').run();
    await audit(env.DB, null, 'register', 'user', result.meta.last_row_id, { username: normalizedUsername });
    return json({ message: 'Account created. It requires administrator approval before access is granted.' }, 201);
  }

  if (route === '/auth/login' && method === 'POST') {
    const body = await readJson(request);
    if (!body) return error('A valid JSON request body is required.', 400);
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!username || !password) return error('Username and password are required.', 400);

    const account = await env.DB.prepare('SELECT * FROM users WHERE username = ?').bind(username).first();
    if (!account || !(await bcrypt.compare(password, account.password_hash))) {
      return error('Invalid username or password.', 401);
    }
    if (account.status !== 'approved') {
      return error('Your account is waiting for administrator approval.', 403);
    }

    const sid = crypto.randomUUID();
    const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
    await env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(Math.floor(Date.now() / 1000)).run();
    await env.DB.prepare('INSERT INTO sessions (sid, user_id, expires_at) VALUES (?, ?, ?)')
      .bind(sid, account.id, expiresAt).run();
    const sessionUser = {
      id: account.id,
      username: account.username,
      fullName: account.full_name,
      role: account.role,
      status: account.status,
    };
    await audit(env.DB, account.id, 'login', 'user', account.id, { username: account.username });
    return json({ message: 'Signed in successfully.', user: sessionUser }, 200, {
      'Set-Cookie': `${SESSION_COOKIE}=${sid}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}`,
    });
  }

  if (route === '/auth/logout' && method === 'POST') {
    const sid = cookieValue(request, SESSION_COOKIE);
    if (sid) await env.DB.prepare('DELETE FROM sessions WHERE sid = ?').bind(sid).run();
    return json({ message: 'Logged out.' }, 200, {
      'Set-Cookie': `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
    });
  }

  if (route === '/auth/me' && method === 'GET') return json({ user });

  if (route === '/dashboard' && method === 'GET') {
    const today = new Date().toISOString().slice(0, 10);
    const totalPatients = await env.DB.prepare('SELECT COUNT(*) AS total FROM patients').first();
    const todaysAppointments = await env.DB.prepare(
      'SELECT COUNT(*) AS total FROM appointments WHERE appointment_date = ?'
    ).bind(today).first();
    const upcomingAppointments = await env.DB.prepare(
      'SELECT COUNT(*) AS total FROM appointments WHERE appointment_date >= ? AND status IN (?, ?, ?)'
    ).bind(today, 'Scheduled', 'Confirmed', 'No-show').first();
    const completedAppointments = await env.DB.prepare(
      'SELECT COUNT(*) AS total FROM appointments WHERE status = ?'
    ).bind('Completed').first();
    const cancelledAppointments = await env.DB.prepare(
      'SELECT COUNT(*) AS total FROM appointments WHERE status = ?'
    ).bind('Cancelled').first();
    const agenda = await env.DB.prepare(
      `SELECT a.id, a.appointment_time, a.status, a.reason, p.full_name AS patient_name
       FROM appointments a JOIN patients p ON p.id = a.patient_id
       WHERE a.appointment_date = ? ORDER BY a.appointment_time ASC LIMIT 10`
    ).bind(today).all();
    return json({
      summary: {
        totalPatients: Number(totalPatients.total),
        todaysAppointments: Number(todaysAppointments.total),
        upcomingAppointments: Number(upcomingAppointments.total),
        completedAppointments: Number(completedAppointments.total),
        cancelledAppointments: Number(cancelledAppointments.total),
      },
      agenda: agenda.results,
    });
  }

  if (route === '/patients' && method === 'GET') {
    const search = String(searchParams.get('search') || '').trim();
    const page = Math.max(1, number(searchParams.get('page'), 1));
    const limit = Math.min(50, Math.max(5, number(searchParams.get('limit'), 10)));
    const offset = (page - 1) * limit;
    const sort = ['full_name', 'created_at', 'dob'].includes(searchParams.get('sort'))
      ? searchParams.get('sort') : 'full_name';
    const direction = searchParams.get('direction') === 'desc' ? 'DESC' : 'ASC';
    const where = search ? '(full_name LIKE ? OR phone LIKE ? OR email LIKE ?)' : '1 = 1';
    const params = search ? [`%${search}%`, `%${search}%`, `%${search}%`] : [];
    const total = await env.DB.prepare(`SELECT COUNT(*) AS total FROM patients WHERE ${where}`)
      .bind(...params).first();
    const rows = await env.DB.prepare(
      `SELECT * FROM patients WHERE ${where} ORDER BY ${sort} ${direction} LIMIT ? OFFSET ?`
    ).bind(...params, limit, offset).all();
    return json({ page, limit, total: Number(total.total), rows: rows.results });
  }

  if (route === '/patients' && method === 'POST') {
    const body = await readJson(request);
    if (!body) return error('A valid JSON request body is required.', 400);
    const fullName = String(body.fullName || '').trim();
    const dob = String(body.dob || '').trim();
    const phone = String(body.phone || '').trim();
    if (!fullName || !dob || !phone) {
      return error('Full name, date of birth, and phone number are required.', 400);
    }
    const result = await env.DB.prepare(
      `INSERT INTO patients (full_name, dob, phone, email, address, emergency_contact, admin_notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      fullName, dob, phone, String(body.email || '').trim() || null,
      String(body.address || '').trim() || null, String(body.emergencyContact || '').trim() || null,
      String(body.adminNotes || '').trim() || null
    ).run();
    const patientId = result.meta.last_row_id;
    await audit(env.DB, user.id, 'create_patient', 'patient', patientId, { fullName });
    return json({ message: 'Patient created successfully.', patientId }, 201);
  }

  const patientMatch = route.match(/^\/patients\/(\d+)$/);
  if (patientMatch && method === 'GET') {
    const patientId = patientMatch[1];
    const patient = await env.DB.prepare('SELECT * FROM patients WHERE id = ?').bind(patientId).first();
    if (!patient) return error('Patient not found.', 404);
    const appointments = await env.DB.prepare(
      'SELECT * FROM appointments WHERE patient_id = ? ORDER BY appointment_date DESC, appointment_time DESC'
    ).bind(patientId).all();
    const notes = await env.DB.prepare(
      `SELECT n.*, u.full_name AS author_name FROM notes n
       JOIN users u ON u.id = n.author_id WHERE n.patient_id = ? ORDER BY n.created_at DESC`
    ).bind(patientId).all();
    return json({ patient, appointments: appointments.results, notes: notes.results });
  }

  if (patientMatch && method === 'PUT') {
    const body = await readJson(request);
    if (!body) return error('A valid JSON request body is required.', 400);
    const patientId = patientMatch[1];
    const fullName = body.fullName;
    await env.DB.prepare(
      `UPDATE patients SET full_name = ?, dob = ?, phone = ?, email = ?, address = ?,
       emergency_contact = ?, admin_notes = ?, updated_at = datetime('now') WHERE id = ?`
    ).bind(
      fullName, body.dob, body.phone, body.email || null, body.address || null,
      body.emergencyContact || null, body.adminNotes || null, patientId
    ).run();
    await audit(env.DB, user.id, 'update_patient', 'patient', patientId, { fullName });
    return json({ message: 'Patient updated successfully.' });
  }

  if (route === '/appointments' && method === 'GET') {
    const search = String(searchParams.get('search') || '').trim();
    const status = searchParams.get('status') || 'all';
    const page = Math.max(1, number(searchParams.get('page'), 1));
    const limit = Math.min(50, Math.max(5, number(searchParams.get('limit'), 10)));
    const offset = (page - 1) * limit;
    const conditions = [];
    const params = [];
    if (search) {
      conditions.push('(p.full_name LIKE ? OR a.reason LIKE ? OR a.clinician_name LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (status !== 'all') {
      conditions.push('a.status = ?');
      params.push(status);
    }
    const where = conditions.length ? conditions.join(' AND ') : '1 = 1';
    const total = await env.DB.prepare(
      `SELECT COUNT(*) AS total FROM appointments a JOIN patients p ON p.id = a.patient_id WHERE ${where}`
    ).bind(...params).first();
    const rows = await env.DB.prepare(
      `SELECT a.*, p.full_name AS patient_name FROM appointments a
       JOIN patients p ON p.id = a.patient_id WHERE ${where}
       ORDER BY a.appointment_date DESC, a.appointment_time DESC LIMIT ? OFFSET ?`
    ).bind(...params, limit, offset).all();
    return json({ page, limit, total: Number(total.total), rows: rows.results });
  }

  if (route === '/appointments' && method === 'POST') {
    const body = await readJson(request);
    if (!body) return error('A valid JSON request body is required.', 400);
    const patientId = number(body.patientId, null);
    const appointmentDate = String(body.appointmentDate || '').trim();
    const appointmentTime = String(body.appointmentTime || '').trim();
    const clinicianName = String(body.clinicianName || '').trim();
    const reason = String(body.reason || '').trim();
    const durationMinutes = number(body.durationMinutes, 30);
    const status = String(body.status || 'Scheduled').trim();
    const comments = String(body.comments || '').trim() || null;
    if (!patientId || !appointmentDate || !appointmentTime || !clinicianName || !reason) {
      return error('Please fill in the required appointment details.', 400);
    }
    const result = await env.DB.prepare(
      `INSERT INTO appointments
       (patient_id, appointment_date, appointment_time, duration_minutes, clinician_name, reason, status, comments)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(patientId, appointmentDate, appointmentTime, durationMinutes, clinicianName, reason, status, comments).run();
    const appointmentId = result.meta.last_row_id;
    await audit(env.DB, user.id, 'create_appointment', 'appointment', appointmentId, {
      patientId, appointmentDate, clinicianName,
    });
    return json({ message: 'Appointment saved successfully.', appointmentId }, 201);
  }

  const appointmentMatch = route.match(/^\/appointments\/(\d+)$/);
  if (appointmentMatch && method === 'PUT') {
    const body = await readJson(request);
    if (!body) return error('A valid JSON request body is required.', 400);
    const appointmentId = appointmentMatch[1];
    await env.DB.prepare(
      `UPDATE appointments SET patient_id = ?, appointment_date = ?, appointment_time = ?,
       duration_minutes = ?, clinician_name = ?, reason = ?, status = ?, comments = ?,
       updated_at = datetime('now') WHERE id = ?`
    ).bind(
      body.patientId, body.appointmentDate, body.appointmentTime, body.durationMinutes,
      body.clinicianName, body.reason, body.status, body.comments || null, appointmentId
    ).run();
    await audit(env.DB, user.id, 'update_appointment', 'appointment', appointmentId, {
      patientId: body.patientId, status: body.status,
    });
    return json({ message: 'Appointment updated successfully.' });
  }

  const statusMatch = route.match(/^\/appointments\/(\d+)\/status$/);
  if (statusMatch && method === 'PATCH') {
    const body = await readJson(request);
    if (!body) return error('A valid JSON request body is required.', 400);
    const status = String(body.status || '').trim();
    if (!status) return error('Appointment status is required.', 400);
    const appointmentId = statusMatch[1];
    await env.DB.prepare(
      `UPDATE appointments SET status = ?, updated_at = datetime('now') WHERE id = ?`
    ).bind(status, appointmentId).run();
    await audit(env.DB, user.id, 'status_update', 'appointment', appointmentId, { status });
    return json({ message: 'Appointment status updated.' });
  }

  const notesMatch = route.match(/^\/notes\/(\d+)$/);
  if (notesMatch && method === 'GET') {
    const rows = await env.DB.prepare(
      `SELECT n.*, u.full_name AS author_name FROM notes n
       JOIN users u ON u.id = n.author_id WHERE n.patient_id = ? ORDER BY n.created_at DESC`
    ).bind(notesMatch[1]).all();
    return json({ rows: rows.results });
  }

  if (notesMatch && method === 'POST') {
    const body = await readJson(request);
    if (!body) return error('A valid JSON request body is required.', 400);
    const content = String(body.content || '').trim();
    if (!content) return error('Note content is required.', 400);
    const result = await env.DB.prepare(
      'INSERT INTO notes (patient_id, author_id, content) VALUES (?, ?, ?)'
    ).bind(notesMatch[1], user.id, content).run();
    await audit(env.DB, user.id, 'create_note', 'note', result.meta.last_row_id, { patientId: notesMatch[1] });
    return json({ message: 'Patient note saved successfully.' }, 201);
  }

  if (route === '/users' && method === 'GET') {
    if (user.role !== 'admin') return error('Administrator access required.', 403);
    const rows = await env.DB.prepare(
      'SELECT id, full_name, username, role, status, created_at FROM users ORDER BY created_at DESC'
    ).all();
    return json({ rows: rows.results });
  }

  const approvalMatch = route.match(/^\/users\/(\d+)\/approve$/);
  if (approvalMatch && method === 'PATCH') {
    if (user.role !== 'admin') return error('Administrator access required.', 403);
    const userId = Number(approvalMatch[1]);
    await env.DB.prepare(
      `UPDATE users SET status = ?, role = ?, updated_at = datetime('now') WHERE id = ?`
    ).bind('approved', 'staff', userId).run();
    await audit(env.DB, user.id, 'approve_user', 'user', userId, { status: 'approved' });
    return json({ message: 'User approved successfully.' });
  }

  return error('Not found.', 404);
}

export async function onRequest({ request, env }) {
  try {
    return await handle(request, env);
  } catch (cause) {
    console.error('Cloudflare API request failed:', cause);
    return error('The request could not be completed.', 500);
  }
}
