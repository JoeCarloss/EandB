/** 점수와 무관하게 준다. 틀리는 것을 부담스럽지 않게 하기 위함이다. */
export const LESSON_XP = 10;
export const REVIEW_XP = 5;

/** 맞힌 비율(0~100). "이미 알아요"로 건너뛴 카드는 results에 넣지 않는다. */
export function lessonScore(results: boolean[]): number {
  if (results.length === 0) return 100;
  return Math.round((results.filter(Boolean).length / results.length) * 100);
}
