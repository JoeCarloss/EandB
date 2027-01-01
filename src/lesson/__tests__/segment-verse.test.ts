import { segmentVerse } from '../segment-verse';
import type { LessonChunk } from '../types';

const chunk = (tokenStart: number, tokenEnd: number): LessonChunk => ({
  lexemeId: tokenStart,
  lemma: '',
  koMeaning: '',
  noteKo: null,
  tokenStart,
  tokenEnd,
  isCore: true,
});
const verse = {
  text: 'In the beginning, God created the heavens and the earth.',
  tokens: 'In the beginning God created the heavens and the earth'.split(' '),
};

test('표현을 나누고, 이으면 원문과 같다', () => {
  const segments = segmentVerse({ ...verse, chunks: [chunk(8, 9), chunk(0, 2), chunk(5, 6)] });
  expect(segments.filter((s) => s.chunk).map((s) => s.text)).toEqual([
    'In the beginning',
    'the heavens',
    'the earth',
  ]);
  expect(segments.map((s) => s.text).join('')).toBe(verse.text);
});

test('문장부호를 사이에 둔 표현과 겹치는 표현도 원문을 지킨다', () => {
  const segments = segmentVerse({ ...verse, chunks: [chunk(2, 3), chunk(3, 4)] });
  expect(segments.map((s) => s.text)).toEqual([
    'In the ',
    'beginning, God',
    ' created the heavens and the earth.',
  ]);
});

test('본문에 없는 토큰이 있으면 실패한다', () => {
  expect(() => segmentVerse({ text: 'a b', tokens: ['a', 'c'], chunks: [] })).toThrow('"c"');
});
