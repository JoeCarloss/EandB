import type { LessonSource, PathEntry, SourceTexts, Step, Verse } from './types.ts';
import { hasDuplicate, MIN_WRITE_DISTRACTORS } from './validate-steps.ts';
import { isCompletion, rangeOf } from './verse-range.ts';

/** 한 장의 레슨은 같은 번역본으로 첫 절부터 마지막 절까지 빈틈과 겹침 없이 이어져야 한다. */
function validateOrder(path: PathEntry, sources: LessonSource[], sourceTexts: SourceTexts): string[] {
  const { book, number, translation_id: translation } = path.chapter!;
  const errors: string[] = [];
  /** 다음 레슨이 시작해야 할 자리 */
  let verse = 1;
  let token = 0;
  for (const { lesson, verses } of sources) {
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

type CompletionWord = Extract<Step, { type: 'complete' }>['payload']['words'][number];

function checkWord({ verse_id: id, blank, distractors }: CompletionWord, verse: Verse | undefined): string[] {
  const answer = verse?.tokens[blank];
  return [
    ...(answer === undefined ? [`${id}: 빈칸 ${blank}이 절 안에 있지 않음`] : []),
    ...(distractors.length >= MIN_WRITE_DISTRACTORS
      ? []
      : [`${id}: 오답 단어가 ${distractors.length}개임 (${MIN_WRITE_DISTRACTORS}개 이상)`]),
    ...(hasDuplicate([answer ?? '', ...distractors]) ? [`${id}: 고르기에 나올 단어가 겹침`] : []),
  ];
}

/** 장의 마지막 레슨은 완독 레슨이고, 절마다 한 단어를 절의 순서대로 쓴다. */
function validateCompletion(path: PathEntry, sources: LessonSource[]): string[] {
  const completions = sources.filter(isCompletion);
  const last = sources.at(-1);
  if (completions.length !== 1 || completions[0] !== last) {
    return [`장 "${path.id}": 완독 레슨이 마지막에 하나 있어야 함 (현재 ${completions.length}개)`];
  }
  const verses = new Map(sources.flatMap((source) => source.verses).map((verse) => [verse.verse_id, verse]));
  const words = last.steps.flatMap((step) => (step.type === 'complete' ? step.payload.words : []));
  const expected = [...verses.keys()].join(', ');
  const actual = words.map((word) => word.verse_id).join(', ');
  return [
    ...(actual === expected ? [] : [`쓸 단어가 절마다 하나가 아님 (${expected}여야 함. 현재 ${actual})`]),
    ...words.flatMap((word) => checkWord(word, verses.get(word.verse_id))),
  ].map((message) => `${last.lesson.id}: ${message}`);
}

export const validateChapters = (sources: LessonSource[], paths: PathEntry[], sourceTexts: SourceTexts): string[] =>
  paths
    .filter((path) => path.chapter)
    .flatMap((path) => {
      const lessons = sources
        .filter((source) => source.lesson.path_id === path.id)
        .toSorted((a, b) => a.lesson.seq - b.lesson.seq);
      return [...validateOrder(path, lessons, sourceTexts), ...validateCompletion(path, lessons)];
    });
