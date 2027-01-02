/** @jest-environment node */
import { DatabaseSync } from 'node:sqlite';

import { findResumePoint, type SavedProgress } from '../../lesson/lesson-flow';
import { loadLesson } from '../../lesson/load-lesson';
import { FallbackGenerator } from '../../slm/example-generator';
import { loadResume, saveResume } from '../lesson-resume';
import { completeLesson } from '../progress';
import { openTestDb } from '../test-support/open-test-db';
import type { Db } from '../types';
import { migrateUserDb } from '../user-schema';

const MATTHEW = 'matt-005-13';
const NOW = new Date(2027, 0, 10, 9);
const progress: SavedProgress = {
  partsDone: 1, translations: { 1: '너희는 세상의 소금이다.' }, results: [true, false, true, true], retries: ['warmup_word 4'],
};

let opened: Awaited<ReturnType<typeof openTestDb>>;
let db: Db;
beforeEach(async () => {
  opened = await openTestDb();
  db = opened.db;
});
afterEach(() => opened.close());

test('저장한 것을 그대로 읽고, 실제 레슨의 둘째 토막부터 이어진다', async () => {
  await saveResume(db, MATTHEW, progress, NOW);
  const saved = await loadResume(db, MATTHEW);
  expect(saved).toEqual(progress);
  expect(await loadResume(db, 'gen-001-01')).toBeNull();

  const { pages } = await loadLesson(db, new FallbackGenerator(db), MATTHEW);
  const point = findResumePoint(pages, saved!)!;
  expect(pages[point.start]).toMatchObject({ kind: 'warmup', lemma: 'lose' });
  expect(point.retries).toMatchObject([{ kind: 'warmup_word', lemma: 'earth', canSkip: false }]);
});

test('토막을 더 마치면 새 상태로 바꾼다', async () => {
  await saveResume(db, MATTHEW, progress, NOW);
  await saveResume(db, MATTHEW, { ...progress, partsDone: 2, retries: [] }, NOW);
  expect(await loadResume(db, MATTHEW)).toMatchObject({ partsDone: 2, retries: [] });
});

test('콘텐츠가 새 버전으로 바뀌면 이어 하지 않는다', async () => {
  await saveResume(db, MATTHEW, progress, NOW);
  const raw = new DatabaseSync(opened.contentPath);
  raw.exec("UPDATE meta SET value = '2' WHERE key = 'kg_version'");
  raw.close();
  expect(await loadResume(db, MATTHEW)).toBeNull();
});

test('레슨을 마치면 그 레슨의 것만 지운다', async () => {
  await saveResume(db, MATTHEW, progress, NOW);
  await saveResume(db, 'gen-001-01', { ...progress, retries: [] }, NOW);
  await completeLesson(db, MATTHEW, 100, [], NOW);
  expect(await loadResume(db, MATTHEW)).toBeNull();
  expect(await loadResume(db, 'gen-001-01')).not.toBeNull();
});

test('M5e의 기록에서 올라와도 학습 기록이 남는다', async () => {
  await completeLesson(db, MATTHEW, 100, [{ verseId: 'Matt.5.13', translationKo: '이전 번역' }], NOW);
  await db.execAsync('DROP TABLE lesson_resume; PRAGMA user_version = 5;');
  await migrateUserDb(db);
  expect(await db.getAllAsync('SELECT translation_ko FROM my_verse', [])).toEqual([{ translation_ko: '이전 번역' }]);
  expect(await loadResume(db, MATTHEW)).toBeNull();
});
