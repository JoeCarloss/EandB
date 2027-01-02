import type { Gloss, LessonChunk, LessonExcerpt, LessonVerse, VerseRange } from './types';

export interface VerseSegment {
  text: string;
  /** 배울 표현이면 그 청크 */
  chunk: LessonChunk | null;
  /** 배울 표현이 아닌 단어의 뜻. 공백과 문장부호이면 둘 다 null */
  gloss: Gloss | null;
}

/** 토큰마다 원문에서의 위치. 토큰에는 문장부호가 없다. */
function findRanges({ text, tokens }: Pick<LessonVerse, 'text' | 'tokens'>) {
  let searchFrom = 0;
  return tokens.map((token) => {
    const start = text.indexOf(token, searchFrom);
    if (start < 0) throw new Error(`본문에서 "${token}"을 찾을 수 없음`);
    searchFrom = start + token.length;
    return { start, end: searchFrom };
  });
}

/** 범위 안에 있는 것만 남기고 위치를 범위의 처음부터 센다. */
const within = <T extends VerseRange>(items: T[], range: VerseRange): T[] =>
  items
    .filter((item) => item.tokenStart >= range.tokenStart && item.tokenEnd <= range.tokenEnd)
    .map((item) => ({
      ...item,
      tokenStart: item.tokenStart - range.tokenStart,
      tokenEnd: item.tokenEnd - range.tokenStart,
    }));

/** 범위를 원문 그대로 잘라 낸다. 범위를 적지 않으면 절 전체다. 뒤에 붙은 문장부호는 포함한다. */
export function cutExcerpt(
  verse: Pick<LessonVerse, 'text' | 'tokens' | 'chunks' | 'glosses'>,
  range: VerseRange = { tokenStart: 0, tokenEnd: verse.tokens.length - 1 },
): LessonExcerpt {
  const { tokenStart, tokenEnd } = range;
  const ranges = findRanges(verse);
  const start = tokenStart === 0 ? 0 : ranges[tokenStart]!.start;
  const rest = verse.text.slice(ranges[tokenEnd]!.end);
  const punctuation = /^[^\s\p{L}\p{N}—–]*/u.exec(rest)![0];
  const end = ranges[tokenEnd]!.end + punctuation.length;
  return {
    before: verse.text.slice(0, start),
    text: verse.text.slice(start, end),
    after: verse.text.slice(end),
    isPartial: tokenStart > 0 || tokenEnd < verse.tokens.length - 1,
    tokens: verse.tokens.slice(tokenStart, tokenEnd + 1),
    chunks: within(verse.chunks, range),
    glosses: within(verse.glosses, range),
  };
}

/**
 * 본문을 뜻이 있는 조각과 나머지로 나눈다. 조각을 이으면 원문과 정확히 같다.
 * 토큰에는 문장부호가 없으므로 토큰을 이어 붙이지 않고 원문을 잘라 쓴다.
 */
export function segmentVerse(
  verse: Pick<LessonVerse, 'text' | 'tokens' | 'chunks' | 'glosses'>,
): VerseSegment[] {
  const ranges = findRanges(verse);
  const segments: VerseSegment[] = [];
  let position = 0;
  const addPlain = (end: number) => {
    if (end > position) segments.push({ text: verse.text.slice(position, end), chunk: null, gloss: null });
  };
  const meanings = [
    ...verse.chunks.map((chunk) => ({ range: chunk, chunk, gloss: null })),
    ...verse.glosses.map((gloss) => ({ range: gloss, chunk: null, gloss })),
  ].sort((a, b) => a.range.tokenStart - b.range.tokenStart);
  for (const { range, chunk, gloss } of meanings) {
    const start = ranges[range.tokenStart]!.start;
    const end = ranges[range.tokenEnd]!.end;
    if (start < position) continue; // 앞 표현과 겹치면 앞의 것만 표시한다
    addPlain(start);
    segments.push({ text: verse.text.slice(start, end), chunk, gloss });
    position = end;
  }
  addPlain(verse.text.length);
  return segments;
}

/** 본문을 끊어 읽을 덩어리로 나눈다. 이으면 본문과 같다. 덩어리의 위치는 text의 처음부터 센다. */
export function cutPhrases(verse: Pick<LessonVerse, 'text' | 'tokens'>, phrases: VerseRange[]): string[] {
  const ranges = findRanges(verse);
  const starts = phrases.map((phrase, index) => (index === 0 ? 0 : ranges[phrase.tokenStart]!.start));
  return starts.map((start, index) => verse.text.slice(start, starts[index + 1]));
}

/** 단어 하나와 앞뒤의 문장부호. 모두 이으면 원문과 같다. */
export interface WordPiece {
  before: string;
  word: string;
  after: string;
}

export function splitWords(verse: Pick<LessonVerse, 'text' | 'tokens'>): WordPiece[] {
  const ranges = findRanges(verse);
  return ranges.map(({ start, end }, index) => ({
    before: index === 0 ? verse.text.slice(0, start) : '',
    word: verse.text.slice(start, end),
    after: verse.text.slice(end, ranges[index + 1]?.start),
  }));
}
