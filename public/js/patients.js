const patientForm = document.getElementById('patientForm');
const patientSearch = document.getElementById('patientSearch');
const patientsTableBody = document.getElementById('patientsTableBody');
const prevPageButton = document.getElementById('prevPage');
const nextPageButton = document.getElementById('nextPage');

const state = { page: 1, limit: 10, sort: 'full_name', direction: 'asc', total: 0, search: '' };

function setPageMessage(message, kind = 'info') {
  const el = document.getElementById('pageMessage');
  if (!el) return;
  el.textContent = message;
  el.className = `alert alert-${kind}`;
}

async function loadPatients() {
  const params = new URLSearchParams({
    page: state.page,
    limit: state.limit,
    search: state.search,
    sort: state.sort,
    direction: state.direction,
  });

  const response = await fetch(`/api/patients?${params.toString()}`);
  const data = await response.json();
  if (!response.ok) {
    setPageMessage(data.message || 'Unable to load patients.', 'error');
    return;
  }

  state.total = data.total;
  if (!data.rows || data.rows.length === 0) {
    patientsTableBody.innerHTML = '<tr><td colspan="5" class="empty-state">No patients match the current search.</td></tr>';
    return;
  }

  patientsTableBody.innerHTML = data.rows.map((patient) => `
    <tr>
      <td>${patient.full_name}</td>
      <td>${patient.dob || '—'}</td>
      <td>${patient.phone || '—'}</td>
      <td>${patient.email || '—'}</td>
      <td>
        <div class="inline-actions">
          <a class="btn-secondary btn-small" href="/patient-details.html?id=${patient.id}">View</a>
        </div>
      </td>
    </tr>
  `).join('');
}

patientForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const payload = {
    fullName: document.getElementById('fullName').value.trim(),
    dob: document.getElementById('dob').value,
    phone: document.getElementById('phone').value.trim(),
    email: document.getElementById('email').value.trim(),
    address: document.getElementById('address').value.trim(),
    emergencyContact: document.getElementById('emergencyContact').value.trim(),
    adminNotes: document.getElementById('adminNotes').value.trim(),
  };

  if (!payload.fullName || !payload.dob || !payload.phone) {
    setPageMessage('Full name, date of birth, and phone number are required.', 'error');
    return;
  }

  const response = await fetch('/api/patients', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) {
    setPageMessage(data.message || 'Unable to register patient.', 'error');
    return;
  }
  setPageMessage(data.message || 'Patient registered successfully.', 'success');
  patientForm.reset();
  await loadPatients();
});

patientSearch.addEventListener('input', (event) => {
  state.search = event.target.value.trim();
  state.page = 1;
  loadPatients();
});

document.querySelectorAll('[data-sort]').forEach((button) => {
  button.addEventListener('click', () => {
    const nextSort = button.dataset.sort;
    if (state.sort === nextSort) {
      state.direction = state.direction === 'asc' ? 'desc' : 'asc';
    } else {
      state.sort = nextSort;
      state.direction = 'asc';
    }
    loadPatients();
  });
});

prevPageButton.addEventListener('click', () => {
  if (state.page > 1) {
    state.page -= 1;
    loadPatients();
  }
});

nextPageButton.addEventListener('click', () => {
  const totalPages = Math.ceil(state.total / state.limit) || 1;
  if (state.page < totalPages) {
    state.page += 1;
    loadPatients();
  }
});

(async () => {
  const user = await auth.loadCurrentUser();
  if (!user) return;
  auth.bindAuthUi();
  await loadPatients();
})();
