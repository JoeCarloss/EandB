/** @jest-environment node */
import { loadHome, loadLearningWords, loadLessons } from '../overview';
import { loadProfile, saveProfile } from '../profile';
import { completeLesson, recordLessonAnswers, type LexemeAnswer } from '../progress';
import { completeReview, loadDueCards, recordReviewAnswer } from '../review';
import { openTestDb } from '../test-support/open-test-db';
import type { Db } from '../types';

const LESSON = 'gen-001-01';
const day = (date: number, hour = 9) => new Date(2027, 0, date, hour);

let opened: Awaited<ReturnType<typeof openTestDb>>;
let db: Db;
beforeEach(async () => {
  opened = await openTestDb();
  db = opened.db;
});
afterEach(() => opened.close());

const learn = (answers: LexemeAnswer[], now: Date) =>
  recordLessonAnswers(db, { lessonId: LESSON, stepType: 'warmup', responseMs: 1000, answers }, now);
const review = (lexemeId: number, isCorrect: boolean, now: Date) =>
  recordReviewAnswer(db, { lexemeId, isCorrect, responseMs: 1000 }, now);
const dueLemmas = async (date: string) => (await loadDueCards(db, date)).map((card) => card.lemma);

test('틀린 표현은 당일이 아니라 다음 날 복습에 나온다', async () => {
  await learn([{ lexemeId: 2, result: 'wrong' }], day(10, 23));
  expect((await loadHome(db, day(10, 23))).dueCount).toBe(0);
  expect((await loadHome(db, day(11, 0))).dueCount).toBe(1);
  expect(await loadDueCards(db, '2027-01-11')).toEqual([
    {
      lexemeId: 2,
      lemma: 'create',
      register: 'everyday',
      speechText: 'create',
      choices: ['창조하다, 만들어 내다', '파괴하다, 부수다', '발견하다, 찾아내다', '나누다, 가르다'],
      answerIndex: 0,
    },
  ]);
});

test('"이미 알아요"를 누른 표현은 복습에 나오지 않는다', async () => {
  await learn([{ lexemeId: 1, result: 'skipped_known' }], day(10));
  expect(await dueLemmas('2027-02-10')).toEqual([]);
});

test('오래 밀린 카드부터 나온다', async () => {
  await learn([{ lexemeId: 4, result: 'wrong' }], day(10));
  await learn([{ lexemeId: 1, result: 'wrong' }], day(11));
  expect(await dueLemmas('2027-01-15')).toEqual(['earth', 'in the beginning']);
});

test('맞히면 이틀 뒤, 틀리면 다음 날 다시 나온다', async () => {
  await learn([{ lexemeId: 1, result: 'correct' }, { lexemeId: 2, result: 'correct' }], day(10));
  await review(1, true, day(11));
  await review(2, false, day(11));
  expect(await dueLemmas('2027-01-11')).toEqual([]);
  expect(await dueLemmas('2027-01-12')).toEqual(['create']);
  expect(await dueLemmas('2027-01-13')).toEqual(['create', 'in the beginning']);
  expect(
    await db.getAllAsync('SELECT lesson_id, step_type, result FROM review_log WHERE id > 2', []),
  ).toEqual([
    { lesson_id: null, step_type: 'review', result: 'correct' },
    { lesson_id: null, step_type: 'review', result: 'wrong' },
  ]);
});

test('학습 기록이 없는 표현의 복습은 저장하지 않는다', async () => {
  await expect(review(1, true, day(10))).rejects.toThrow('학습 기록이 없음');
  expect(await db.getAllAsync('SELECT id FROM review_log', [])).toEqual([]);
});

test('복습만 마쳐도 스트릭이 이어지고, 하루를 거르면 0이 된다', async () => {
  const streak = async (now: Date) => (await loadHome(db, now)).streak;
  await completeLesson(db, LESSON, 100, day(10));
  expect(await completeReview(db, day(11))).toEqual({ xp: 5 });
  expect(await streak(day(11))).toBe(2);
  expect(await streak(day(12))).toBe(2);
  expect(await streak(day(13))).toBe(0);
  expect(await db.getAllAsync('SELECT * FROM daily_activity ORDER BY local_date', [])).toEqual([
    { local_date: '2027-01-10', lessons_done: 1, reviews_done: 0, xp: 10 },
    { local_date: '2027-01-11', lessons_done: 0, reviews_done: 1, xp: 5 },
  ]);
});

test('마치지 않은 첫 레슨이 오늘의 레슨이고, 모두 마치면 없다', async () => {
  expect((await loadHome(db, day(10))).todayLesson).toMatchObject({
    id: LESSON, verseId: 'Gen.1.1', book: 'Gen', chapter: 1, isCompleted: false,
  });
  await completeLesson(db, LESSON, 50, day(10));
  expect((await loadHome(db, day(10))).todayLesson).toMatchObject({ id: 'matt-005-13' });
  await completeLesson(db, 'matt-005-13', 50, day(10));
  expect((await loadHome(db, day(10))).todayLesson).toBeNull();
  expect(await loadLessons(db)).toMatchObject([
    { id: LESSON, isCompleted: true },
    { id: 'matt-005-13', isCompleted: true },
  ]);
});

test('학습 중인 단어와 다음 복습일을 보여준다', async () => {
  await learn([{ lexemeId: 1, result: 'correct' }, { lexemeId: 2, result: 'skipped_known' }], day(10));
  expect(await loadLearningWords(db)).toEqual([
    { lexemeId: 1, lemma: 'in the beginning', koMeaning: '처음에, 초기에', dueDate: '2027-01-11' },
  ]);
});

test('온보딩 전에는 프로필이 없고, 바꿔도 만든 날짜는 유지된다', async () => {
  expect(await loadProfile(db)).toBeNull();
  await saveProfile(db, { goal: 'devotion', level: 'beginner', reminderTime: '07:00', silentMode: false }, day(10));
  await saveProfile(db, { goal: 'devotion', level: 'advanced', reminderTime: null, silentMode: true }, day(12));
  expect(await loadProfile(db)).toEqual({ goal: 'devotion', level: 'advanced', reminderTime: null, silentMode: true });
  expect(await db.getAllAsync('SELECT created_at FROM user_profile', [])).toEqual([
    { created_at: day(10).toISOString() },
  ]);
});
