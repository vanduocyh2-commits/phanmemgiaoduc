import {test} from 'node:test';
import {teacherMonthlyTabStatistics,teacherMonthKey,teacherAssignmentDeliveryDate} from '../public/teacher-scope.mjs';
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

test('teacher dashboard uses local month-aware helpers without a stale module dependency', () => {
  assert.match(source, /function teacherMonthlyTabStatistics\(/,
    'dashboard badges must use the month-aware statistics function');
  assert.match(source, /function teacherMonthKey\(value\)\{/,
    'the month parser must be defined locally so a stale static module cannot block login');
  assert.doesNotMatch(source, /teacherMonthlyTabStatistics,teacherMonthKey as teacherMonthKeyValue/,
    'the dashboard must not require new exports from the separately cached module');
});

test('assignment month follows delivery timestamp only, not scheduled start or due date', () => {
  assert.equal(teacherAssignmentDeliveryDate({createdAt:'2026-11-30T12:00:00Z',start:'2026-12-01',end:'2026-12-31'}),'2026-11-30T12:00:00Z');
  assert.equal(teacherAssignmentDeliveryDate({assignedAt:'2026-12-02T10:00:00Z',createdAt:'2026-11-30T12:00:00Z'}),'2026-12-02T10:00:00Z');
  assert.equal(teacherAssignmentDeliveryDate({start:'2026-12-01',end:'2026-12-31'}),'');
  const classes=[{id:'a',students:[]}];
  const counts=teacherMonthlyTabStatistics({classes,exams:[],assignments:[
    {id:'delivered-november',classId:'a',createdAt:'2026-11-30T12:00:00Z',start:'2026-12-01',end:'2026-12-31'},
    {id:'delivered-december',classId:'a',assignedAt:'2026-12-02T10:00:00Z',createdAt:'2026-11-29T12:00:00Z'},
    {id:'unknown-delivery-date',classId:'a',start:'2026-12-03',end:'2026-12-30'}
  ],submissions:[],plans:[],reports:[]},'2026-12','a','');
  assert.equal(counts.assign,1);
});

test('teacher assignment list and progress use the same delivery timestamp helper', () => {
  assert.match(source,/teacherAssignableAssignments\(\)\.filter\(a=>isSelectedTeacherMonth\(teacherAssignmentDeliveryDate\(a\)\)\)/);
  assert.match(source,/isSelectedTeacherMonth\(teacherAssignmentDeliveryDate\(a\)\)/);
  assert.doesNotMatch(source,/isSelectedTeacherMonth\(a\.createdAt\|\|a\.start\|\|a\.end\)/);
});

test('monthly statistics use exam save month, assignment creation month and student submission month independently', () => {
  const classes=[{id:'a',name:'8A',students:[{id:'s1'}]},{id:'b',name:'9A',students:[{id:'s2'}]}];
  const result=teacherMonthlyTabStatistics({
    classes,
    exams:[{id:'exam-old-created-recently-saved',classId:'a',owner:'teacher',createdAt:'2026-11-20T10:00:00',updatedAt:'2026-12-02T10:00:00'}],
    assignments:[
      {id:'dec-delivery',classId:'a',createdAt:'2026-12-03T10:00:00',start:'2026-11-30',end:'2027-01-05'},
      {id:'nov-delivery',classId:'a',createdAt:'2026-11-28T10:00:00',start:'2026-12-01',end:'2026-12-31'}
    ],
    submissions:[{id:'nov-task-submitted-dec',assignmentId:'nov-delivery',classId:'a',submittedAt:'2026-12-04T10:00:00',status:'pending'}],
    plans:[],reports:[]
  },'2026-12','a','teacher');
  assert.equal(result.author,1,'an exam saved in December is counted in December even if first created in November');
  assert.equal(result.assign,1,'a December-created delivery is counted even when its scheduled start is in November');
  assert.equal(result.grade,1,'a December submission on a November delivery remains in December grading workload');
});

test('monthly statistics do not treat due dates as assignment creation dates and respect class scope', () => {
  const classes=[{id:'a',students:[]},{id:'b',students:[]}];
  const assignments=[
    {id:'old',classId:'a',createdAt:'2026-11-20',end:'2026-12-10'},
    {id:'other',classId:'b',createdAt:'2026-12-02'}
  ];
  const all=teacherMonthlyTabStatistics({classes,assignments,exams:[],submissions:[],plans:[],reports:[]},'2026-12','','');
  const one=teacherMonthlyTabStatistics({classes,assignments,exams:[],submissions:[],plans:[],reports:[]},'2026-12','a','');
  assert.equal(all.assign,1);
  assert.equal(one.assign,0);
});

test('month parser handles date-only, month-only and Vietnamese day-first values', () => {
  assert.equal(teacherMonthKey('2026-12-01'),'2026-12');
  assert.equal(teacherMonthKey('2026-12'),'2026-12');
  assert.equal(teacherMonthKey('04/12/2026'),'2026-12');
  assert.equal(teacherMonthKey('not-a-date'),'');
});
