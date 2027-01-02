import { buildGraph, type LexemeGraph } from './lexeme-graph.ts';
import type { Chunk, ContentMeta, LessonSource, Lexeme, PathEntry, SourceTexts, Verse } from './types.ts';
import { validateChapters } from './validate-chapters.ts';
import { validateSteps } from './validate-steps.ts';
import { chapterOf, isCompletion, rangeOf } from './verse-range.ts';

const VERSE_ID = /^[1-3]?[A-Za-z]+\.\d+\.\d+$/;
const LEMMA_KEYS = ['lemma', 'target_lemma'];
const ENGLISH = ['engbsb', 'engwebp'];
export const KOREAN = 'korrv';
const LEVELS = [1, 2, 3];
const MAX_PARTS = 3;
/** 한 번에 번역할 토막의 단어 수. 이보다 길면 블록을 배열하기 어렵다. */
const MAX_PART_TOKENS = 18;

/** 검사에 필요한, 레슨 밖의 자료 */
export interface Reference {
  meta: ContentMeta;
  paths: PathEntry[];
  sourceTexts: SourceTexts;
}

/** payload 안 어디에 있든 주어진 키의 문자열 값을 모두 모은다. */
function collectValues(value: unknown, keys: string[]): string[] {
  if (Array.isArray(value)) return value.flatMap((item) => collectValues(item, keys));
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, child]) =>
    keys.includes(key) && typeof child === 'string' ? [child] : collectValues(child, keys),
  );
}

/** 청크가 속한 구절. 구절이 1개인 레슨에서는 verse_id를 생략할 수 있다. */
export function findChunkVerse(source: LessonSource, chunk: LessonSource['chunks'][number]) {
  if (chunk.verse_id === undefined) {
    return source.verses.length === 1 ? source.verses[0] : undefined;
  }
  return source.verses.find((verse) => verse.verse_id === chunk.verse_id);
}

/** 문장부호를 뺀 단어. I'll, one's의 아포스트로피처럼 단어 안에 있는 것은 남긴다. */
export const tokenize = (text: string): string[] =>
  text
    .split(/[\s—–]+/)
    .map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter((word) => word !== '');

const isRange = (start: number, end: number, length: number) =>
  Number.isInteger(start) && Number.isInteger(end) && start >= 0 && start <= end && end < length;

/** 토막은 배우는 범위의 처음부터 끝까지 빈틈과 겹침 없이 이어져야 한다. */
function validateParts(verse: Verse): string[] {
  const { verse_id: id, tokens, parts = [] } = verse;
  const range = rangeOf(verse);
  if (!isRange(range.token_start, range.token_end, tokens.length)) {
    return [`${id}: 배우는 범위 ${range.token_start}~${range.token_end}가 잘못됨 (토큰 ${tokens.length}개)`];
  }
  if (parts.length < 1 || parts.length > MAX_PARTS) {
    return [`${id}: 토막이 ${parts.length}개임 (1~${MAX_PARTS}개여야 함)`];
  }
  const errors: string[] = [];
  let next = range.token_start;
  for (const [index, { token_start: start, token_end: end, excerpt_ko: ko }] of parts.entries()) {
    const label = `${id}: ${index + 1}번째 토막`;
    if (!isRange(start, end, tokens.length)) {
      return [`${label} ${start}~${end}가 잘못됨 (토큰 ${tokens.length}개)`];
    }
    if (start !== next) errors.push(`${label}이 앞과 이어지지 않음 (${next}부터여야 함)`);
    if (end - start + 1 > MAX_PART_TOKENS) {
      errors.push(`${label}이 ${end - start + 1}단어임 (${MAX_PART_TOKENS}단어 이하여야 함)`);
    }
    if (!ko?.trim()) errors.push(`${label}에 해석(excerpt_ko)이 없음`);
    next = end + 1;
  }
  if (next !== range.token_end + 1) errors.push(`${id}: 토막이 절의 끝 ${range.token_end}에 맞지 않음`);
  return errors;
}

/** 모든 단어를 눌러 뜻을 볼 수 있어야 한다. 한 단어의 뜻은 청크나 glosses 중 한쪽에만 적는다. */
function validateGlosses(verse: Verse, chunks: Chunk[]): string[] {
  const { verse_id: id, tokens, parts = [], glosses = [] } = verse;
  const range = rangeOf(verse);
  const errors: string[] = [];
  const covered = new Set<number>();
  const cover = (start: number, end: number) => {
    for (let index = start; index <= end; index++) covered.add(index);
  };
  for (const { token_start: start, token_end: end } of chunks) {
    if (isRange(start, end, tokens.length)) cover(start, end);
  }
  for (const { token_start: start, token_end: end, ko_meaning: meaning } of glosses) {
    if (!isRange(start, end, tokens.length)) {
      errors.push(`${id}: 단어 뜻의 범위 ${start}~${end}가 잘못됨 (토큰 ${tokens.length}개)`);
      continue;
    }
    const words = tokens.slice(start, end + 1);
    if (words.some((_, offset) => covered.has(start + offset))) {
      errors.push(`${id}: 단어 뜻 "${words.join(' ')}"이 다른 뜻이나 청크와 겹침`);
    }
    if (!parts.some((part) => start >= part.token_start && end <= part.token_end)) {
      errors.push(`${id}: 단어 뜻 "${words.join(' ')}"이 한 토막 안에 있지 않음`);
    }
    if (!meaning?.trim()) errors.push(`${id}: 단어 "${words.join(' ')}"의 뜻이 비어 있음`);
    cover(start, end);
  }
  const missing = tokens.flatMap((token, index) =>
    covered.has(index) || index < range.token_start || index > range.token_end ? [] : [`${token}(${index})`],
  );
  if (missing.length > 0) errors.push(`${id}: 뜻을 볼 수 없는 단어가 있음: ${missing.join(', ')}`);
  return errors;
}

/** 본문이 원본과 한 글자라도 다르면 배포할 수 없다. */
function validateVerse(verse: Verse, { meta, sourceTexts }: Reference): string[] {
  const { verse_id: id, translation_id: translation, tokens } = verse;
  const errors: string[] = [];
  if (!VERSE_ID.test(id)) errors.push(`구절 ID "${id}"가 "Gen.1.1" 형식이 아님`);
  if (!ENGLISH.includes(translation)) {
    errors.push(`${id}: 영어 번역본 "${translation}"을 쓸 수 없음 (${ENGLISH.join(', ')} 중 하나)`);
  }
  for (const [translationId, text] of [[translation, verse.text], [KOREAN, verse.krv]] as const) {
    if (!meta.translations.some((t) => t.id === translationId)) errors.push(`번역본 "${translationId}"가 meta.json에 없음`);
    const original = sourceTexts(translationId, id);
    if (original === undefined) errors.push(`${id}: ${translationId} 원본에 이 절이 없음`);
    else if (original !== text) errors.push(`${id}: ${translationId} 본문이 원본과 다름. 원본: "${original}"`);
  }
  if (tokens.join(' ') !== tokenize(verse.text).join(' ')) errors.push(`${id}: tokens가 본문의 단어와 다름`);
  return [...errors, ...validateParts(verse)];
}

function validateChunks(source: LessonSource): string[] {
  return source.chunks.flatMap((chunk) => {
    const verse = findChunkVerse(source, chunk);
    if (!verse) return [`청크 "${chunk.surface}"의 구절을 찾을 수 없음 (verse_id 확인)`];
    const { token_start: start, token_end: end } = chunk;
    if (!isRange(start, end, verse.tokens.length)) {
      return [`청크 "${chunk.surface}"의 토큰 범위 ${start}~${end}가 잘못됨 (토큰 ${verse.tokens.length}개)`];
    }
    const actual = verse.tokens.slice(start, end + 1).join(' ');
    const isInPart = verse.parts?.some((part) => start >= part.token_start && end <= part.token_end);
    return [
      ...(actual === chunk.surface ? [] : [`청크 "${chunk.surface}"가 해당 위치의 토큰 "${actual}"와 다름`]),
      ...(isInPart ? [] : [`청크 "${chunk.surface}"가 한 토막 안에 있지 않음`]),
    ];
  });
}

function validateLexeme(lexeme: Lexeme): string[] {
  return [
    ...(lexeme.lemma.includes('~') && !lexeme.speech_text
      ? [`표현 "${lexeme.lemma}"에 소리로 읽을 speech_text가 없음`]
      : []),
    ...(/[()（）]/.test(lexeme.ko_meaning ?? '')
      ? [`표현 "${lexeme.lemma}"의 뜻 "${lexeme.ko_meaning}"에 꼬리표가 있음. 쓰임새는 register로 적음`]
      : []),
  ];
}

/** transfer 표현은 일상에서 쓸 수 있고, SLM 없이 보여줄 예문이 있어야 한다. published인지는 승인 검사가 본다. */
function validateTransfer(source: LessonSource, all: LessonSource[], graph: LexemeGraph): string[] {
  return source.steps.flatMap((step) => {
    if (step.type !== 'transfer') return [];
    const lemma = step.payload.target_lemma;
    const hasExample = all.flatMap((s) => s.usage_examples).some((example) => example.lemma === lemma);
    return [
      ...(graph.lexemes.get(lemma)?.register === 'biblical' ? [`transfer 표현 "${lemma}"는 성경 전용(biblical)임`] : []),
      ...(hasExample ? [] : [`transfer 표현 "${lemma}"에 예문이 없음`]),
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

/** 완독 레슨에는 새로 배우는 것이 없다. 절마다 쓸 단어는 validate-chapters.ts가 앞 레슨과 함께 검사한다. */
function validateCompletion(source: LessonSource, isChapter: boolean): string[] {
  const { verses, lexemes, relations, chunks, usage_examples: examples, steps } = source;
  return [
    ...(isChapter ? [] : ['완독(complete) 단계는 장 레슨에만 쓸 수 있음']),
    ...(steps.length === 1 ? [] : ['완독 레슨의 단계는 complete 하나여야 함']),
    ...([verses, lexemes, relations, chunks, examples].every((items) => items.length === 0)
      ? []
      : ['완독 레슨에 구절이나 표현을 적음. 앞 레슨의 것을 쓰므로 비워 두어야 함']),
  ];
}

/** 레슨 하나를 검사한다. */
function validateLesson(
  source: LessonSource,
  all: LessonSource[],
  graph: LexemeGraph,
  reference: Reference,
): string[] {
  const { lesson } = source;
  const errors: string[] = [];
  if (!LEVELS.includes(lesson.level)) errors.push(`등급 ${lesson.level}이 1~3이 아님`);
  if (!reference.paths.some((path) => path.id === lesson.path_id)) {
    errors.push(`주제 "${lesson.path_id}"가 paths.json에 없음`);
  }
  const isChapter = chapterOf(source, reference.paths) !== undefined;
  if (isCompletion(source)) {
    return [...errors, ...validateCompletion(source, isChapter)].map((message) => `${lesson.id}: ${message}`);
  }
  // 레슨 하나는 절 하나를 배운다. 나눠 배우는 것은 장 레슨만 할 수 있다.
  if (source.verses.length !== 1) errors.push(`구절이 ${source.verses.length}개임 (1개여야 함)`);
  if (!isChapter && source.verses.some((verse) => verse.range)) errors.push('짧은 말씀 레슨은 절을 나눌 수 없음');
  for (const { text, level } of source.usage_examples) {
    if (level !== undefined && !LEVELS.includes(level)) errors.push(`예문 "${text}"의 등급 ${level}이 1~3이 아님`);
  }

  const lemmas = [
    ...source.relations.flatMap((relation) => [relation.from, relation.to]),
    ...source.chunks.map((chunk) => chunk.lemma),
    ...source.usage_examples.map((example) => example.lemma),
    ...collectValues(source.steps, LEMMA_KEYS),
  ];
  for (const lemma of new Set(lemmas)) {
    if (!graph.lexemes.has(lemma)) errors.push(`lemma "${lemma}"가 어느 레슨에도 정의되지 않음`);
  }
  const verseIds = new Set(source.verses.map((verse) => verse.verse_id));
  for (const id of new Set(collectValues(source.steps, ['verse_id']))) {
    if (!verseIds.has(id)) errors.push(`스텝이 레슨에 없는 구절 "${id}"를 참조함`);
  }

  errors.push(
    ...source.verses.flatMap((verse) => validateVerse(verse, reference)),
    ...validateChunks(source),
    ...source.verses.flatMap((verse) =>
      validateGlosses(verse, source.chunks.filter((chunk) => findChunkVerse(source, chunk) === verse)),
    ),
    ...source.lexemes.flatMap(validateLexeme),
    ...validateSteps(source, graph, isChapter),
    ...validateTransfer(source, all, graph),
    ...validateReviewCards(source, all),
  );
  return errors.map((message) => `${lesson.id}: ${message}`);
}

const findDuplicates = (items: string[]) => [...new Set(items.filter((item, i) => items.indexOf(item) !== i))];

/** 같은 표현이 여러 레슨에 나오면 내용이 같아야 한다. 다르면 어느 쪽이 맞는지 알 수 없다. */
function findConflicts(lexemes: Lexeme[]): string[] {
  const seen = new Map<string, string>();
  const conflicts = new Set<string>();
  for (const lexeme of lexemes) {
    const content = JSON.stringify(Object.entries(lexeme).sort());
    if ((seen.get(lexeme.lemma) ?? content) !== content) conflicts.add(lexeme.lemma);
    seen.set(lexeme.lemma, content);
  }
  return [...conflicts].map((lemma) => `표현 "${lemma}"의 내용이 레슨마다 다름`);
}

/** 모든 레슨을 검사해 오류 메시지를 돌려준다. 문제가 없으면 빈 배열. 승인은 approval.ts가 검사한다. */
export function validateLessons(sources: LessonSource[], reference: Reference): string[] {
  const graph = buildGraph(sources);
  return [
    ...findDuplicates(sources.map(({ lesson }) => lesson.id)).map((id) => `레슨 ID "${id}"가 중복됨`),
    ...findDuplicates(sources.map(({ lesson }) => `${lesson.path_id} ${lesson.seq}`)).map(
      (position) => `주제 안의 순서 "${position}"이 중복됨`,
    ),
    ...findConflicts(sources.flatMap((source) => source.lexemes)),
    ...sources.flatMap((source) => validateLesson(source, sources, graph, reference)),
    ...validateChapters(sources, reference.paths, reference.sourceTexts),
  ];
}
