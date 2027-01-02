import { cutExcerpt, cutPhrases, segmentVerse, splitWords } from '../segment-verse';
import type { Gloss, LessonChunk } from '../types';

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
  glosses: [] as Gloss[],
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

test('배울 표현이 아닌 단어는 뜻만 붙이고, 공백과 문장부호에는 붙이지 않는다', () => {
  const glosses = [{ koMeaning: '하나님', tokenStart: 3, tokenEnd: 3 }, { koMeaning: '~와', tokenStart: 7, tokenEnd: 7 }];
  const segments = segmentVerse({ ...verse, chunks: [chunk(8, 9), chunk(0, 2), chunk(4, 4), chunk(5, 6)], glosses });
  expect(segments.map((s) => s.text).join('')).toBe(verse.text);
  expect(segments.filter((s) => s.gloss).map((s) => [s.text, s.gloss!.koMeaning, s.chunk])).toEqual([
    ['God', '하나님', null], ['and', '~와', null],
  ]);
  expect(segments.filter((s) => !s.chunk && !s.gloss).map((s) => s.text.trim()).join('')).toBe(',.');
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
  expect(() => segmentVerse({ text: 'a b', tokens: ['a', 'c'], chunks: [], glosses: [] })).toThrow('"c"');
});

describe('구간 잘라 내기', () => {
  const cut = (text: string, tokens: string[], tokenStart: number, tokenEnd: number, chunks: LessonChunk[] = []) =>
    cutExcerpt({ text, tokens, chunks, glosses: [] }, { tokenStart, tokenEnd });

  test('범위를 적지 않으면 절 전체이고 원문과 같다', () => {
    expect(cutExcerpt({ ...verse, chunks: [] })).toMatchObject({
      before: '', text: verse.text, after: '', isPartial: false, tokens: verse.tokens,
    });
  });

  test('구간 안의 표현만 남기고 위치를 구간 기준으로 바꾼다', () => {
    const { text, tokens, chunks } = cut(verse.text, verse.tokens, 3, 6, [chunk(0, 2), chunk(5, 6), chunk(6, 7)]);
    expect(text).toBe('God created the heavens');
    expect(tokens).toEqual(['God', 'created', 'the', 'heavens']);
    expect(chunks).toMatchObject([{ lexemeId: 5, tokenStart: 2, tokenEnd: 3 }]);
  });

  test('구간의 앞뒤를 이으면 원문과 같다', () => {
    const { before, text, after, isPartial } = cut(verse.text, verse.tokens, 3, 6);
    expect([before, text, after]).toEqual(['In the beginning, ', 'God created the heavens', ' and the earth.']);
    expect(isPartial).toBe(true);
  });

  test('뒤에 붙은 문장부호는 포함하고, 다음 단어는 넣지 않는다', () => {
    const text = '“Ask, and it will be given—seek.” He said.';
    const tokens = ['Ask', 'and', 'it', 'will', 'be', 'given', 'seek', 'He', 'said'];
    expect(cut(text, tokens, 0, 5).text).toBe('“Ask, and it will be given');
    expect(cut(text, tokens, 0, 6).text).toBe('“Ask, and it will be given—seek.”');
  });
});

test('끊어 읽을 덩어리로 나누고, 이으면 원문과 같다', () => {
  const phrases = cutPhrases(verse, [
    { tokenStart: 0, tokenEnd: 2 }, { tokenStart: 3, tokenEnd: 4 }, { tokenStart: 5, tokenEnd: 9 },
  ]);
  expect(phrases).toEqual(['In the beginning, ', 'God created ', 'the heavens and the earth.']);
  expect(phrases.join('')).toBe(verse.text);
});

test('단어마다 나누고, 이으면 원문과 같다', () => {
  const text = '“Ask, and it will be given—seek.”';
  const pieces = splitWords({ text, tokens: ['Ask', 'and', 'it', 'will', 'be', 'given', 'seek'] });
  expect(pieces[0]).toEqual({ before: '“', word: 'Ask', after: ', ' });
  expect(pieces.map(({ before, word, after }) => before + word + after).join('')).toBe(text);
});
