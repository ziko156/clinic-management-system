async function loadAccount() {
  const user = await auth.loadCurrentUser();
  if (!user) return;
  auth.bindAuthUi();

  const container = document.getElementById('accountSummary');
  container.innerHTML = `
    <div class="grid grid-2">
      <div>
        <p><strong>Full name:</strong> ${user.fullName}</p>
        <p><strong>Username:</strong> ${user.username}</p>
      </div>
      <div>
        <p><strong>Role:</strong> ${user.role}</p>
        <p><strong>Status:</strong> ${user.status}</p>
      </div>
    </div>
    <ul class="info-list">
      <li>Use HTTPS in production and keep session secrets in environment variables.</li>
      <li>Logs and audit trails help ensure patient privacy and accountability.</li>
      <li>Only approved clinic staff should access patient records.</li>
    </ul>
  `;
}

loadAccount();
