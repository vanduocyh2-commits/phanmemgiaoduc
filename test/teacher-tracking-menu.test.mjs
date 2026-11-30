import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');

test('teacher learning and student tracking content stays hidden until its button is clicked', () => {
  assert.match(source, /let teacherTop='',scopeOwner=null;/,
    'the teacher portal must not select the learning/tracking section automatically on entry');
  assert.match(source, /onclick="TS\.selectTop\('learning'\)"/,
    'the Dạy học & Theo dõi học sinh button must remain available');
  assert.match(source, /#portal-teacher:not\(\.teacher-mode-learning\):not\(\.teacher-mode-tools\):not\(\.teacher-mode-library\):not\(\.teacher-mode-schedule\) \.ts-learning-content/,
    'learning and student-tracking content must be hidden until a top-level section is selected');
  assert.match(source, /function selectTop\(value\)\{if\(!\['learning','tools','library','schedule'\]\.includes\(value\)\)return;/,
    'clicking the learning/tracking button must still activate the section');
});

test('teacher-facing exam authoring labels no longer mention Azota', () => {
  assert.doesNotMatch(source, /Soạn đề theo ma trận \(Azota\)|Soạn đề theo cấu trúc Azota/,
    'visible teacher labels must not contain the Azota name');
  assert.match(source, /onclick="TS\.openAzotaComposer\(\)"/,
    'the matrix-composer action must remain connected');
  assert.match(source, /function openAzotaComposer\(\)/,
    'the composer implementation must remain available');
});

test('teacher dashboard badges follow the selected month and class scope', () => {
  assert.match(source, /function teacherMonthlyTabCounts\(\)\{/,
    'the teacher menu must calculate period-specific counts');
  assert.match(source, /teacherAssignments\(\)\.filter\(a=>inMonth\(a\.createdAt\|\|a\.start\|\|a\.end\)\)/,
    'assignment counts must use the selected month');
  assert.match(source, /teacherSubmissions\(\)\.filter\(s=>inMonth\(s\.submittedAt\|\|s\.gradedAt\)\)/,
    'submission counts must use the selected month');
  assert.match(source, /teacherMonthKey\(s\.submittedAt\|\|s\.gradedAt\)===month/,
    'graded and pending totals must not include submissions from other months');
  assert.match(source, /counts\.practice=monthAssignments\.filter\(a=>a\.lessonPractice\|\|a\.practiceSetId\|\|a\.sequenceId\|\|a\.dailySequenceId\)\.length/,
    'the practice badge must count practice assignments for the selected month');
  assert.match(source, /teacherMonthlyTabCounts\(\)\[k\]\?\?0/,
    'menu badges must use the month-specific counts');
  assert.match(source, /\},teacherScopeClassId,activeAccount\?\.username\);/,
    'the menu counts must preserve the selected class and teacher scope');
});
