import { hiddenPositions, recallRounds } from '../recall';

const tokens = 'In the beginning God created the heavens and the earth'.split(' ');
const chunks = [[0, 2], [4, 4], [5, 6], [8, 9]].map(([tokenStart, tokenEnd], index) => ({
  lexemeId: index + 1, tokenStart: tokenStart!, tokenEnd: tokenEnd!,
}));
const hidden = (round: number) => [...hiddenPositions(tokens, chunks, round)].sort((a, b) => a - b);

test('처음에는 핵심 표현마다 가장 긴 단어만 가린다', () => {
  expect(hidden(1).map((position) => tokens[position])).toEqual(['beginning', 'created', 'heavens', 'earth']);
});

test('두 번째는 남은 단어의 절반을 더 가리고, 마지막에는 모두 가린다', () => {
  expect(hidden(2)).toEqual([0, 2, 3, 4, 6, 7, 9]);
  expect(hidden(recallRounds(tokens.length))).toEqual(tokens.map((_, position) => position));
});

test('앞에서 가린 단어는 다음에도 가리고, 몇 번을 불러도 같다', () => {
  expect(hidden(2)).toEqual(expect.arrayContaining(hidden(1)));
  expect(hidden(3)).toEqual(expect.arrayContaining(hidden(2)));
  expect(hidden(2)).toEqual(hidden(2));
});

test('14단어를 넘는 절은 전부 가리는 세 번째를 하지 않는다', () => {
  expect([1, 14, 15, 37].map(recallRounds)).toEqual([3, 3, 2, 2]);
});

test('핵심 표현이 없어도 점점 더 가린다', () => {
  expect([1, 2, 3].map((round) => hiddenPositions(['a', 'b', 'c'], [], round).size)).toEqual([0, 2, 3]);
});
