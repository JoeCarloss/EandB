import type { ContentMeta, LessonSource, Step } from './types.ts';

const VERSE_ID = /^[1-3]?[A-Za-z]+\.\d+\.\d+$/;
const LEMMA_KEYS = ['lemma', 'target_lemma'];

/** payload 안 어디에 있든 주어진 키의 문자열 값을 모두 모은다. */
function collectValues(value: unknown, keys: string[]): string[] {
  if (Array.isArray(value)) return value.flatMap((item) => collectValues(item, keys));
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, child]) =>
    keys.includes(key) && typeof child === 'string' ? [child] : collectValues(child, keys),
  );
}

function countWarmupCards(steps: Step[]): number {
  return steps
    .filter((step) => step.type === 'warmup')
    .reduce((sum, { payload }) => sum + (Array.isArray(payload.cards) ? payload.cards.length : 0), 0);
}

/** 청크가 속한 구절. 구절이 1개인 레슨에서는 verse_id를 생략할 수 있다. */
export function findChunkVerse(source: LessonSource, chunk: LessonSource['chunks'][number]) {
  if (chunk.verse_id === undefined) {
    return source.verses.length === 1 ? source.verses[0] : undefined;
  }
  return source.verses.find((verse) => verse.verse_id === chunk.verse_id);
}

/** transfer 표현은 일상에서 쓸 수 있고, SLM 없이 보여줄 검수된 예문이 있어야 한다. */
function validateTransfer(source: LessonSource, all: LessonSource[]): string[] {
  return source.steps
    .filter((step) => step.type === 'transfer')
    .flatMap(({ payload }) => {
      const lemma = payload.target_lemma;
      const lexeme = all.flatMap((s) => s.lexemes).find((item) => item.lemma === lemma);
      const hasExample = all
        .flatMap((s) => s.usage_examples)
        .some((example) => example.lemma === lemma && example.status === 'published');
      return [
        ...(lexeme?.register === 'biblical' ? [`transfer 표현 "${lemma}"는 성경 전용(biblical)임`] : []),
        ...(hasExample ? [] : [`transfer 표현 "${lemma}"에 published 예문이 없음`]),
      ];
    });
}

/** 학습 기록이 남는 표현은 모두 warmup 카드가 있어야 한다. 복습에서 그 카드를 다시 쓴다. */
function validateReviewCards(source: LessonSource, all: LessonSource[]): string[] {
  const warmupSteps = all.flatMap((s) => s.steps.filter((step) => step.type === 'warmup'));
  const withCard = new Set(collectValues(warmupSteps, ['lemma']));
  const quizzed = [
    ...source.chunks.filter((chunk) => chunk.is_core !== false).map((chunk) => chunk.lemma),
    ...collectValues(source.steps, ['target_lemma']),
  ];
  return [...new Set(quizzed)]
    .filter((lemma) => !withCard.has(lemma))
    .map((lemma) => `표현 "${lemma}"에 복습에 쓸 warmup 카드가 없음`);
}

/** 레슨 하나를 검사한다. */
function validateLesson(source: LessonSource, all: LessonSource[], meta: ContentMeta): string[] {
  const knownLemmas = new Set(all.flatMap((s) => s.lexemes.map((lexeme) => lexeme.lemma)));
  const errors: string[] = [];

  if (!meta.translations.some((t) => t.id === source.lesson.translation_id)) {
    errors.push(`번역본 "${source.lesson.translation_id}"가 meta.json에 없음`);
  }

  const verseIds = new Set(source.verses.map((verse) => verse.verse_id));
  for (const id of verseIds) {
    if (!VERSE_ID.test(id)) errors.push(`구절 ID "${id}"가 "Gen.1.1" 형식이 아님`);
  }

  for (const chunk of source.chunks) {
    const verse = findChunkVerse(source, chunk);
    if (!verse) {
      errors.push(`청크 "${chunk.surface}"의 구절을 찾을 수 없음 (verse_id 확인)`);
      continue;
    }
    const { token_start: start, token_end: end } = chunk;
    const inRange =
      Number.isInteger(start) &&
      Number.isInteger(end) &&
      start >= 0 &&
      start <= end &&
      end < verse.tokens.length;
    if (!inRange) {
      errors.push(
        `청크 "${chunk.surface}"의 토큰 범위 ${start}~${end}가 잘못됨 (토큰 ${verse.tokens.length}개)`,
      );
      continue;
    }
    const actual = verse.tokens.slice(start, end + 1).join(' ');
    if (actual !== chunk.surface) {
      errors.push(`청크 "${chunk.surface}"가 해당 위치의 토큰 "${actual}"와 다름`);
    }
  }

  const references = [
    ...source.relations.flatMap((relation) => [relation.from, relation.to]),
    ...source.chunks.map((chunk) => chunk.lemma),
    ...source.usage_examples.map((example) => example.lemma),
    ...collectValues(source.steps, LEMMA_KEYS),
  ];
  for (const lemma of new Set(references)) {
    if (!knownLemmas.has(lemma)) errors.push(`lemma "${lemma}"가 어느 레슨에도 정의되지 않음`);
  }
  for (const id of new Set(collectValues(source.steps, ['verse_id']))) {
    if (!verseIds.has(id)) errors.push(`스텝이 레슨에 없는 구절 "${id}"를 참조함`);
  }

  const cards = countWarmupCards(source.steps);
  if (cards < 3 || cards > 5) errors.push(`warmup 카드가 ${cards}개임 (3~5개여야 함)`);

  errors.push(...validateTransfer(source, all), ...validateReviewCards(source, all));

  return errors.map((message) => `${source.lesson.id}: ${message}`);
}

/** 같은 항목이 여러 레슨에 나오면 내용이 같아야 한다. 다르면 어느 쪽이 맞는지 알 수 없다. */
function findConflicts<T>(label: string, items: T[], keyOf: (item: T) => string): string[] {
  const seen = new Map<string, string>();
  const conflicts = new Set<string>();
  for (const item of items) {
    const key = keyOf(item);
    const content = JSON.stringify(Object.entries(item as object).sort());
    if ((seen.get(key) ?? content) !== content) conflicts.add(key);
    seen.set(key, content);
  }
  return [...conflicts].map((key) => `${label} "${key}"의 내용이 레슨마다 다름`);
}

/** 모든 레슨을 검사해 오류 메시지를 돌려준다. 문제가 없으면 빈 배열. */
export function validateLessons(sources: LessonSource[], meta: ContentMeta): string[] {
  const lexemes = sources.flatMap((source) => source.lexemes);
  const lessonIds = sources.map((source) => source.lesson.id);
  return [
    ...lessonIds
      .filter((id, index) => lessonIds.indexOf(id) !== index)
      .map((id) => `레슨 ID "${id}"가 중복됨`),
    ...findConflicts('표현', lexemes, (lexeme) => lexeme.lemma),
    ...findConflicts(
      '구절',
      sources.flatMap((s) => s.verses.map((v) => ({ ...v, translation_id: s.lesson.translation_id }))),
      (verse) => `${verse.verse_id} (${verse.translation_id})`,
    ),
    ...sources.flatMap((source) => validateLesson(source, sources, meta)),
  ];
}
