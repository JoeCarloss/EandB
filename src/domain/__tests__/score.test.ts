import { lessonScore } from '../score';
import { shuffle } from '../shuffle';

test.each([
  [[true, true, true], 100],
  [[true, true, false], 67],
  [[false], 0],
  [[], 100],
])('점수 %j → %i', (results, expected) => {
  expect(lessonScore(results)).toBe(expected);
});

test('섞어도 항목은 같고 원본은 바뀌지 않는다', () => {
  const items = ['a', 'b', 'c', 'd'];
  const shuffled = shuffle(items, () => 0);
  expect(shuffled).toEqual(['b', 'c', 'd', 'a']);
  expect(items).toEqual(['a', 'b', 'c', 'd']);
});
