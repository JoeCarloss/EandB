import {
  applyLessonAnswer,
  applyReviewAnswer,
  claimKnown,
  isDue, relearn,
  type Box,
  type LexemeState,
} from '../srs';

const TODAY = '2027-01-10';
const TOMORROW = '2027-01-11';
const state = (overrides: Partial<LexemeState> = {}): LexemeState => ({
  status: 'learning',
  box: 1,
  dueDate: TODAY,
  correctCount: 0,
  wrongCount: 0,
  ...overrides,
});

describe('레슨', () => {
  test.each([true, false])('처음 배운 표현은 박스 1, 다음 날 복습 (정답: %s)', (isCorrect) => {
    expect(applyLessonAnswer(undefined, isCorrect, TODAY)).toEqual(
      state({ dueDate: TOMORROW, correctCount: isCorrect ? 1 : 0, wrongCount: isCorrect ? 0 : 1 }),
    );
  });

  test('맞혀도 박스와 만기일은 그대로다', () => {
    const before = state({ box: 3, dueDate: '2027-01-14' });
    expect(applyLessonAnswer(before, true, TODAY)).toEqual({ ...before, correctCount: 1 });
  });

  test.each(['learning', 'known_claimed', 'mastered'] as const)(
    '%s 표현을 틀리면 learning 박스 1, 다음 날 복습',
    (status) => {
      expect(applyLessonAnswer(state({ status, box: 5, correctCount: 4 }), false, TODAY)).toEqual(
        state({ dueDate: TOMORROW, correctCount: 4, wrongCount: 1 }),
      );
    },
  );
});

describe('복습', () => {
  test.each<[Box, Box, string]>([
    [1, 2, '2027-01-12'],
    [2, 3, '2027-01-14'],
    [3, 4, '2027-01-18'],
    [4, 5, '2027-01-26'],
  ])('박스 %i에서 맞히면 박스 %i, 만기일 %s', (from, to, dueDate) => {
    expect(applyReviewAnswer(state({ box: from }), true, TODAY)).toEqual(
      state({ box: to, dueDate, correctCount: 1 }),
    );
  });

  test('박스 5에서 맞히면 mastered', () => {
    expect(applyReviewAnswer(state({ box: 5 }), true, TODAY)).toMatchObject({
      status: 'mastered',
      box: 5,
    });
  });

  test.each<Box>([1, 2, 3, 4, 5])('박스 %i에서 틀리면 박스 1, 다음 날 복습', (box) => {
    expect(applyReviewAnswer(state({ box }), false, TODAY)).toEqual(
      state({ dueDate: TOMORROW, wrongCount: 1 }),
    );
  });

  test('밀린 복습의 다음 만기일은 원래 만기일이 아니라 오늘부터 센다', () => {
    expect(applyReviewAnswer(state({ dueDate: '2027-01-01' }), true, TODAY).dueDate).toBe('2027-01-12');
  });
});

describe('이미 알아요', () => {
  test('known_claimed로 등록하고 복습에 내지 않는다', () => {
    const claimed = claimKnown(undefined, TODAY);
    expect(claimed.status).toBe('known_claimed');
    expect(isDue(claimed, '2099-01-01')).toBe(false);
  });

  test('학습 중인 표현은 기록을 유지한 채 바뀐다', () => {
    expect(claimKnown(state({ box: 3, wrongCount: 2 }), TODAY)).toEqual(
      state({ status: 'known_claimed', box: 3, wrongCount: 2 }),
    );
  });

  test('mastered는 그대로 둔다', () => {
    expect(claimKnown(state({ status: 'mastered' }), TODAY).status).toBe('mastered');
  });
});

test.each([
  ['만기 전날', state({ dueDate: TOMORROW }), false],
  ['만기 당일', state({ dueDate: TODAY }), true],
  ['만기가 지남', state({ dueDate: '2026-12-31' }), true],
  ['mastered', state({ status: 'mastered' }), false],
  ['known_claimed', state({ status: 'known_claimed' }), false],
])('복습 대상인가: %s', (_name, target, expected) => {
  expect(isDue(target, TODAY)).toBe(expected);
});

test.each(['mastered', 'known_claimed'] as const)('다시 학습하기: %s는 박스 1, 다음 날 만기로 돌아간다', (status) => {
  expect(relearn(state({ status, box: 5, correctCount: 7, wrongCount: 2 }), TODAY)).toEqual(
    state({ status: 'learning', box: 1, dueDate: TOMORROW, correctCount: 7, wrongCount: 2 }),
  );
});

test('다시 학습하기: 학습 중인 표현은 그대로 둔다', () => {
  const learning = state({ box: 3, dueDate: '2027-09-09' });
  expect(relearn(learning, TODAY)).toEqual(learning);
});
