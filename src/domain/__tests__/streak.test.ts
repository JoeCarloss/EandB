import { countStreak, type DailyActivity } from '../streak';

const TODAY = '2027-03-02';
const lesson = (localDate: string): DailyActivity => ({ localDate, lessonsDone: 1, reviewsDone: 0 });
const review = (localDate: string): DailyActivity => ({ localDate, lessonsDone: 0, reviewsDone: 1 });
const nothing = (localDate: string): DailyActivity => ({ localDate, lessonsDone: 0, reviewsDone: 0 });

test.each<[string, DailyActivity[], number]>([
  ['기록이 없음', [], 0],
  ['오늘 처음 학습', [lesson(TODAY)], 1],
  ['레슨과 복습 모두 학습일로 인정', [review('2027-03-01'), lesson(TODAY)], 2],
  ['오늘 아직 안 했으면 어제까지의 일수', [lesson('2027-02-28'), lesson('2027-03-01')], 2],
  ['어제와 오늘 모두 안 했으면 0', [lesson('2027-02-27'), lesson('2027-02-28')], 0],
  ['중간에 빠진 날에서 끊김', [lesson('2027-02-26'), lesson('2027-02-28'), lesson('2027-03-01'), lesson(TODAY)], 3],
  ['완료한 것이 없는 날은 세지 않음', [lesson('2027-02-28'), nothing('2027-03-01'), lesson(TODAY)], 1],
  ['기록 순서와 무관', [lesson(TODAY), lesson('2027-02-28'), lesson('2027-03-01')], 3],
  ['미래 날짜는 세지 않음', [lesson(TODAY), lesson('2027-03-03')], 1],
])('%s', (_name, activities, expected) => {
  expect(countStreak(activities, TODAY)).toBe(expected);
});

test('해가 바뀌어도 이어진다', () => {
  expect(countStreak([lesson('2026-12-31'), lesson('2027-01-01')], '2027-01-01')).toBe(2);
});
