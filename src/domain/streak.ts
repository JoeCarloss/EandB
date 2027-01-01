import { addDays, type LocalDate } from './local-date';

export interface DailyActivity {
  localDate: LocalDate;
  lessonsDone: number;
  /** 끝까지 마친 복습 세션 수 */
  reviewsDone: number;
}

/**
 * 연속 학습 일수. 레슨 1개나 복습 세션 1회를 마친 날을 학습일로 센다.
 * 오늘 아직 학습하지 않았으면 어제까지의 일수를 보여준다. 오늘이 끝날 때까지는 이어 갈 수 있다.
 */
export function countStreak(activities: DailyActivity[], today: LocalDate): number {
  const activeDates = new Set(
    activities
      .filter((day) => day.lessonsDone > 0 || day.reviewsDone > 0)
      .map((day) => day.localDate),
  );
  let date = activeDates.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (activeDates.has(date)) {
    streak += 1;
    date = addDays(date, -1);
  }
  return streak;
}
