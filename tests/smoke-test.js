const http = require('http');
const { spawn } = require('child_process');
const path = require('path');

const PORT = 3100;
const projectRoot = path.join(__dirname, '..');
const payload = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });

function request(route, options = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1',
      port: PORT,
      path: route,
      method: options.method || 'GET',
      headers: options.headers || {},
    }, (res) => {
      let raw = '';
      res.on('data', (chunk) => { raw += chunk; });
      res.on('end', () => {
        resolve({ status: res.statusCode, raw });
      });
    });

    req.on('error', reject);
    if (options.body) {
      req.write(options.body);
    }
    req.end();
  });
}

(async () => {
  const server = spawn(process.execPath, ['app.js'], {
    cwd: projectRoot,
    env: { ...process.env, PORT: String(PORT), NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let logs = '';
  server.stdout.on('data', (chunk) => { logs += chunk.toString(); });
  server.stderr.on('data', (chunk) => { logs += chunk.toString(); });

  await new Promise((resolve) => setTimeout(resolve, 1500));

  try {
    const health = await request('/health');
    if (health.status !== 200) {
      throw new Error('Health check failed');
    }

    const username = `testadmin${Date.now()}`;
    const register = await request('/api/auth/register', payload('POST', {
      fullName: 'Test Admin',
      username,
      password: 'StrongPass1!',
      confirmPassword: 'StrongPass1!'
    }));
    if (register.status !== 201) {
      throw new Error(`Registration failed: ${register.raw}`);
    }

    const login = await request('/api/auth/login', payload('POST', {
      username,
      password: 'StrongPass1!'
    }));
    if (login.status !== 403) {
      throw new Error(`Login should be pending approval: ${login.raw}`);
    }

    const dashboard = await request('/api/dashboard', { method: 'GET', headers: { Cookie: 'connect.sid=test' } });
    if (dashboard.status !== 401) {
      throw new Error('Unauthenticated access should be rejected');
    }

    console.log('Smoke test passed.');
  } catch (error) {
    console.error('Smoke test failed:', error.message);
    console.error(logs);
    process.exitCode = 1;
  } finally {
    server.kill();
  }
})();
