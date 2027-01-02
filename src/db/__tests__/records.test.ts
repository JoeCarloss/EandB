/** @jest-environment node */
import { DatabaseSync } from 'node:sqlite';

import { logLessonEvent } from '../lesson-event';
import { saveResume } from '../lesson-resume';
import { loadHome } from '../overview';
import { loadProfile, saveProfile } from '../profile';
import { completeLesson, recordLessonAnswers, startLesson } from '../progress';
import { resetLearning } from '../reset';
import { completeReview, loadDueCards } from '../review';
import { openTestDb } from '../test-support/open-test-db';
import type { Db } from '../types';
import { loadWords, relearnWord } from '../words';

const GENESIS = 'gen-001-01';
const MATTHEW = 'matt-005-13';
const day = (date: number) => new Date(2027, 0, date, 9);

let opened: Awaited<ReturnType<typeof openTestDb>>;
let db: Db;
beforeEach(async () => {
  opened = await openTestDb();
  db = opened.db;
});
afterEach(() => opened.close());

const learn = (lexemeId: number, result: 'correct' | 'wrong' | 'skipped_known') =>
  recordLessonAnswers(db, { lessonId: GENESIS, stepType: 'warmup', responseMs: 1, answers: [{ lexemeId, result }] }, day(10));
const all = (sql: string) => db.getAllAsync<Record<string, unknown>>(sql, []);

describe('표현을 다시 학습하기', () => {
  beforeEach(async () => {
    await learn(1, 'wrong');
    await learn(2, 'skipped_known');
    await learn(3, 'correct');
    await db.runAsync("UPDATE user_lexeme_state SET status = 'mastered', box = 5, correct_count = 6 WHERE lexeme_id = 3", []);
  });

  test('모든 상태의 표현을 보여주고, 폐기된 표현은 뺀다', async () => {
    expect((await loadWords(db)).map(({ lexemeId, status }) => [lexemeId, status]).sort()).toEqual([
      [1, 'learning'], [2, 'known_claimed'], [3, 'mastered'],
    ]);
    const raw = new DatabaseSync(opened.contentPath);
    raw.exec('UPDATE lexeme SET deprecated = 1 WHERE id = 3');
    raw.close();
    expect((await loadWords(db)).map(({ lexemeId }) => lexemeId).sort()).toEqual([1, 2]);
  });

  test('익힌 표현과 아는 표현을 되돌리면 다음 날 복습에 나오고, 이력은 늘지 않는다', async () => {
    const logs = await all('SELECT * FROM review_log');
    await relearnWord(db, 2, day(20));
    await relearnWord(db, 3, day(20));
    expect((await loadDueCards(db, '2027-01-20')).map((card) => card.lexemeId)).toEqual([1]);
    expect((await loadDueCards(db, '2027-01-21')).map((card) => card.lexemeId)).toEqual([1, 2, 3]);
    expect(await all('SELECT box, correct_count, last_seen_at FROM user_lexeme_state WHERE lexeme_id = 3')).toEqual([
      { box: 1, correct_count: 6, last_seen_at: day(10).toISOString() },
    ]);
    expect(await all('SELECT * FROM review_log')).toEqual(logs);
  });
});

describe('짧은 말씀이나 장을 모두 마친 뒤', () => {
  const finish = (lessonId: string, date: number) => completeLesson(db, lessonId, 100, [], day(date));

  test('마친 지 가장 오래된 레슨을 권하고, 다시 마치면 다음 것으로 넘어간다', async () => {
    const shortVerse = async () => (await loadHome(db, day(12))).shortVerse;
    await finish(MATTHEW, 10);
    expect(await shortVerse()).toMatchObject({ isReplay: false, lesson: { id: GENESIS } });
    await finish(GENESIS, 11);
    expect(await shortVerse()).toMatchObject({ isReplay: true, lesson: { id: MATTHEW } });
    await finish(MATTHEW, 12);
    expect(await shortVerse()).toMatchObject({ isReplay: true, lesson: { id: GENESIS } });

    for (const number of [1, 2, 3, 4, 5, 6, 7, 8]) await finish(`ps-023-0${number}`, number);
    expect((await loadHome(db, day(12))).chapter).toMatchObject({
      isReplay: true, lesson: { id: 'ps-023-01' }, progress: { done: 8, total: 8 },
    });
  });

  test('다시 학습해도 말씀과 함께한 날이 늘어난다', async () => {
    await finish(GENESIS, 10);
    await finish(MATTHEW, 10);
    expect((await finish(GENESIS, 15)).learningDays).toBe(2);
  });
});

test('레슨의 시작, 단계, 나감을 시간과 함께 남긴다', async () => {
  const session = { lessonId: GENESIS, sessionId: 's1' };
  await logLessonEvent(db, { ...session, event: 'started', step: null }, day(10));
  await logLessonEvent(db, { ...session, event: 'step', step: 'decode' }, day(10));
  await logLessonEvent(db, { ...session, event: 'exited', step: 'decode' }, day(11));
  expect(await all('SELECT lesson_id, session_id, event, step_type, created_at FROM lesson_event ORDER BY id')).toEqual([
    { lesson_id: GENESIS, session_id: 's1', event: 'started', step_type: null, created_at: day(10).toISOString() },
    { lesson_id: GENESIS, session_id: 's1', event: 'step', step_type: 'decode', created_at: day(10).toISOString() },
    { lesson_id: GENESIS, session_id: 's1', event: 'exited', step_type: 'decode', created_at: day(11).toISOString() },
  ]);
});

test('초기화하면 학습 기록을 모두 지우고 프로필, 앱 상태, 받은 콘텐츠는 남긴다', async () => {
  const profile = { goal: 'devotion', level: 'advanced', reminderTime: '07:00', silentMode: true } as const;
  await saveProfile(db, profile, day(10));
  await db.runAsync("INSERT INTO app_state VALUES ('kg_last_check', '2027-01-10')", []);
  await db.runAsync("INSERT INTO installed_asset VALUES ('kg', 2, 'content-v2.db', '')", []);
  await startLesson(db, GENESIS);
  await learn(1, 'wrong');
  await completeLesson(db, GENESIS, 100, [{ verseId: 'Gen.1.1', translationKo: '내 번역' }], day(10));
  await completeReview(db, day(11));
  await logLessonEvent(db, { lessonId: GENESIS, sessionId: 's1', event: 'started', step: null }, day(10));

  await saveResume(db, GENESIS, { partsDone: 1, translations: {}, results: [], retries: [] }, day(10));

  await resetLearning(db);
  const kept = ['user_profile', 'app_state', 'installed_asset'];
  // 새 테이블을 만들고 어느 쪽인지 정하지 않으면 여기서 실패한다.
  for (const { name } of await all("SELECT name FROM main.sqlite_master WHERE type = 'table'")) {
    expect([name, (await all(`SELECT * FROM main.${String(name)}`)).length]).toEqual([name, kept.includes(String(name)) ? 1 : 0]);
  }
  expect(await loadProfile(db)).toEqual(profile);
  expect(await loadHome(db, day(12))).toMatchObject({ learningDays: 0, dueCount: 0, chapter: { isReplay: false, lesson: { id: 'ps-023-01' } } });
});
