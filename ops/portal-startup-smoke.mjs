import { startHostedPortal } from '../portal-server.mjs';

const env = {
  ...process.env,
  SESSION_SECRET: 'ci-hosted-startup-smoke-secret-0123456789abcdef',
  ADMIN_PASSWORD: 'CI-only-startup-smoke-password'
};
const portal = await startHostedPortal({ env, port: 0, host: '127.0.0.1', retryDelayMs: 500 });
let timeout;
try {
  const ready = await Promise.race([
    portal.ready,
    new Promise((_, reject) => {
      timeout = setTimeout(() => reject(new Error('Hosted portal did not become ready within 45 seconds')), 45_000);
    })
  ]);
  if (!ready) throw new Error('Hosted portal reported not-ready state');
  const address = portal.server.address();
  if (!address || typeof address === 'string') throw new Error('Hosted portal did not bind a TCP port');
  const response = await fetch('http://127.0.0.1:' + address.port + '/api/health');
  if (!response.ok) throw new Error('Health endpoint returned HTTP ' + response.status);
  const health = await response.json();
  if (JSON.stringify(health) !== JSON.stringify({ ok: true, mode: 'hosted', status: 'healthy' })) {
    throw new Error('Health endpoint returned an unexpected or sensitive payload');
  }
  console.log('HOSTED_PORTAL_STARTUP_SMOKE_SUCCESS');
} finally {
  clearTimeout(timeout);
  await portal.close();
}
