import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');

test('portal polling defers full UI refresh while staff are reading', () => {
  assert.match(html, /window\\.__portalPendingRefresh=true/);
  assert.match(html, /portalReadingActive=\\(\\)=>/);
  assert.match(html, /refreshPortalViewSafely=\\(\\)=>/);
  assert.match(html, /document\\.visibilityState==='hidden'/);
});

test('waiting admission list refresh is explicit instead of forced on every tab entry', () => {
  assert.doesNotMatch(html, /if\\(enrollmentWaitingOnly\\)refreshAdmissionsQueue\\(\\)/);
  assert.match(html, /id="enrollment-refresh" onclick="window\\.app\\.refreshAdmissionsQueue\\(\\)"/);
});
