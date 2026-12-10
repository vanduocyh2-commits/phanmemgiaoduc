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
  assert.match(html, /teacherAttendanceMonthSummary\(s,gradeStatsMonth\)/);
  assert.match(html, /window\.TS\?\.teacherRosterRowsForMonth\(c\)\?\.map\(row=>row\.s\)/);
  assert.match(html, /marks=roster\.map\(s=>\(\{sbd:s\.sbd,status:attendanceValue/);
  assert.match(html, /Tháng lịch sử chỉ xem, không thể lưu điểm danh/);
  assert.match(html, /Tháng lịch sử chỉ xem, không thể khóa hoặc mở khóa/);
  assert.match(html, /Tháng lịch sử chỉ xem, không thể xóa điểm danh/);
});
test('attendance table resolves the class selected in the roster before any stale grading class', () => {
  const renderStart = html.indexOf('function renderTeacher()');
  const renderEnd = html.indexOf('function addGrade()', renderStart);
  assert.ok(renderStart >= 0 && renderEnd > renderStart, 'teacher render function must exist');
  const render = html.slice(renderStart, renderEnd);
  assert.match(render, /const gradeClassSelect=\$\('ts-class'\)\|\|\$\('tch-class'\)/);
  assert.match(render, /const attendanceRoster=TS.teacherRosterRowsForMonth\(c\)\.map\(row=>row\.s\)/);
});

test('teacher class selector declaration is not swallowed by a malformed escaped newline', () => {
  const renderStart = html.indexOf('function renderTeacher()');
  const renderEnd = html.indexOf('function addGrade()', renderStart);
  const render = html.slice(renderStart, renderEnd);
  assert.doesNotMatch(render, /\\n\s*const gradeClassSelect/);
  assert.match(render, /const gradeClassSelect=\$\('ts-class'\)\|\|\$\('tch-class'\);/);
});
test('teacher attendance renderer calls the roster helper through the TS module', () => {
  const renderStart = html.indexOf('function renderTeacher()');
  const renderEnd = html.indexOf('function addGrade()', renderStart);
  const render = html.slice(renderStart, renderEnd);
  assert.match(render, /TS\.teacherRosterRowsForMonth\(c\)\.map\(row=>row\.s\)/);
  assert.doesNotMatch(render, /(?<![.\w])teacherRosterRowsForMonth\(c\)/);
});
test('historical roster infers enrollment from saved attendance when enrollment date is absent', () => {
  const financeStart = html.indexOf('function financeDay(');
  const financeEnd = html.indexOf('function financeRows()', financeStart);
  const rosterStart = html.indexOf('function teacherRosterAttendanceRecords(');
  const rosterEnd = html.indexOf('function students(){', rosterStart);
  assert.ok(financeStart >= 0 && financeEnd > financeStart && rosterStart >= 0 && rosterEnd > rosterStart);
  const helpers = html.slice(financeStart, financeEnd) + html.slice(rosterStart, rosterEnd);
  const result = vm.runInNewContext(helpers + `
    const current = { sbd: 'A01', name: 'Current', attendanceRecords: [
      { date: '2026-10-06', session: '1', status: 'Có mặt' },
      { date: '2026-11-03', session: '1', status: 'Muộn' }
    ] };
    const archived = { classId: 'class-1', archivedAt: '2026-11-20', student: {
      sbd: 'A02', name: 'Archived', attendanceRecords: [
        { date: '2026-10-08', session: '1', status: 'Có mặt' }
      ]
    }};
    const history = [archived];
    JSON.stringify({
      inferred: teacherRosterEnrollmentDate(current, []),
      activeOctober: teacherRosterActiveInMonth([], current, 'Tháng 10/2026'),
      activeNovember: teacherRosterActiveInMonth([], current, 'Tháng 11/2026'),
      rows: (() => {
        globalThis.state = { archivedStudents: history };
        globalThis.selectedTeacherMonthLabel = () => 'Tháng 11/2026';
        globalThis.CUR = 'Tháng 12/2026';
        return teacherRosterRowsForMonth({ id: 'class-1', students: [current] }).map(row => ({
          sbd: row.s.sbd,
          dates: row.s.attendanceRecords.map(record => record.date)
        }));
      })()
    })
  `, { Date });
  const parsed = JSON.parse(result);
  assert.equal(parsed.inferred, '2026-10-06');
  assert.equal(parsed.activeOctober, true);
  assert.equal(parsed.activeNovember, true);
  assert.deepEqual(parsed.rows, [
    { sbd: 'A01', dates: ['2026-10-06', '2026-11-03'] },
    { sbd: 'A02', dates: ['2026-10-08'] }
  ]);
});

test('monthly roster merges archived attendance snapshots and keeps the latest saved session', () => {
  const start = html.indexOf('function teacherRosterAttendanceRecords(');
  const end = html.indexOf('function teacherRosterEnrollmentDate', start);
  const source = html.slice(start, end);
  const financeDay = value => { const raw = String(value || '').trim(); if (/^\\d{4}-\\d{2}-\\d{2}/.test(raw)) return raw.slice(0, 10); const match = raw.match(/^(\\d{1,2})[\\/.-](\\d{1,2})[\\/.-](\\d{4})$/); return match ? match[3] + '-' + String(match[2]).padStart(2, '0') + '-' + String(match[1]).padStart(2, '0') : ''; };\n  const merge = vm.runInNewContext(source + '; teacherRosterAttendanceRecords;', { Date, financeDay });
  const records = merge(
    { attendanceRecords: [{ date: '2026-11-04', session: '1', status: 'Có mặt', updatedAt: '2026-11-04T08:00:00Z' }] },
    [{ student: { attendanceRecords: [
      { date: '2026-11-04', session: '1', status: 'Vắng', updatedAt: '2026-11-04T09:00:00Z' },
      { date: '2026-11-05', session: '2', status: 'Muộn' }
    ] } }]
  );
  assert.equal(records.length, 2);
  assert.equal(records.find(record => record.date === '2026-11-04').status, 'Vắng');
});
