const usersTableBody = document.getElementById('usersTableBody');

function setPageMessage(message, kind = 'info') {
  const el = document.getElementById('pageMessage');
  if (!el) return;
  el.textContent = message;
  el.className = `alert alert-${kind}`;
}

async function loadUsers() {
  const response = await fetch('/api/users');
  const data = await response.json();
  if (!response.ok) {
    setPageMessage(data.message || 'Unable to load users.', 'error');
    return;
  }

  if (!data.rows || data.rows.length === 0) {
    usersTableBody.innerHTML = '<tr><td colspan="5" class="empty-state">No users found.</td></tr>';
    return;
  }

  usersTableBody.innerHTML = data.rows.map((user) => `
    <tr>
      <td>${user.full_name}</td>
      <td>${user.username}</td>
      <td>${user.role}</td>
      <td>${user.status}</td>
      <td>
        ${user.status === 'pending' ? `<button type="button" class="btn-primary btn-small" data-approve="${user.id}">Approve</button>` : '<span class="pill">Approved</span>'}
      </td>
    </tr>
  `).join('');

  document.querySelectorAll('[data-approve]').forEach((button) => {
    button.addEventListener('click', async () => {
      const id = button.dataset.approve;
      const response = await fetch(`/api/users/${id}/approve`, { method: 'PATCH' });
      const data = await response.json();
      if (!response.ok) {
        setPageMessage(data.message || 'Unable to approve user.', 'error');
        return;
      }
      setPageMessage(data.message, 'success');
      await loadUsers();
    });
  });
}

(async () => {
  const user = await auth.loadCurrentUser();
  if (!user) return;
  if (user.role !== 'admin') {
    setPageMessage('Administrator access is required to manage users.', 'error');
    return;
  }
  auth.bindAuthUi();
  await loadUsers();
})();
