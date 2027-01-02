import { findLexemeIdsAt, gradeTokens, type ChunkRange, type ErrorType, isTokenOf } from '../grading';

// 창세기 1:1
const VERSE = 'In the beginning God created the heavens and the earth'.split(' ');
const CHUNKS: ChunkRange[] = [
  { lexemeId: 1, tokenStart: 0, tokenEnd: 2 }, // In the beginning
  { lexemeId: 2, tokenStart: 4, tokenEnd: 4 }, // created
  { lexemeId: 3, tokenStart: 5, tokenEnd: 6 }, // the heavens
  { lexemeId: 4, tokenStart: 8, tokenEnd: 9 }, // the earth
];
const grade = (answer: string) => gradeTokens(VERSE, answer.split(' ').filter(Boolean));

test('같은 단어 "the"가 여러 번 나와도 텍스트가 같으면 정답이다', () => {
  // 블록 3개의 the를 어떤 순서로 골라도 답안 텍스트는 같다
  const blocks = VERSE.map((text, id) => ({ id, text }));
  const swapped = [...blocks];
  [swapped[1], swapped[8]] = [blocks[8]!, blocks[1]!];
  expect(swapped.map((block) => block.id)).not.toEqual(blocks.map((block) => block.id));
  expect(gradeTokens(VERSE, swapped.map((block) => block.text))).toEqual({
    isCorrect: true,
    wrongPositions: [],
    errorType: null,
  });
});

test('대소문자와 문장부호를 무시한다', () => {
  expect(grade('in the Beginning, god created the heavens and the earth.').isCorrect).toBe(true);
  expect(gradeTokens(["didn't"], ['didn’t']).isCorrect).toBe(true);
});

test.each<[string, string, number[], ErrorType, number[]]>([
  ['다른 단어', 'In the beginning God made the heavens and the earth', [4], 'wrong_word', [2]],
  ['다른 활용형', 'In the beginning God create the heavens and the earth', [4], 'inflection', [2]],
  ['앞 단어가 빠져도 뒤는 맞은 것으로 본다', 'the beginning God created the heavens and the earth', [0], 'wrong_word', [1]],
  ['마지막 단어가 빠짐', 'In the beginning God created the heavens and the', [9], 'wrong_word', [4]],
  ['두 표현을 맞바꿈', 'In the beginning God created the earth and the heavens', [6, 9], 'word_order', [3, 4]],
  ['청크에 없는 단어만 틀리면 복습할 표현이 없다', 'In the beginning created the heavens and the earth', [3], 'wrong_word', []],
  ['남는 단어만 있으면 틀린 위치가 없다', 'In the beginning God created the heavens and the earth world', [], 'wrong_word', []],
  ['빈 답', '', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 'wrong_word', [1, 2, 3, 4]],
])('오답: %s', (_name, answer, wrongPositions, errorType, lexemeIds) => {
  const result = grade(answer);
  expect(result).toEqual({ isCorrect: false, wrongPositions, errorType });
  expect(findLexemeIdsAt(result.wrongPositions, CHUNKS)).toEqual(lexemeIds);
});

test.each<[string, string, ErrorType]>([
  ['created', 'creates', 'inflection'],
  ['created', 'creating', 'inflection'],
  ['heavens', 'heaven', 'inflection'],
  ['carried', 'carry', 'inflection'],
  ['stopped', 'stop', 'inflection'],
  ['goes', 'go', 'inflection'],
  ['created', 'made', 'wrong_word'],
  ['thing', 'the', 'wrong_word'],
  ['seed', 'see', 'wrong_word'],
  ['went', 'go', 'wrong_word'], // 불규칙 변화는 구분하지 않는다
])('빈칸 정답 %s에 %s를 쓰면 %s', (expected, answer, errorType) => {
  expect(gradeTokens([expected], [answer]).errorType).toBe(errorType);
});

test('활용형과 다른 단어가 함께 틀리면 wrong_word', () => {
  expect(grade('In the beginning God create the sky and the earth').errorType).toBe('wrong_word');
});

test('표현 찾기는 표현의 어느 단어를 눌러도 정답이고, 밖이나 다른 표현이면 오답이다', () => {
  const chunks = [{ lexemeId: 1, tokenStart: 0, tokenEnd: 2 }, { lexemeId: 2, tokenStart: 4, tokenEnd: 4 }];
  expect([0, 1, 2, 3, 4].map((position) => isTokenOf(1, position, chunks))).toEqual([true, true, true, false, false]);
});
