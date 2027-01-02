/** 맞힌 비율(0~100). "이미 알아요"로 건너뛴 카드는 results에 넣지 않는다. */
export function lessonScore(results: boolean[]): number {
  if (results.length === 0) return 100;
  return Math.round((results.filter(Boolean).length / results.length) * 100);
}
