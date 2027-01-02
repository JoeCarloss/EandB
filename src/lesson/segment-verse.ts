import type { LessonChunk, LessonExcerpt, LessonVerse } from './types';

export interface VerseSegment {
  text: string;
  /** 누를 수 있는 표현이면 그 청크 */
  chunk: LessonChunk | null;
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

/**
 * 학습 구간을 원문 그대로 잘라 낸다. 구간 뒤에 붙은 문장부호는 포함한다.
 * 구간 밖의 표현은 문제에 나오지 않으므로 뺀다.
 */
export function cutExcerpt(verse: Pick<LessonVerse, 'text' | 'tokens' | 'chunks' | 'excerpt'>): LessonExcerpt {
  const { tokenStart, tokenEnd } = verse.excerpt;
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
    chunks: verse.chunks
      .filter((chunk) => chunk.tokenStart >= tokenStart && chunk.tokenEnd <= tokenEnd)
      .map((chunk) => ({
        ...chunk,
        tokenStart: chunk.tokenStart - tokenStart,
        tokenEnd: chunk.tokenEnd - tokenStart,
      })),
  };
}

/**
 * 본문을 표현과 나머지로 나눈다. 조각을 이으면 원문과 정확히 같다.
 * 토큰에는 문장부호가 없으므로 토큰을 이어 붙이지 않고 원문을 잘라 쓴다.
 */
export function segmentVerse(verse: Pick<LessonVerse, 'text' | 'tokens' | 'chunks'>): VerseSegment[] {
  const ranges = findRanges(verse);
  const segments: VerseSegment[] = [];
  let position = 0;
  const chunks = [...verse.chunks].sort((a, b) => a.tokenStart - b.tokenStart);
  for (const chunk of chunks) {
    const start = ranges[chunk.tokenStart]!.start;
    const end = ranges[chunk.tokenEnd]!.end;
    if (start < position) continue; // 앞 표현과 겹치면 앞의 것만 표시한다
    if (start > position) segments.push({ text: verse.text.slice(position, start), chunk: null });
    segments.push({ text: verse.text.slice(start, end), chunk });
    position = end;
  }
  if (position < verse.text.length) segments.push({ text: verse.text.slice(position), chunk: null });
  return segments;
}

/** 구간을 끊어 읽을 덩어리로 나눈다. 이으면 구간의 원문과 같다. */
export function cutPhrases(verse: LessonVerse, phrases: { tokenStart: number; tokenEnd: number }[]): string[] {
  const { text, tokens } = cutExcerpt(verse);
  const ranges = findRanges({ text, tokens });
  const starts = phrases.map((phrase, index) =>
    index === 0 ? 0 : ranges[phrase.tokenStart - verse.excerpt.tokenStart]!.start,
  );
  return starts.map((start, index) => text.slice(start, starts[index + 1]));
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
