import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
const server = await readFile(new URL('../portal-server.mjs', import.meta.url), 'utf8');

test('portal browser sessions are stored per tab and attached to same-origin API requests', () => {
  assert.match(html, /var KEY = 'portal_tab_session_v1'/);
  assert.match(html, /sessionStorage\.getItem\(KEY\)/);
  assert.match(html, /sessionStorage\.setItem\(KEY, token\)/);
  assert.match(html, /url\.origin === window\.location\.origin/);
  assert.match(html, /url\.pathname\.indexOf\('\/api\/'\) === 0/);
  assert.match(html, /headers\.set\('Authorization', 'Bearer ' \+ token\)/);
  assert.match(html, /url\.pathname === '\/api\/logout'.*clearToken\(\)/s);
});

test('portal server authenticates requests from the bearer token, not a shared cookie', () => {
  assert.match(server, /function session\(req\)\{const authorization=String\(req\.headers\.authorization\|\|''\),raw=authorization\.startsWith\('Bearer '\)/);
  assert.doesNotMatch(server, /portal_session=/);
  assert.doesNotMatch(server, /Set-Cookie/);
});

test('password login and admission registration return signed tokens to the current tab', () => {
  assert.equal((server.match(/return send\(res,200,\{token,member:current,view:publicView\(/g) || []).length, 2);
});

test('logging out does not revoke another tab by clearing a shared cookie', () => {
  assert.match(server, /if\(p==='\/api\/logout'&&req\.method==='POST'\)\{return send\(res,200,\{ok:true\}\)\}/);
});
