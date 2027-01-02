import { addDays, type LocalDate } from './local-date';

export type Box = 1 | 2 | 3 | 4 | 5;

export interface LexemeState {
  status: 'learning' | 'known_claimed' | 'mastered';
  box: Box;
  /** learning일 때만 의미가 있다. 다른 상태는 복습에 나오지 않는다. */
  dueDate: LocalDate;
  correctCount: number;
  wrongCount: number;
}

/** 박스별 복습 간격(일) */
const INTERVAL_DAYS: Record<Box, number> = { 1: 1, 2: 2, 3: 4, 4: 8, 5: 16 };

function newState(today: LocalDate): LexemeState {
  return {
    status: 'learning',
    box: 1,
    dueDate: addDays(today, INTERVAL_DAYS[1]),
    correctCount: 0,
    wrongCount: 0,
  };
}

/** 오답은 어디에서 나왔든, 어떤 상태였든 박스 1로 돌아가 다음 날 복습한다. */
function applyWrong(state: LexemeState, today: LocalDate): LexemeState {
  return {
    ...state,
    status: 'learning',
    box: 1,
    dueDate: addDays(today, INTERVAL_DAYS[1]),
    wrongCount: state.wrongCount + 1,
  };
}

/**
 * 레슨에서 답한 결과. 처음 만난 표현이면 state에 undefined를 넘긴다.
 * 레슨에서 맞힌 것으로는 박스를 올리지 않는다. 방금 배운 것을 기억한 것뿐이기 때문이다.
 */
export function applyLessonAnswer(
  state: LexemeState | undefined,
  isCorrect: boolean,
  today: LocalDate,
): LexemeState {
  const current = state ?? newState(today);
  if (!isCorrect) return applyWrong(current, today);
  return { ...current, correctCount: current.correctCount + 1 };
}

/** 복습 세션에서 답한 결과. 맞히면 박스가 오르고, 박스 5에서 맞히면 학습이 끝난다. */
export function applyReviewAnswer(
  state: LexemeState,
  isCorrect: boolean,
  today: LocalDate,
): LexemeState {
  if (!isCorrect) return applyWrong(state, today);
  const correctCount = state.correctCount + 1;
  if (state.box === 5) return { ...state, status: 'mastered', correctCount };
  const box = (state.box + 1) as Box;
  return { ...state, box, dueDate: addDays(today, INTERVAL_DAYS[box]), correctCount };
}

/** "이미 알아요"를 눌렀을 때. 이미 학습이 끝난 표현은 그대로 둔다. */
export function claimKnown(state: LexemeState | undefined, today: LocalDate): LexemeState {
  const current = state ?? newState(today);
  return current.status === 'mastered' ? current : { ...current, status: 'known_claimed' };
}

/** 이미 아는 표현이나 익힌 표현을 다시 학습한다. 맞힌 횟수와 틀린 횟수는 유지한다. */
export function relearn(state: LexemeState, today: LocalDate): LexemeState {
  if (state.status === 'learning') return state;
  return { ...state, status: 'learning', box: 1, dueDate: addDays(today, INTERVAL_DAYS[1]) };
}

/** 오늘 복습할 표현인가. 며칠 밀린 것도 포함한다. */
export function isDue(state: LexemeState, today: LocalDate): boolean {
  return state.status === 'learning' && state.dueDate <= today;
}
