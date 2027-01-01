import { findWrongLexemeIds, type ErrorType } from '../grading';
import { composeTranslation, gradeKorean } from '../korean-grading';

// 창세기 1:1
const BLOCKS = ['맨 처음에', '하나님께서', '하늘과', '땅을', '창조하셨다'];
const ORDERS = [[1, 0, 2, 3, 4], [2, 3, 1, 0, 4]];
const CHUNKS = [
  { lexemeId: 1, tokenStart: 0, tokenEnd: 0 },
  { lexemeId: 3, tokenStart: 2, tokenEnd: 2 },
  { lexemeId: 4, tokenStart: 3, tokenEnd: 3 },
  { lexemeId: 2, tokenStart: 4, tokenEnd: 4 },
];
const grade = (answer: string) => gradeKorean(BLOCKS, ORDERS, answer.split('/').filter(Boolean));

test.each([
  ['모범 어순', '맨 처음에/하나님께서/하늘과/땅을/창조하셨다'],
  ['허용한 다른 어순', '하나님께서/맨 처음에/하늘과/땅을/창조하셨다'],
  ['띄어쓰기와 문장부호가 다름', '맨처음에,/하나님께서/하늘과/땅을/창조하셨다.'],
])('정답: %s', (_name, answer) => {
  expect(grade(answer)).toEqual({ isCorrect: true, wrongPositions: [], errorType: null });
});

test.each<[string, string, number[], ErrorType, number[]]>([
  ['허용하지 않은 어순', '맨 처음에/하나님께서/땅을/하늘과/창조하셨다', [3], 'word_order', [4]],
  ['오답 블록', '맨 처음에/하나님께서/하늘과/바다를/창조하셨다', [3], 'wrong_word', [4]],
  ['다른 어순에서 하나만 틀리면 그 블록만 틀린 것으로 본다', '하늘과/땅을/하나님께서/맨 처음에/나누셨다', [4], 'wrong_word', [2]],
  ['블록이 빠짐', '맨 처음에/하나님께서/하늘과/땅을', [4], 'wrong_word', [2]],
  ['오답 블록을 더 넣으면 틀린 표현은 없다', '맨 처음에/하나님께서/하늘과/땅을/창조하셨다/바다를', [], 'wrong_word', []],
  ['표현이 아닌 블록만 틀림', '맨 처음에/하늘과/땅을/창조하셨다', [1], 'wrong_word', []],
])('오답: %s', (_name, answer, wrongPositions, errorType, lexemeIds) => {
  const result = grade(answer);
  expect(result).toEqual({ isCorrect: false, wrongPositions, errorType });
  expect(findWrongLexemeIds(result.wrongPositions, CHUNKS)).toEqual(lexemeIds);
});

test('내가 완성한 번역은 내 어순을 지키고 끝의 문장부호를 붙인다', () => {
  const model = '맨 처음에 하나님께서 하늘과 땅을 창조하셨다.';
  expect(composeTranslation(BLOCKS, model)).toBe(model);
  expect(composeTranslation(['하나님께서', '맨 처음에', '하늘과', '땅을', '창조하셨다'], model)).toBe(
    '하나님께서 맨 처음에 하늘과 땅을 창조하셨다.',
  );
});
