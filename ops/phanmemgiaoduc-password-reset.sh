#!/usr/bin/env bash
set -Eeuo pipefail
APP=/opt/phanmemgiaoduc
SERVICE=phanmemgiaoduc.service
[[ -n "${RESET_PASSWORD_STAFF:-}" && -n "${RESET_PASSWORD_STUDENT:-}" ]] || { echo "ERROR: reset credentials were not supplied" >&2; exit 2; }
[[ ${#RESET_PASSWORD_STAFF} -ge 12 && ${#RESET_PASSWORD_STUDENT} -ge 12 ]] || { echo "ERROR: temporary passwords are too short" >&2; exit 2; }
systemctl is-active --quiet "$SERVICE" || { echo "ERROR: portal service is not active; refusing password reset" >&2; exit 1; }
cd "$APP"
runuser -u centerapp -- /usr/bin/env RESET_PASSWORD_STAFF="$RESET_PASSWORD_STAFF" RESET_PASSWORD_STUDENT="$RESET_PASSWORD_STUDENT" /usr/bin/node --env-file="$APP/.env" --input-type=module <<'NODE'
import { Pool } from 'pg';
import { randomBytes, pbkdf2Sync, timingSafeEqual } from 'node:crypto';

const staffPassword = process.env.RESET_PASSWORD_STAFF;
const studentPassword = process.env.RESET_PASSWORD_STUDENT;
if (!process.env.DATABASE_URL) throw new Error('PostgreSQL connection is not configured; no changes made.');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
const makeHash = password => {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + pbkdf2Sync(password, salt, 120000, 32, 'sha256').toString('hex');
};
const matches = (password, hash) => {
  if (typeof hash !== 'string') return false;
  const parts = hash.split(':');
  if (parts.length !== 2 || !/^[a-f0-9]{32}$/i.test(parts[0]) || !/^[a-f0-9]{64}$/i.test(parts[1])) return false;
  const derived = pbkdf2Sync(password, parts[0], 120000, 32, 'sha256');
  return timingSafeEqual(derived, Buffer.from(parts[1], 'hex'));
};
const client = await pool.connect();
try {
  await client.query('BEGIN');
  const result = await client.query('SELECT data FROM portal_state WHERE id=1 FOR UPDATE');
  if (result.rowCount !== 1) throw new Error('Portal state row missing; no changes made.');
  const data = typeof result.rows[0].data === 'string' ? JSON.parse(result.rows[0].data) : result.rows[0].data;
  if (!data || !Array.isArray(data.accounts) || !Array.isArray(data.classes) || !data._auth || typeof data._auth !== 'object') {
    throw new Error('Portal state structure is unexpected; no changes made.');
  }
  const staff = data.accounts.filter(a => ['admin','superadmin','teacher'].includes(a.role));
  const students = data.classes.flatMap(c => (c.students || []).map(s => ({ classId: c.id, sbd: s.sbd })));
  if (!staff.length || !students.length) throw new Error('No staff or student accounts found; no changes made.');
  const targets = [];
  const seen = new Set();
  for (const a of staff) {
    const key = String(a.username || '').trim();
    if (!key || seen.has(key)) throw new Error('Staff username missing or duplicated; no changes made.');
    seen.add(key);
    targets.push({ key, password: staffPassword, group: 'staff' });
  }
  for (const s of students) {
    if (!s.classId || !s.sbd) throw new Error('Student account key incomplete; no changes made.');
    const key = 'student:' + s.classId + ':' + s.sbd;
    if (seen.has(key)) throw new Error('Student credential key duplicated; no changes made.');
    seen.add(key);
    targets.push({ key, password: studentPassword, group: 'student' });
  }
  const nextAuth = { ...data._auth };
  for (const target of targets) nextAuth[target.key] = makeHash(target.password);
  await client.query("UPDATE portal_state SET data=jsonb_set(data, '{_auth}', $1::jsonb, false) WHERE id=1", [JSON.stringify(nextAuth)]);
  await client.query('COMMIT');

  const check = await client.query('SELECT data FROM portal_state WHERE id=1');
  const after = typeof check.rows[0].data === 'string' ? JSON.parse(check.rows[0].data) : check.rows[0].data;
  for (const target of targets) {
    const expected = target.group === 'staff' ? staffPassword : studentPassword;
    if (!matches(expected, after._auth[target.key])) throw new Error('Post-write verification failed for a credential; contact support before testing.');
  }
  const beforeOther = { ...data }; delete beforeOther._auth;
  const afterOther = { ...after }; delete afterOther._auth;
  if (JSON.stringify(beforeOther) !== JSON.stringify(afterOther)) throw new Error('Unexpected non-password data difference detected.');
  console.log(JSON.stringify({
    result: 'PASSWORD_RESET_SUCCESS',
    staffAccounts: staff.length,
    studentAccounts: students.length,
    parentCredentialsChanged: 0,
    nonPasswordDataChanged: false,
    staffTemporaryPassword: staffPassword,
    studentTemporaryPassword: studentPassword
  }));
} catch (error) {
  try { await client.query('ROLLBACK'); } catch {}
  console.error('PASSWORD_RESET_FAILED: ' + String(error?.message || error).replace(/[\r\n]/g, ' ').slice(0, 300));
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
NODE
