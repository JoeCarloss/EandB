import type { LessonSource, PathEntry, SourceTexts } from './types.ts';
import { rangeOf } from './verse-range.ts';

/** 한 장의 레슨은 같은 번역본으로 첫 절부터 마지막 절까지 빈틈과 겹침 없이 이어져야 한다. */
function validateChapter(path: PathEntry, sources: LessonSource[], sourceTexts: SourceTexts): string[] {
  const { book, number, translation_id: translation } = path.chapter!;
  const errors: string[] = [];
  /** 다음 레슨이 시작해야 할 자리 */
  let verse = 1;
  let token = 0;
  for (const { lesson, verses } of sources.toSorted((a, b) => a.lesson.seq - b.lesson.seq)) {
    const current = verses[0];
    if (!current) continue; // 구절 수는 다른 검사가 알린다
    if (current.translation_id !== translation) {
      errors.push(`${lesson.id}: 영어 번역본이 장의 번역본 "${translation}"과 다름`);
    }
    const { token_start: start, token_end: end } = rangeOf(current);
    const expected = `${book}.${number}.${verse}`;
    if (current.verse_id !== expected || start !== token) {
      return [...errors, `${lesson.id}: ${current.verse_id}의 ${start}번 단어에서 시작함 (${expected}의 ${token}번이어야 함)`];
    }
    const isVerseDone = end === current.tokens.length - 1;
    token = isVerseDone ? 0 : end + 1;
    if (isVerseDone) verse += 1;
  }
  const next = `${book}.${number}.${verse}`;
  const isMissing = token > 0 || sourceTexts(translation, next) !== undefined;
  return isMissing ? [...errors, `장 "${path.id}": ${next}의 ${token}번 단어부터 배우는 레슨이 없음`] : errors;
}

export const validateChapters = (sources: LessonSource[], paths: PathEntry[], sourceTexts: SourceTexts): string[] =>
  paths
    .filter((path) => path.chapter)
    .flatMap((path) => validateChapter(path, sources.filter((source) => source.lesson.path_id === path.id), sourceTexts));
