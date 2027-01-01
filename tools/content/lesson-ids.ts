import type { LessonIdEntry } from './types.ts';

/**
 * 레슨 ID 대장을 검사한다. 사용자의 완료 기록이 이 ID를 참조하므로
 * 배포한 ID가 사라지거나 다른 레슨에 다시 쓰이면 안 된다.
 */
export function validateLessonIds(ledger: LessonIdEntry[], lessonIds: string[]): string[] {
  const current = new Set(lessonIds);
  const ids = ledger.map((entry) => entry.id);
  return [
    ...ids.filter((id, index) => ids.indexOf(id) !== index).map((id) => `레슨 ID 대장: "${id}"가 중복됨`),
    ...ledger
      .filter((entry) => !entry.deprecated && !current.has(entry.id))
      .map(({ id }) => `레슨 ID 대장: "${id}"가 레슨에 없음. 의도한 삭제라면 대장에 "deprecated": true를 표시`),
    ...ledger
      .filter((entry) => entry.deprecated && current.has(entry.id))
      .map(({ id }) => `레슨 ID 대장: 폐기한 "${id}"를 다시 쓸 수 없음`),
  ];
}

/** 대장에 없는 레슨을 뒤에 붙인다. 기존 항목은 그대로 둔다. */
export function addLessonIds(ledger: LessonIdEntry[], lessonIds: string[]): LessonIdEntry[] {
  const known = new Set(ledger.map((entry) => entry.id));
  return [...ledger, ...lessonIds.filter((id) => !known.has(id)).map((id) => ({ id }))];
}
