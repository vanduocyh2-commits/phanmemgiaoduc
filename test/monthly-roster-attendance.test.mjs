import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');

test('admin roster calls the roster helper exported by TS', () => {
  const managed = html.slice(html.indexOf('function managedRosterRows'), html.indexOf('function refreshManagedRosterPeriodControls'));
  assert.match(managed, /TS\.teacherRosterActiveInMonth\(history,row\.s,month\)/);
  assert.match(managed, /TS\.teacherRosterActiveInMonth\(history,latest\.student,month\)/);
  const exports = html.slice(html.lastIndexOf('return {', html.indexOf('window.TS=TS')), html.indexOf('window.TS=TS'));
  assert.match(exports, /teacherRosterActiveInMonth,teacherRosterRowsForMonth/);
});

test('monthly attendance summary aggregates every session and keeps the latest duplicate', () => {
  const match = html.match(/function teacherAttendanceMonthSummary\(student,month\)\{[\s\S]*?\n        \}\n        function currentAttendanceRecord/);
  assert.ok(match, 'monthly summary helper must exist');
  const source = match[0].replace(/\n        function currentAttendanceRecord[\s\S]*$/, '');
  const summary = vm.runInNewContext('(' + source.replace(/^function teacherAttendanceMonthSummary/, 'function') + ')');
  const result = summary({ attendanceRecords: [
    { date: '2026-11-02', session: '1', status: 'Có mặt', updatedAt: '2026-11-02T10:00:00Z' },
    { date: '2026-11-02', session: '1', status: 'Vắng', updatedAt: '2026-11-02T11:00:00Z' },
    { date: '2026-11-05', session: '2', status: 'Muộn' },
    { date: '2026-11-08', session: '1', status: 'Vắng', makeup: true },
    { date: '2026-12-01', session: '1', status: 'Có mặt' }
  ] }, '2026-11');
  assert.deepEqual(JSON.parse(JSON.stringify(result)), {
    total: 3, present: 0, late: 1, makeup: 1, absent: 1, attended: 2,
    label: '2 đã học · 1 vắng · 1 muộn · 1 học bù'
  });
});

test('historical attendance is read-only and uses the same monthly roster for totals and saves', () => {
  assert.match(html, /teacherAttendanceMonthSummary\(s,\s*gradeStatsMonthValue\(\)\)/);
  assert.match(html, /function teacherAttendanceRosterForSelectedPeriod\(c\)[\s\S]*?selectedMonth !== currentMonth[\s\S]*?TS\.teacherRosterRowsForMonth\(c\)[\s\S]*?TS\.teacherAttendanceRosterRowsForDate\(c, attendanceDate\)/);
  assert.match(html, /window\.TS\?\.teacherRosterRowsForMonth\(c\)\?\.map\(row=>row\.s\)/);
  assert.match(html, /marks=roster\.map\(s=>\(\{sbd:s\.sbd,status:attendanceValue/);
  assert.match(html, /Tháng lịch sử chỉ xem, không thể lưu điểm danh/);
  assert.match(html, /Tháng lịch sử chỉ xem, không thể khóa hoặc mở khóa/);
  assert.match(html, /Tháng lịch sử chỉ xem, không thể xóa điểm danh/);
});
test('daily attendance roster excludes a withdrawn pupil after the effective leave date and restores them from the effective restore date', () => {
  assert.match(html, /function teacherRosterActiveOnDate\(history,student,date\)/);
  assert.match(html, /function teacherAttendanceRosterRowsForDate\(c,date\)/);
  assert.match(html, /teacherRosterActiveOnDate\(history,student,day\)/);
  assert.match(html, /teacherAttendanceRosterRowsForDate\(c, attendanceDate\)/);
  assert.match(html, /teacherAttendanceRosterRowsForDate\(c,\s*attendanceDate\)/);
  assert.match(html, /teacherRosterActiveOnDate,teacherAttendanceRosterRowsForDate/);
});

test('attendance table resolves the class selected in the roster before any stale grading class', () => {
  const renderStart = html.indexOf('function renderTeacher()');
  const renderEnd = html.indexOf('function addGrade()', renderStart);
  assert.ok(renderStart >= 0 && renderEnd > renderStart, 'teacher render function must exist');
  const render = html.slice(renderStart, renderEnd);
  assert.match(render, /const gradeClassSelect=\$\('ts-class'\)\|\|\$\('tch-class'\)/);
  assert.match(render, /renderTeacherAttendanceRows\(c,\s*teacherAttendanceRosterForSelectedPeriod\(c\)\)/);
});

test('teacher class selector declaration is not swallowed by a malformed escaped newline', () => {
  const renderStart = html.indexOf('function renderTeacher()');
  const renderEnd = html.indexOf('function addGrade()', renderStart);
  const render = html.slice(renderStart, renderEnd);
  assert.doesNotMatch(render, /\\n\s*const gradeClassSelect/);
  assert.match(render, /const gradeClassSelect=\$\('ts-class'\)\|\|\$\('tch-class'\);/);
});
test('teacher UI trusts the server-scoped class list instead of filtering legacy assignments by teacherId again', async () => {
  assert.match(html, /function managedTeacherClasses\(\)\{return state\.classes;\}/);
  assert.doesNotMatch(html, /function managedTeacherClasses\(\)\{if\(state\.sessionRole!==['"]teacher['"]\)return state\.classes;return state\.classes\.filter\(c=>c\.teacherId===activeAccount\?\.id\);\}/);
});

test('attendance renderer reads selected month through TS export, not IIFE-private lexical state', () => {
  const tsEnd = html.indexOf('window.TS=TS');
  const renderer = html.slice(html.indexOf('function gradeStatsMonthValue'), tsEnd);
  assert.match(renderer, /function gradeStatsMonthValue\(\)\{return window\.TS\?\.getGradeStatsMonth\?\.\(\)\|\|String\(attendanceDate\|\|localDateKey\(\)\)\.slice\(0,7\);\}/);
  assert.match(html, /return \{getGradeStatsMonth:\(\)=>gradeStatsMonth,/);
  const outside = html.slice(tsEnd);
  assert.doesNotMatch(outside, /\bgradeStatsMonth\b/);
  assert.match(outside, /gradeStatsMonthValue\(\)/);
});

test('teacher attendance renderer calls the roster helper through the TS module', () => {
  const renderStart = html.indexOf('function renderTeacher()');
  const renderEnd = html.indexOf('function addGrade()', renderStart);
  const render = html.slice(renderStart, renderEnd);
  assert.match(render, /renderTeacherAttendanceRows\(c,\s*teacherAttendanceRosterForSelectedPeriod\(c\)\)/);
  assert.doesNotMatch(render, /renderTeacherAttendanceRows\(c,\s*TS\.teacherAttendanceRosterRowsForDate/);
});

test('teacher roster panel explicitly renders attendance rows from the selected period roster after rebuilding the panel', () => {
  assert.match(html, /function renderTeacherAttendanceRows\(c, roster\)/);
  const helperStart = html.indexOf('function renderTeacherAttendanceRows(c, roster)');
  const helperEnd = html.indexOf('function renderTeacher()', helperStart);
  assert.ok(helperStart >= 0 && helperEnd > helperStart);
  const helper = html.slice(helperStart, helperEnd);
  assert.match(helper, /tbody\.innerHTML/);
  assert.match(helper, /attendanceSelector|attSel\(c, s\)/);
  const studentsStart = html.indexOf('function students(){const chosen=qsel');
  const studentsEnd = html.indexOf('function newClass()', studentsStart);
  const students = html.slice(studentsStart, studentsEnd);
  assert.match(students, /originalTeacherRender\(\);renderTeacherAttendanceRows\(c,teacherAttendanceRosterForSelectedPeriod\(c\)\)/);
});

test('teacher monthly roster starts from the admin month roster and adds only the teacher legacy fallback', () => {
  const start = html.indexOf('function teacherRosterRowsForMonth(c)');
  const end = html.indexOf('function teacherRosterActiveOnDate', start);
  assert.ok(start >= 0 && end > start, 'teacher monthly roster helper must exist');
  const helper = html.slice(start, end);
  assert.match(helper, /managedRosterRows\(month\)/);
  assert.match(helper, /row\.c\?\.id===c\.id/);
  assert.match(helper, /map\(\(\{s,_historical\}\)=>\(\{s,historical:!!_historical\}\)\)/);
  assert.match(helper, /if\(monthKey<'2026-10'\)return rows/);
  assert.match(helper, /enrolledAt:'2026-10-01'/);
});

test('teacher-only legacy roster assumes October 2026 when admission date is missing without changing admin roster logic', () => {
  const start = html.indexOf('function teacherRosterRowsForMonth(c)');
  const end = html.indexOf('function teacherRosterActiveOnDate', start);
  assert.ok(start >= 0 && end > start);
  const helper = html.slice(start, end);
  assert.match(helper, /managedRosterRows\(month\)/);
  assert.match(helper, /if\(monthKey<'2026-10'\)return rows/);
  assert.match(helper, /enrolledAt:'2026-10-01'/);
  assert.match(helper, /teacherRosterActiveInMonth\(history,assumed,month\)/);
  assert.match(helper, /teacherRosterEnrollmentDate\(student,history\)/);
  const adminStart = html.indexOf('function managedRosterRows(');
  const adminEnd = html.indexOf('function refreshManagedRosterPeriodControls', adminStart);
  const adminHelper = html.slice(adminStart, adminEnd);
  assert.doesNotMatch(adminHelper, /2026-10-01/);
});
