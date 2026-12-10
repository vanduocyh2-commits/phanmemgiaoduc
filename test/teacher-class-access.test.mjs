import test from 'node:test';
import assert from 'node:assert/strict';
import { teacherOwnsClass } from '../teacher-class-access.mjs';

const teacherA = { id: 'teacher-a', username: 'gv.an', name: 'Nguyễn Văn An', role: 'teacher' };
const teacherB = { id: 'teacher-b', username: 'gv.binh', name: 'Trần Văn Bình', role: 'teacher' };

test('teacher receives a class linked by stable teacherId even in minimal session context', () => {
  const data = { accounts: [teacherA, teacherB] };
  assert.equal(teacherOwnsClass(data, { id: 'class-9a3', teacherId: teacherA.id, teacher: teacherA.name }, { id: teacherA.id }), true);
  assert.equal(teacherOwnsClass(data, { id: 'class-9a3', teacherId: teacherA.id, teacher: teacherA.name }, { id: teacherB.id }), false);
});

test('teacher receives a legacy class linked by unique teacher name or username', () => {
  const data = { accounts: [teacherA, teacherB] };
  assert.equal(teacherOwnsClass(data, { id: 'class-9a3', teacher: teacherA.name }, { id: teacherA.id }), true);
  assert.equal(teacherOwnsClass(data, { id: 'class-9a3', teacher: teacherA.username }, { id: teacherA.id }), true);
});

test('legacy matching does not expose a class when teacher names are ambiguous', () => {
  const duplicate = { ...teacherB, name: teacherA.name };
  const data = { accounts: [teacherA, duplicate] };
  assert.equal(teacherOwnsClass(data, { id: 'class-9a3', teacher: teacherA.name }, { id: teacherA.id }), false);
});

test('unassigned classes, conflicting stable links and missing account IDs remain inaccessible', () => {
  const data = { accounts: [teacherA, teacherB] };
  assert.equal(teacherOwnsClass(data, { id: 'class-9a3', teacher: 'Chưa phân công' }, { id: teacherA.id }), false);
  assert.equal(teacherOwnsClass(data, { id: 'class-9a3', teacherId: teacherB.id, teacher: teacherA.name }, { id: teacherA.id }), false);
  assert.equal(teacherOwnsClass(data, { id: 'class-9a3', teacher: teacherA.name }, {}), false);
});
