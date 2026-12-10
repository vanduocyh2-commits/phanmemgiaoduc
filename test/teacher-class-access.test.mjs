import test from 'node:test';
import assert from 'node:assert/strict';
import { teacherOwnsClass } from '../teacher-class-access.mjs';

const teacherA = { id: 'teacher-a', username: 'gv.an', name: 'Nguyễn Văn An', role: 'teacher' };
const teacherB = { id: 'teacher-b', username: 'gv.binh', name: 'Trần Văn Bình', role: 'teacher' };

test('teacher receives a class linked by stable teacherId', () => {
  const data = { accounts: [teacherA, teacherB] };
  assert.equal(teacherOwnsClass(data, { id: 'class-9a3', teacherId: teacherA.id, teacher: teacherA.name }, teacherA), true);
  assert.equal(teacherOwnsClass(data, { id: 'class-9a3', teacherId: teacherA.id, teacher: teacherA.name }, teacherB), false);
});

test('teacher receives a legacy class linked by unique teacher name or username', () => {
  const data = { accounts: [teacherA, teacherB] };
  assert.equal(teacherOwnsClass(data, { id: 'class-9a3', teacher: teacherA.name }, teacherA), true);
  assert.equal(teacherOwnsClass(data, { id: 'class-9a3', teacher: teacherA.username }, teacherA), true);
});

test('legacy matching does not expose a class when teacher names are ambiguous', () => {
  const duplicate = { ...teacherB, name: teacherA.name };
  const data = { accounts: [teacherA, duplicate] };
  assert.equal(teacherOwnsClass(data, { id: 'class-9a3', teacher: teacherA.name }, teacherA), false);
});

test('unassigned classes and conflicting stable links remain inaccessible', () => {
  const data = { accounts: [teacherA, teacherB] };
  assert.equal(teacherOwnsClass(data, { id: 'class-9a3', teacher: 'Chưa phân công' }, teacherA), false);
  assert.equal(teacherOwnsClass(data, { id: 'class-9a3', teacherId: teacherB.id, teacher: teacherA.name }, teacherA), false);
  assert.equal(teacherOwnsClass(data, { id: 'class-9a3', teacher: teacherA.name }, { ...teacherA, role: 'admin' }), false);
});
