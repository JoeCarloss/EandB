import { isSameSpelling, maskWord } from '../spelling';

test.each(['shepherd', 'Shepherd', 'SHEPHERD', ' shepherd '])('%p는 정답이다', (answer) => {
  expect(isSameSpelling('shepherd', answer)).toBe(true);
});

test.each([
  ['한 글자가 빠짐', 'shepherd', 'sheperd'],
  ['한 글자가 더 들어감', 'shepherd', 'sheppherd'],
  ['한 글자가 다름', 'shepherd', 'shepherb'],
  ['이웃한 글자가 바뀜', 'shepherd', 'shehperd'],
  ['활용형이 다름', 'leads', 'lead'],
  ['첫 글자만 씀', 'want', 'w'],
  ['비어 있음', 'want', ''],
  ['단어 사이를 띄움', 'though', 'tho ugh'],
])('%s: 오답이다', (_, expected, answer) => {
  expect(isSameSpelling(expected, answer)).toBe(false);
});

test('아포스트로피의 모양은 가리지 않는다', () => {
  expect(isSameSpelling("one's", 'one’s')).toBe(true);
  expect(isSameSpelling("one's", 'ones')).toBe(false);
});

test('첫 글자와 글자 수만 보여준다', () => {
  expect(maskWord('shepherd')).toBe('s_______');
  expect(maskWord('I')).toBe('I');
});
