import { sha256 } from './source-texts.ts';
import type { LessonSource } from './types.ts';

/** docs/SPEC.md 9절 검수 체크리스트의 판 번호 */
export const CHECKLIST_VERSION = 2;

/** 검수 기록을 뺀 레슨 내용의 해시. 줄바꿈이나 들여쓰기를 바꿔도 같다. */
export function contentHash(source: LessonSource): string {
  const { review: _review, ...content } = source;
  return sha256(JSON.stringify(content));
}

/** 배포해도 되는 레슨인지 검사한다. 개발용 빌드에서는 부르지 않는다. */
export function validateApproval(source: LessonSource): string[] {
  const { review, usage_examples: examples } = source;
  const hash = contentHash(source);
  const errors = examples
    .filter((example) => example.status !== 'published')
    .map((example) => `예문 "${example.text}"가 published가 아님`);
  if (!review?.ai?.reviewed_at) errors.push('AI 검수 기록이 없음');
  if (!review?.approval?.reviewer || !review.approval.approved_at) {
    errors.push(`최종 승인이 없음 (현재 내용의 해시 ${hash})`);
  } else if (review.content_sha256 !== hash) {
    errors.push(`승인한 뒤 내용이 바뀜 (현재 내용의 해시 ${hash})`);
  }
  if (review && review.checklist_version !== CHECKLIST_VERSION) {
    errors.push(`체크리스트 ${review.checklist_version}판으로 검수함 (현재 ${CHECKLIST_VERSION}판)`);
  }
  return errors.map((message) => `${source.lesson.id}: ${message}`);
}
