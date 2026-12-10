/**
 * Resolve a teacher's class assignment for server-side data scoping.
 * Prefer the stable teacherId link. Legacy name/username matching is allowed
 * only when the class has no teacherId and exactly one teacher account matches.
 */
export function teacherOwnsClass(data, classRow, account) {
  if (!classRow || !account?.id || account.role !== 'teacher') return false;
  if (classRow.teacherId) return classRow.teacherId === account.id;

  const legacyName = String(classRow.teacher || '').trim().toLocaleLowerCase();
  if (!legacyName || legacyName === 'chưa phân công') return false;

  const matches = (data?.accounts || []).filter(candidate => {
    if (candidate?.role !== 'teacher') return false;
    const username = String(candidate.username || '').trim().toLocaleLowerCase();
    const name = String(candidate.name || '').trim().toLocaleLowerCase();
    return legacyName === username || legacyName === name;
  });
  return matches.length === 1 && matches[0].id === account.id;
}
