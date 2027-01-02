import type { LocalDate } from './local-date';

export interface DailyActivity {
  localDate: LocalDate;
  lessonsDone: number;
  /** 끝까지 마친 복습 세션 수 */
  reviewsDone: number;
}

/** 말씀과 함께한 날. 레슨 1개나 복습 세션 1회를 마친 날을 모두 센다. 쉬어도 줄지 않는다. */
export const countLearningDays = (activities: DailyActivity[]): number =>
  new Set(activities.filter((day) => day.lessonsDone > 0 || day.reviewsDone > 0).map((day) => day.localDate)).size;
