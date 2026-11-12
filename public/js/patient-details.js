const patientSummary = document.getElementById('patientSummary');
const notesList = document.getElementById('notesList');
const noteForm = document.getElementById('noteForm');
const noteContent = document.getElementById('noteContent');

function setPageMessage(message, kind = 'info') {
  const el = document.getElementById('pageMessage');
  if (!el) return;
  el.textContent = message;
  el.className = `alert alert-${kind}`;
}

function getPatientId() {
  const params = new URLSearchParams(window.location.search);
  return params.get('id');
}

async function loadPatient() {
  const patientId = getPatientId();
  if (!patientId) {
    patientSummary.innerHTML = '<p class="empty-state">No patient selected.</p>';
    return;
  }

  const response = await fetch(`/api/patients/${patientId}`);
  const data = await response.json();
  if (!response.ok) {
    setPageMessage(data.message || 'Unable to load patient details.', 'error');
    return;
  }

  const patient = data.patient;
  patientSummary.innerHTML = `
    <div class="grid grid-2">
      <div>
        <p><strong>Name:</strong> ${patient.full_name}</p>
        <p><strong>Date of birth:</strong> ${patient.dob || '—'}</p>
        <p><strong>Phone:</strong> ${patient.phone || '—'}</p>
        <p><strong>Email:</strong> ${patient.email || '—'}</p>
      </div>
      <div>
        <p><strong>Address:</strong> ${patient.address || '—'}</p>
        <p><strong>Emergency contact:</strong> ${patient.emergency_contact || '—'}</p>
        <p><strong>Administrative notes:</strong> ${patient.admin_notes || '—'}</p>
      </div>
    </div>
  `;

  const notes = data.notes || [];
  if (!notes.length) {
    notesList.innerHTML = '<div class="empty-state">No clinical notes have been recorded yet.</div>';
    return;
  }

  notesList.innerHTML = notes.map((note) => `
    <article class="panel card" style="padding: 1rem; margin-bottom: 0.75rem;">
      <strong>${note.author_name}</strong>
      <div style="color: var(--muted); font-size: 0.85rem; margin-bottom: 0.5rem;">${new Date(note.created_at).toLocaleString()}</div>
      <p>${note.content}</p>
    </article>
  `).join('');
}

noteForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const patientId = getPatientId();
  const content = noteContent.value.trim();
  if (!patientId || !content) {
    setPageMessage('Please add note content before saving.', 'error');
    return;
  }

  const response = await fetch(`/api/notes/${patientId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content }),
  });
  const data = await response.json();
  if (!response.ok) {
    setPageMessage(data.message || 'Unable to save note.', 'error');
    return;
  }

  setPageMessage(data.message, 'success');
  noteContent.value = '';
  await loadPatient();
});

(async () => {
  const user = await auth.loadCurrentUser();
  if (!user) return;
  auth.bindAuthUi();
  await loadPatient();
})();
