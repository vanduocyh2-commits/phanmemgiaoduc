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
  if (health.ok !== true || health.mode !== 'hosted') throw new Error('Health endpoint returned an unexpected payload');
  const homepage = await fetch('http://127.0.0.1:' + address.port + '/');
  if (!homepage.ok) throw new Error('Homepage returned HTTP ' + homepage.status);
  const html = await homepage.text();
  for (const asset of ['/ai-question-extraction-ui.js', '/tuition-published-report-ui.js']) {
    if (!html.includes(asset)) throw new Error('Homepage does not reference ' + asset);
    const script = await fetch('http://127.0.0.1:' + address.port + asset);
    if (!script.ok) throw new Error(asset + ' returned HTTP ' + script.status);
    if (!(script.headers.get('content-type') || '').includes('javascript')) throw new Error(asset + ' returned an invalid Content-Type');
    const body = await script.text();
    if (!body || body.trimStart().startsWith('{')) throw new Error(asset + ' returned an error payload instead of JavaScript');
  }
  console.log('HOSTED_PORTAL_STATIC_ASSETS_SMOKE_SUCCESS');
  console.log('HOSTED_PORTAL_STARTUP_SMOKE_SUCCESS');
} finally {
  clearTimeout(timeout);
  await portal.close();
}
