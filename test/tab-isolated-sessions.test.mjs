import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
const server = await readFile(new URL('../portal-server.mjs', import.meta.url), 'utf8');

test('portal browser sessions are stored per tab and attached to same-origin API requests', () => {
  assert.match(html, /var KEY = 'portal_tab_session_v1'/);
  assert.match(html, /sessionStorage\.getItem\(KEY\)/);
  assert.match(html, /sessionStorage\.setItem\(KEY, token\)/);
  assert.match(html, /url\.origin === window\.location\.origin/);
  assert.match(html, /url\.pathname\.indexOf\('\/api\/'\) === 0/);
  assert.match(html, /if \(!headers\.has\('Authorization'\)\) headers\.set\('Authorization', 'Bearer ' \+ token\)/);
  assert.match(html, /url\.pathname === '\/api\/logout'.*clearToken\(\)/s);
});

test('portal server authenticates requests from bearer tokens and preserves legacy cookie fallback', () => {
  assert.match(server, /function session\(req\)\{const hasAuthorization=Object\.prototype\.hasOwnProperty\.call\(req\.headers,'authorization'\)/);
  assert.match(server, /portal_session=\(\[\^;\]\+\)/);
  assert.match(server, /hasAuthorization\?\(authorization\.startsWith\('Bearer '\)/);
});

test('password login and admission registration return signed tokens to the current tab', () => {
  assert.equal((server.match(/return send\(res,200,\{token,member:current,view:publicView\(/g) || []).length, 2);
});

test('logging out clears only legacy cookie clients; tab tokens are cleared locally', () => {
  assert.match(server, /if\(p==='\/api\/logout'&&req\.method==='POST'\)\{res\.setHeader\('Set-Cookie'.*return send\(res,200,\{ok:true\}\)\}/);
});

test('portal fetch wrapper preserves explicit vault authorization while adding the tab token otherwise', async () => {
  const script = html.match(/<script>\s*([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script, 'tab-session bootstrap script should exist');
  const calls = [];
  const window = {
    location: { href: 'https://portal.test/', origin: 'https://portal.test' },
    sessionStorage: { getItem: () => 'tab-token', setItem() {}, removeItem() {} },
    fetch: async (_input, init) => {
      calls.push(init);
      return { ok: false };
    }
  };
  vm.runInNewContext(script, { window, URL, Request, Headers, sessionStorage: window.sessionStorage });
  await window.fetch('/api/files/answer', { headers: { Authorization: 'Bearer vault-token' } });
  await window.fetch('/api/state');
  assert.equal(calls[0].headers.get('Authorization'), 'Bearer vault-token');
  assert.equal(calls[1].headers.get('Authorization'), 'Bearer tab-token');
});
