const auth = {
  user: null,
  async loadCurrentUser() {
    try {
      const res = await fetch('/api/auth/me', { headers: { Accept: 'application/json' } });
      if (!res.ok) {
        if (window.location.pathname !== '/login.html' && window.location.pathname !== '/register.html') {
          window.location.href = '/login.html';
        }
        return null;
      }
      const data = await res.json();
      this.user = data.user;
      return data.user;
    } catch (error) {
      if (window.location.pathname !== '/login.html' && window.location.pathname !== '/register.html') {
        window.location.href = '/login.html';
      }
      return null;
    }
  },

  bindAuthUi() {
    const userBadge = document.getElementById('userBadge');
    if (userBadge && this.user) {
      userBadge.textContent = `${this.user.fullName} (${this.user.role})`;
    }

    const logoutButton = document.getElementById('logoutButton');
    if (logoutButton) {
      logoutButton.addEventListener('click', async () => {
        const response = await fetch('/api/auth/logout', { method: 'POST' });
        if (response.ok) {
          window.location.href = '/login.html';
        }
      });
    }

    const togglePassword = document.getElementById('togglePassword');
    if (togglePassword) {
      const passwordInput = document.getElementById('password');
      togglePassword.addEventListener('click', () => {
        const nextType = passwordInput.type === 'password' ? 'text' : 'password';
        passwordInput.type = nextType;
        togglePassword.textContent = nextType === 'password' ? 'Show' : 'Hide';
      });
    }
  },
};

async function setFormMessage(element, message, kind = 'info') {
  if (!element) return;
  element.textContent = message;
  element.className = `alert alert-${kind}`;
}

if (document.getElementById('loginForm')) {
  const loginForm = document.getElementById('loginForm');
  const formMessage = document.getElementById('formMessage');
  const loginButton = document.getElementById('loginButton');

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;

    if (!username || !password) {
      setFormMessage(formMessage, 'Both username and password are required.', 'error');
      return;
    }

    loginButton.disabled = true;
    setFormMessage(formMessage, 'Signing in...', 'info');

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await response.json();
      if (!response.ok) {
        setFormMessage(formMessage, data.message || 'Unable to sign in.', 'error');
        loginButton.disabled = false;
        return;
      }
      setFormMessage(formMessage, 'Signed in successfully.', 'success');
      window.location.href = '/dashboard.html';
    } catch (error) {
      setFormMessage(formMessage, 'Unable to sign in. Please try again.', 'error');
      loginButton.disabled = false;
    }
  });
}

if (document.getElementById('registerForm')) {
  const registerForm = document.getElementById('registerForm');
  const formMessage = document.getElementById('formMessage');

  registerForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const fullName = document.getElementById('fullName').value.trim();
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;
    const confirmPassword = document.getElementById('confirmPassword').value;

    if (!fullName || !username || !password || !confirmPassword) {
      setFormMessage(formMessage, 'Please complete all required fields.', 'error');
      return;
    }

    if (password.length < 8) {
      setFormMessage(formMessage, 'Password must be at least 8 characters long.', 'error');
      return;
    }

    if (password !== confirmPassword) {
      setFormMessage(formMessage, 'The confirmation password does not match.', 'error');
      return;
    }

    setFormMessage(formMessage, 'Creating your account...', 'info');

    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, username, password, confirmPassword }),
      });
      const data = await response.json();
      if (!response.ok) {
        setFormMessage(formMessage, data.message || 'Unable to create account.', 'error');
        return;
      }
      setFormMessage(formMessage, data.message, 'success');
      registerForm.reset();
    } catch (error) {
      setFormMessage(formMessage, 'Unable to create the account right now.', 'error');
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', async () => {
    const user = await auth.loadCurrentUser();
    auth.bindAuthUi();
    if (user && (window.location.pathname === '/login.html' || window.location.pathname === '/register.html')) {
      window.location.href = '/dashboard.html';
    }
  });
} else {
  (async () => {
    const user = await auth.loadCurrentUser();
    auth.bindAuthUi();
    if (user && (window.location.pathname === '/login.html' || window.location.pathname === '/register.html')) {
      window.location.href = '/dashboard.html';
    }
  })();
}
