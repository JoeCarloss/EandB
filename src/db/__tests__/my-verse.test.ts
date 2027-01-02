/** @jest-environment node */
import { DatabaseSync } from 'node:sqlite';

import { loadMyTodayVerse, loadMyVerses, loadPastVerse, markVerseShown } from '../my-verse';
import { completeLesson } from '../progress';
import { openTestDb } from '../test-support/open-test-db';
import type { Db } from '../types';
import { migrateUserDb } from '../user-schema';

const GENESIS = 'gen-001-01';
const MATTHEW = 'matt-005-13';
const day = (date: number, hour = 9) => new Date(2027, 0, date, hour);

let opened: Awaited<ReturnType<typeof openTestDb>>;
let db: Db;
beforeEach(async () => {
  opened = await openTestDb();
  db = opened.db;
});
afterEach(() => opened.close());

const VERSE_OF: Record<string, string> = { [GENESIS]: 'Gen.1.1', [MATTHEW]: 'Matt.5.13' };
const complete = (lessonId: string, now: Date, translationKo = '내 번역') =>
  completeLesson(db, lessonId, 100, [{ verseId: VERSE_OF[lessonId]!, translationKo }], now);
const pastLesson = async (now: Date, opening = 'other') => {
  const page = await loadPastVerse(db, opening, now);
  return page?.kind === 'past_verse' ? page.lessonId : null;
};
const removeLesson = (lessonId: string) => {
  const raw = new DatabaseSync(opened.contentPath);
  raw.exec(`PRAGMA foreign_keys = OFF; DELETE FROM lesson_verse WHERE lesson_id = '${lessonId}'`);
  raw.close();
};

test('마친 구절을 최근 것부터, 영어 절 전체와 내 번역으로 보여준다', async () => {
  await complete(GENESIS, day(10));
  await complete(MATTHEW, day(11), '너희는 세상의 소금이다');
  expect(await loadMyVerses(db)).toEqual([
    {
      lessonId: MATTHEW, verseId: 'Matt.5.13', translationKo: '너희는 세상의 소금이다', completedAt: day(11).toISOString(),
      english: { translationId: 'engbsb', text: expect.stringMatching(/^You are the salt .* by men\.$/), isPartial: false },
    },
    expect.objectContaining({
      lessonId: GENESIS,
      english: { translationId: 'engwebp', text: 'In the beginning, God created the heavens and the earth.', isPartial: false },
    }),
  ]);
});

test('다시 마치면 번역과 날짜를 새것으로 바꾼다', async () => {
  await complete(GENESIS, day(10), '처음 번역');
  await complete(GENESIS, day(12), '새 번역');
  expect(await loadMyVerses(db)).toMatchObject([{ translationKo: '새 번역', completedAt: day(12).toISOString() }]);
});

test('모음에서 열면 오늘의 말씀과 내 번역을 돌려준다', async () => {
  await complete(GENESIS, day(10));
  expect(await loadMyTodayVerse(db, GENESIS)).toMatchObject({
    verses: [{ id: 'Gen.1.1', koreanText: '태초에 하나님이 천지를 창조하시니라' }],
    translations: { 'Gen.1.1': '내 번역' },
  });
});

test('콘텐츠에서 레슨이 없어져도 위치와 번역은 남고, 지난 구절로는 나오지 않는다', async () => {
  await complete(GENESIS, day(10));
  removeLesson(GENESIS);
  expect(await loadMyVerses(db)).toMatchObject([{ verseId: 'Gen.1.1', translationKo: '내 번역', english: null }]);
  expect(await pastLesson(day(11))).toBeNull();
});

test('번역을 저장하지 못하면 완료 기록도 남지 않는다', async () => {
  const broken = [{ verseId: 'Gen.1.1', translationKo: null as unknown as string }];
  await expect(completeLesson(db, GENESIS, 100, broken, day(10))).rejects.toThrow();
  expect(await db.getAllAsync('SELECT lesson_id FROM lesson_progress', [])).toEqual([]);
  expect(await db.getAllAsync('SELECT local_date FROM daily_activity', [])).toEqual([]);
});

describe('지난 구절', () => {
  test('마친 레슨이 없거나 오늘 마친 것뿐이면 없고, 날이 바뀌면 나온다', async () => {
    expect(await pastLesson(day(10))).toBeNull();
    await complete(GENESIS, day(10, 23));
    expect(await pastLesson(day(10, 23))).toBeNull();
    expect(await pastLesson(day(11, 0))).toBe(GENESIS);
  });

  test('지금 여는 레슨의 구절은 내지 않는다', async () => {
    await complete(GENESIS, day(10));
    expect(await pastLesson(day(11), GENESIS)).toBeNull();
    expect(await pastLesson(day(11), MATTHEW)).toBe(GENESIS);
  });

  test('본 지 가장 오래된 것부터 돌아가며 나온다', async () => {
    await complete(GENESIS, day(10));
    await complete(MATTHEW, day(11));
    expect(await pastLesson(day(12))).toBe(GENESIS);
    await markVerseShown(db, GENESIS, 'Gen.1.1', day(12));
    expect(await pastLesson(day(13))).toBe(MATTHEW);
    await markVerseShown(db, MATTHEW, 'Matt.5.13', day(13));
    expect(await pastLesson(day(14))).toBe(GENESIS);
  });

  test('다시 마친 구절은 그때 본 것으로 친다', async () => {
    await complete(GENESIS, day(10));
    await complete(MATTHEW, day(11));
    await complete(GENESIS, day(12));
    expect(await pastLesson(day(13))).toBe(MATTHEW);
  });

  test('영어와 내 번역만 있고 개역한글은 없으며, 점수와 복습에 남지 않는다', async () => {
    await complete(MATTHEW, day(10));
    const page = await loadPastVerse(db, GENESIS, day(11));
    expect(page).toMatchObject({
      kind: 'past_verse', verseId: 'Matt.5.13', myTranslation: '내 번역', excerpt: { isPartial: false },
    });
    expect(JSON.stringify(page)).not.toContain('소금이니');
    await markVerseShown(db, MATTHEW, 'Matt.5.13', day(11));
    expect(await db.getAllAsync('SELECT id FROM review_log', [])).toEqual([]);
    expect(await db.getAllAsync('SELECT local_date FROM daily_activity', [])).toEqual([{ local_date: '2027-01-10' }]);
  });
});

test('M5c-2의 기록에서 올라와도 학습 기록이 남고 모음은 비어 있다', async () => {
  await complete(GENESIS, day(10));
  await db.execAsync('DROP TABLE lesson_resume; DROP TABLE lesson_event; DROP TABLE my_verse; PRAGMA user_version = 3;');
  const before = await db.getAllAsync('SELECT * FROM lesson_progress', []);
  await migrateUserDb(db);
  expect(await db.getAllAsync('SELECT * FROM lesson_progress', [])).toEqual(before);
  expect(await db.getAllAsync('SELECT local_date FROM daily_activity', [])).toHaveLength(1);
  expect(await loadMyVerses(db)).toEqual([]);
});
