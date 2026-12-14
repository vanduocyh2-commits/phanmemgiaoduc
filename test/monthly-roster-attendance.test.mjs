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

test('historical attendance loads the selected saved session and remains editable and savable', () => {
  assert.match(html, /function currentAttendanceRecord\(s\)[\s\S]*?r\.date===attendanceDate&&String\(r\.session\|\|'1'\)===attendanceSession/);
  assert.match(html, /function attendanceValue\(c,s\)[\s\S]*?currentAttendanceRecord\(s\)\?\.status\|\|'Có mặt'/);
  assert.match(html, /function renderTeacherAttendanceRows\(c, roster\)[\s\S]*?attSel\(c, s\)[\s\S]*?absenceSelector\(c, s\)/);
  assert.doesNotMatch(html, /historical \? esc\(historicalStatus\) : attSel\(c, s\)/);
  assert.match(html, /function teacherAttendanceRosterForSelectedPeriod\(c\)[\s\S]*?TS\.teacherAttendanceRosterRowsForDate\(c, attendanceDate\)/);
  assert.doesNotMatch(html, /function teacherAttendanceRosterForSelectedPeriod\(c\)[\s\S]*?TS\.teacherRosterRowsForMonth\(c\)/);
  assert.match(html, /renderTeacherAttendanceRows\(c, teacherAttendanceRosterForSelectedPeriod\(c\)\)/);
  assert.match(html, /const roster=teacherAttendanceRosterForSelectedPeriod\(c\)/);
  assert.match(html, /function teacherRosterEnrollmentDate\(student,history=\[\]\)[\s\S]*?if\(current\)return current/);
  assert.match(html, /marks=roster\.map\(s=>\(\{sbd:s\.sbd,status:attendanceValue/);
  assert.doesNotMatch(html, /function setAttendance\(cid,sbd,status\)\{[^}]*gradeStatsMonthValue\(\)!==localDateKey\(\)\.slice\(0,7\)/);
  assert.doesNotMatch(html, /async function saveAttendance\(\)\{[^}]*Tháng lịch sử chỉ xem, không thể lưu điểm danh/);
  assert.match(html, /async function saveAttendance\(\)[\s\S]*?onlineRequest\('\/api\/attendance'/);
  assert.match(html, /async function updateAttendanceSummary|function updateAttendanceSummary\(c\)/);
  assert.match(html, /deleteButton\.disabled=historical\|\|attendanceSaving/);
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

test('teacher monthly roster reuses the exact admin month-scoped roster source', () => {
  const start = html.indexOf('function teacherRosterRowsForMonth(c)');
  const end = html.indexOf('function teacherRosterActiveOnDate', start);
  assert.ok(start >= 0 && end > start);
  const helper = html.slice(start, end);
  assert.match(helper, /const month=selectedTeacherMonthLabel\(\)/);
  assert.match(helper, /managedRosterRows\(month\)/);
  assert.match(helper, /row\.c\?\.id===c\.id/);
  assert.match(helper, /map\(\(\{s,historical,_historical,_archiveId\}\)=>\(\{s,historical:!!\(historical\|\|_historical\),_archiveId:_archiveId\|\|''\}\)\)/);
  assert.doesNotMatch(helper, /const current=c\.students/);
});

test('admin and teacher monthly rosters use the same October 2026 fallback for legacy profiles without admission dates', () => {
  const start = html.indexOf('function teacherRosterActiveInMonth(history,student,month)');
  const end = html.indexOf('function teacherRosterRowsForMonth(c)', start);
  assert.ok(start >= 0 && end > start);
  const helper = html.slice(start, end);
  assert.match(helper, /calendarMonthIndex\(month\)/);
  assert.match(helper, /calendarMonthIndex\('Tháng 10\/2026'\)/);
  assert.match(helper, /enrolledAt:enrolled\|\|'2026-10-01'/);
  assert.match(html, /function managedRosterRows\(month=managedRosterMonth\)[\s\S]*?TS\.teacherRosterActiveInMonth\(history,row\.s,month\)/);
  assert.match(html, /function teacherRosterRowsForMonth\(c\)[\s\S]*?managedRosterRows\(month\)/);
  assert.match(helper, /if\(!enrolled&&monthIndex!==null&&monthIndex<octoberStart\)return false/);
});


test('teacher students tab badge uses the same month-aware roster count as attendance', () => {
  assert.match(html, /function teacherMonthlyRosterCount\(\)[\s\S]*?teacherRosterRowsForMonth\(c\)\.length/);
  assert.match(html, /k==='students'\?teacherMonthlyRosterCount\(\):\(teacherMonthlyTabCounts\(\)\[k\]\?\?0\)/);
});

test('admin overview KPI uses the same month-aware finance roster as the tuition ledger', () => {
  const start = html.indexOf('function overviewData()');
  const end = html.indexOf('function overviewMoney', start);
  assert.ok(start >= 0 && end > start, 'overviewData helper must exist');
  const overview = html.slice(start, end);
  assert.match(overview, /roster=financeRosterRows\(overviewMonth\)\.filter\(\(\{c\}\)=>overviewClass==='ALL'\|\|c\.id===overviewClass\)/);\n  assert.match(overview, /classes=state\.classes\.filter\(c=>overviewClass==='ALL'\|\|c\.id===overviewClass\)/);\n  assert.match(overview, /students=roster\.map\(\(\{c,s\}\)=>\(\{c:classMap\.get\(c\.id\)\|\|c,s\}\)\)/);\n  assert.match(overview, /tuitionSummaryForRows\(students,overviewMonth\)/);\n  assert.doesNotMatch(overview, /managedRosterRows\(overviewMonth\)/);
  assert.match(overview, /classes=state\.classes[\s\S]*?students:roster\.filter\(row=>row\.c\.id===c\.id\)/);
  assert.match(html, /const classes=\[\.\.\.d\.classes\]\.sort\(\(a,b\)=>\(b\.students\|\|\[\]\)\.length-\(a\.students\|\|\[\]\)\.length\)/);
  assert.ok(html.includes('<h3>Học sinh theo lớp</h3><p>Sĩ số tháng ${esc(overviewMonth)}'));
  assert.doesNotMatch(overview, /students=classes\.flatMap\(c=>\(c\.students\|\|\[\]\)\.map\(s=>\(\{c,s\}\)\)\)/);
  assert.match(html, /function changeOverviewFilters\(\)[\s\S]*?renderOverviewDashboard\(\)/);
  assert.match(html, /function managedRosterRows\(month=managedRosterMonth\)[\s\S]*?TS\.teacherRosterActiveInMonth\(history,row\.s,month\)[\s\S]*?TS\.teacherRosterActiveInMonth\(history,latest\.student,month\)/);
});
