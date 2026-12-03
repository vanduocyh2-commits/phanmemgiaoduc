import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('portal server tuition reminder imports exist in the deployed module', async () => {
  const reminders = await import('../tuition-reminders.mjs');
  const server = await readFile(new URL('../portal-server.mjs', import.meta.url), 'utf8');
  const match = server.match(/import\s*\{([^}]+)\}\s*from\s*['"]\.\/tuition-reminders\.mjs['"]/);

  assert.ok(match, 'portal-server.mjs must import the tuition reminder module');
  const importedNames = match[1]
    .split(',')
    .map((entry) => entry.trim().split(/\s+as\s+/)[0])
    .filter(Boolean);

  assert.ok(importedNames.length > 0, 'the tuition reminder import list must not be empty');
  for (const name of importedNames) {
    assert.equal(
      typeof reminders[name],
      'function',
      `tuition-reminders.mjs must export the function imported by portal-server.mjs: ${name}`,
    );
  }

  for (const name of [
    'sendTuitionReminders',
    'sendTuitionStatements',
    'setTuitionReminderSchedule',
    'processTuitionReminders',
    'createTuitionReminderRunner',
  ]) {
    assert.equal(typeof reminders[name], 'function', `missing required deployment export: ${name}`);
  }
});
