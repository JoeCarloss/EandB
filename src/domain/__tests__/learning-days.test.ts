import { countLearningDays, type DailyActivity } from '../learning-days';

const day = (localDate: string, lessonsDone: number, reviewsDone: number): DailyActivity => ({
  localDate, lessonsDone, reviewsDone,
});

test.each<[string, DailyActivity[], number]>([
  ['기록이 없음', [], 0],
  ['레슨이나 복습을 마친 날을 센다', [day('2027-03-01', 1, 0), day('2027-03-02', 0, 1)], 2],
  ['하루에 여러 번 해도 하루다', [day('2027-03-01', 3, 2)], 1],
  ['완료한 것이 없는 날은 세지 않음', [day('2027-03-01', 1, 0), day('2027-03-02', 0, 0)], 1],
  ['쉰 날이 있어도 줄지 않음', [day('2026-12-31', 1, 0), day('2027-03-01', 1, 0), day('2027-03-09', 1, 0)], 3],
])('%s', (_name, activities, expected) => {
  expect(countLearningDays(activities)).toBe(expected);
});
