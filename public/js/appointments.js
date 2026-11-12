const appointmentForm = document.getElementById('appointmentForm');
const appointmentSearch = document.getElementById('appointmentSearch');
const appointmentStatusFilter = document.getElementById('appointmentStatusFilter');
const appointmentsTableBody = document.getElementById('appointmentsTableBody');
const patientSelect = document.getElementById('patientId');
const prevPageButton = document.getElementById('prevPage');
const nextPageButton = document.getElementById('nextPage');

const state = { page: 1, limit: 10, total: 0, search: '', status: 'all' };

function setPageMessage(message, kind = 'info') {
  const el = document.getElementById('pageMessage');
  if (!el) return;
  el.textContent = message;
  el.className = `alert alert-${kind}`;
}

async function loadPatientsForSelect() {
  const response = await fetch('/api/patients?limit=100&page=1');
  const data = await response.json();
  if (!response.ok) {
    return;
  }

  patientSelect.innerHTML = '<option value="">Select a patient</option>' + data.rows.map((patient) => `
    <option value="${patient.id}">${patient.full_name}</option>
  `).join('');
}

async function loadAppointments() {
  const params = new URLSearchParams({ page: state.page, limit: state.limit, search: state.search, status: state.status });
  const response = await fetch(`/api/appointments?${params.toString()}`);
  const data = await response.json();
  if (!response.ok) {
    setPageMessage(data.message || 'Unable to load appointments.', 'error');
    return;
  }

  state.total = data.total;
  if (!data.rows || data.rows.length === 0) {
    appointmentsTableBody.innerHTML = '<tr><td colspan="4" class="empty-state">No appointments found.</td></tr>';
    return;
  }

  appointmentsTableBody.innerHTML = data.rows.map((row) => `
    <tr>
      <td>${row.patient_name}</td>
      <td>${row.appointment_date} ${row.appointment_time}</td>
      <td><span class="pill">${row.status}</span></td>
      <td>
        <div class="inline-actions">
          <button type="button" class="btn-secondary btn-small" data-status="Completed" data-id="${row.id}">Complete</button>
          <button type="button" class="btn-secondary btn-small" data-status="Cancelled" data-id="${row.id}">Cancel</button>
        </div>
      </td>
    </tr>
  `).join('');

  document.querySelectorAll('[data-status]').forEach((button) => {
    button.addEventListener('click', async () => {
      const id = button.dataset.id;
      const status = button.dataset.status;
      const res = await fetch(`/api/appointments/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const result = await res.json();
      if (!res.ok) {
        setPageMessage(result.message || 'Unable to update appointment status.', 'error');
        return;
      }
      setPageMessage(result.message, 'success');
      await loadAppointments();
    });
  });
}

appointmentForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const formData = new FormData(appointmentForm);
  const payload = {
    patientId: Number(formData.get('patientId')),
    appointmentDate: formData.get('appointmentDate'),
    appointmentTime: formData.get('appointmentTime'),
    durationMinutes: Number(formData.get('durationMinutes')),
    clinicianName: formData.get('clinicianName'),
    reason: formData.get('reason'),
    status: formData.get('status'),
    comments: formData.get('comments'),
  };

  if (!payload.patientId || !payload.appointmentDate || !payload.appointmentTime || !payload.clinicianName || !payload.reason) {
    setPageMessage('Please complete all required appointment fields.', 'error');
    return;
  }

  const response = await fetch('/api/appointments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) {
    setPageMessage(data.message || 'Unable to save appointment.', 'error');
    return;
  }
  setPageMessage(data.message, 'success');
  appointmentForm.reset();
  await loadPatientsForSelect();
  await loadAppointments();
});

appointmentSearch.addEventListener('input', (event) => {
  state.search = event.target.value.trim();
  state.page = 1;
  loadAppointments();
});

appointmentStatusFilter.addEventListener('change', (event) => {
  state.status = event.target.value;
  state.page = 1;
  loadAppointments();
});

prevPageButton.addEventListener('click', () => {
  if (state.page > 1) {
    state.page -= 1;
    loadAppointments();
  }
});

nextPageButton.addEventListener('click', () => {
  const totalPages = Math.ceil(state.total / state.limit) || 1;
  if (state.page < totalPages) {
    state.page += 1;
    loadAppointments();
  }
});

(async () => {
  const user = await auth.loadCurrentUser();
  if (!user) return;
  auth.bindAuthUi();
  await loadPatientsForSelect();
  await loadAppointments();
})();
