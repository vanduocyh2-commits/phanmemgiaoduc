import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');

function functionBody(start, end) {
  const from = html.indexOf(start);
  assert.notEqual(from, -1, `Missing source marker: ${start}`);
  const to = html.indexOf(end, from + start.length);
  assert.notEqual(to, -1, `Missing end marker: ${end}`);
  return html.slice(from, to);
}

test('login accepts only known portal roles and hides every other portal', () => {
  const enter = functionBody('function enter(role, name) {', 'function logoutCurrentAccount()');
  assert.match(enter, /const portalRoles = \['admin', 'teacher', 'student', 'parent'\]/);
  assert.match(enter, /if \(!portalRoles\.includes\(role\)\) return/);
  assert.match(enter, /portal\.classList\.toggle\('hidden', portalRole !== role\)/);
  assert.doesNotMatch(enter, /\$\('portal-' \+ role\)\.classList\.remove\('hidden'\)/);
});

test('refreshUI keeps visible portal synchronized with the authenticated role', () => {
  const refresh = functionBody('function refreshUI() {', 'function renderSelectors()');
  assert.match(refresh, /\['admin','teacher','student','parent'\]\.forEach\(role =>/);
  assert.match(refresh, /portal\.classList\.toggle\('hidden', !r \|\| role !== r\)/);
  assert.match(refresh, /if \(r === 'admin'\) renderAdminDashboard\(\); else if \(r === 'teacher'\) renderTeacher\(\)/);
});

test('teacher workspace can only mount for a teacher session', () => {
  assert.match(html, /function mount\(\)\{if\(state\.sessionRole!=='teacher'\)return;ensure\(\);/);
  assert.match(html, /function mountTeacherWorkspace\(\)\{\s*if\(state\.sessionRole!=='teacher'\)return;/);
});

test('leaving teacher session stops teacher tools without stopping student exam state on student login', () => {
  const enter = functionBody('function enter(role, name) {', 'function logoutCurrentAccount()');
  assert.match(enter, /previousRole === 'teacher' && role !== 'teacher'/);
  assert.match(enter, /if \(window\.TS\?\.stop\) window\.TS\.stop\(\)/);
  assert.doesNotMatch(enter, /if \(role !== 'teacher' && window\.TS\?\.stop\)/);
  assert.match(enter, /workspace\.removeAttribute\('srcdoc'\)/);
});
