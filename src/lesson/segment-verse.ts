import type { LessonChunk, LessonVerse } from './types';

export interface VerseSegment {
  text: string;
  /** 누를 수 있는 표현이면 그 청크 */
  chunk: LessonChunk | null;
}

/**
 * 본문을 표현과 나머지로 나눈다. 조각을 이으면 원문과 정확히 같다.
 * 토큰에는 문장부호가 없으므로 토큰을 이어 붙이지 않고 원문을 잘라 쓴다.
 */
export function segmentVerse(verse: Pick<LessonVerse, 'text' | 'tokens' | 'chunks'>): VerseSegment[] {
  let searchFrom = 0;
  const ranges = verse.tokens.map((token) => {
    const start = verse.text.indexOf(token, searchFrom);
    if (start < 0) throw new Error(`본문에서 "${token}"을 찾을 수 없음`);
    searchFrom = start + token.length;
    return { start, end: searchFrom };
  });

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
