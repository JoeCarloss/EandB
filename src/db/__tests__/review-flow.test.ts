/** @jest-environment node */
import { DatabaseSync } from 'node:sqlite';

import { findNextLesson, loadHome, loadLessons } from '../overview';
import { gradeName, loadProfile, saveProfile } from '../profile';
import { completeLesson, recordLessonAnswers, type LexemeAnswer } from '../progress';
import { completeReview, loadDueCards, recordReviewAnswer } from '../review';
import { loadSources } from '../sources';
import { openTestDb } from '../test-support/open-test-db';
import type { Db } from '../types';
import { loadWords } from '../words';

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

test('복습만 마쳐도 함께한 날이 늘고, 하루를 걸러도 줄지 않는다', async () => {
  const days = async (now: Date) => (await loadHome(db, now)).learningDays;
  await completeLesson(db, LESSON, 100, [], day(10));
  await completeReview(db, day(11));
  expect(await days(day(11))).toBe(2);
  expect(await days(day(12))).toBe(2);
  expect(await days(day(13))).toBe(2);
  expect(await db.getAllAsync('SELECT * FROM daily_activity ORDER BY local_date', [])).toEqual([
    { local_date: '2027-01-10', lessons_done: 1, reviews_done: 0, xp: 0 },
    { local_date: '2027-01-11', lessons_done: 0, reviews_done: 1, xp: 0 },
  ]);
});

test('홈의 버튼은 장의 다음 레슨이고, 짧은 말씀은 따로 하나를 권한다', async () => {
  expect(await loadHome(db, day(10))).toMatchObject({
    chapter: {
      isReplay: false, progress: { done: 0, total: 8 },
      lesson: { id: 'ps-023-01', verseId: 'Ps.23.1', pathTitle: '시편 23편', level: 2, isCompleted: false },
    },
    shortVerse: { isReplay: false, lesson: { id: LESSON, verseId: 'Gen.1.1', pathTitle: '위로와 용기' } },
  });
  await completeLesson(db, LESSON, 50, [], day(10));
  expect(await loadHome(db, day(10))).toMatchObject({
    chapter: { lesson: { id: 'ps-023-01' } }, shortVerse: { lesson: { id: 'matt-005-13' } },
  });
  for (const number of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const id = `ps-023-0${number}`;
    // 절을 나눈 레슨은 "일부"라고 표시하고, 완독 레슨에는 구절이 없다.
    expect((await loadHome(db, day(10))).chapter).toMatchObject({
      isReplay: false,
      lesson: { id, isPartial: number === 4 || number === 5, verseId: number === 8 ? null : expect.any(String) },
      progress: { done: number - 1, total: 8 },
    });
    await completeLesson(db, id, 50, [], day(10));
  }
  expect((await loadHome(db, day(10))).chapter).toMatchObject({ isReplay: true, progress: { done: 8, total: 8 } });
});

test('경로는 장이 먼저이고, 그다음은 path.seq 순서다. 홈의 버튼은 경로의 다음 레슨과 같다', async () => {
  const pathIds = async () => [...new Set((await loadLessons(db)).map((lesson) => lesson.pathId))];
  const check = async () =>
    expect((await loadHome(db, day(10))).chapter!.lesson).toEqual(findNextLesson(await loadLessons(db)));
  expect(await pathIds()).toEqual(['ps-023', 'comfort-courage', 'love-wisdom']);
  await check();
  await completeLesson(db, 'ps-023-01', 50, [], day(10));
  await check();

  // 글자 순서와 반대로 바꿔, id가 아니라 seq로 정렬하는지 본다.
  const raw = new DatabaseSync(opened.contentPath);
  raw.exec("UPDATE path SET seq = 9 WHERE id = 'comfort-courage'");
  raw.close();
  expect(await pathIds()).toEqual(['ps-023', 'love-wisdom', 'comfort-courage']);
  expect((await loadHome(db, day(10))).shortVerse).toMatchObject({ lesson: { id: 'matt-005-13' } });
});

test('번역본마다 출처와 이용 조건이 있고, 개역한글을 퍼블릭 도메인이라고 쓰지 않는다', async () => {
  const { translations, wordList } = await loadSources(db);
  expect(translations.map(({ name }) => name)).toEqual([
    'Berean Standard Bible (BSB)', 'World English Bible (WEB)', '성경전서 개역한글판 (개역한글)',
  ]);
  for (const { terms } of [...translations, wordList]) expect(terms).toBeTruthy();
  expect(translations[2]!.terms).not.toContain('퍼블릭 도메인');
});

test('레벨과 레슨 등급은 같은 이름을 쓴다', () => {
  expect([1, 2, 3].map(gradeName)).toEqual(['초급', '중급', '상급']);
});

test('배운 단어와 상태, 다음 복습일을 보여준다', async () => {
  await learn([{ lexemeId: 1, result: 'correct' }, { lexemeId: 2, result: 'skipped_known' }], day(10));
  expect(await loadWords(db)).toMatchObject([
    { lexemeId: 1, lemma: 'in the beginning', koMeaning: '처음에, 초기에', status: 'learning', dueDate: '2027-01-11' },
    { lexemeId: 2, status: 'known_claimed' },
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
