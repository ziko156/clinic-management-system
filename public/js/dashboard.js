const pageMessage = document.getElementById('pageMessage');
const agendaTableBody = document.getElementById('agendaTableBody');

function setPageMessage(message, kind = 'info') {
  if (!pageMessage) return;
  pageMessage.textContent = message;
  pageMessage.className = `alert alert-${kind}`;
}

async function loadDashboard() {
  try {
    const response = await fetch('/api/dashboard');
    const data = await response.json();
    if (!response.ok) {
      setPageMessage(data.message || 'Unable to load dashboard.', 'error');
      return;
    }

    document.getElementById('totalPatients').textContent = data.summary.totalPatients;
    document.getElementById('todaysAppointments').textContent = data.summary.todaysAppointments;
    document.getElementById('upcomingAppointments').textContent = data.summary.upcomingAppointments;
    document.getElementById('completedAppointments').textContent = data.summary.completedAppointments;
    document.getElementById('cancelledAppointments').textContent = data.summary.cancelledAppointments;

    if (!data.agenda || data.agenda.length === 0) {
      agendaTableBody.innerHTML = '<tr><td colspan="4" class="empty-state">No appointments are scheduled for today.</td></tr>';
      return;
    }

    agendaTableBody.innerHTML = data.agenda.map((row) => `
      <tr>
        <td>${row.patient_name}</td>
        <td>${row.appointment_time}</td>
        <td>${row.reason}</td>
        <td><span class="pill">${row.status}</span></td>
      </tr>
    `).join('');
  } catch (error) {
    setPageMessage('Unable to load dashboard data.', 'error');
  }
}

(async () => {
  const user = await auth.loadCurrentUser();
  if (!user) return;
  auth.bindAuthUi();
  setPageMessage('Loading dashboard...', 'info');
  await loadDashboard();
})();
