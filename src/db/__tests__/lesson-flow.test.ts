/** @jest-environment node */
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { loadLesson } from '../../lesson/load-lesson';
import { parseStep } from '../../lesson/parse-step';
import { FallbackGenerator } from '../../slm/example-generator';
import { completeLesson, recordLessonAnswers, startLesson, type LexemeAnswer } from '../progress';
import { openTestDb } from '../test-support/open-test-db';
import type { Db } from '../types';
import { migrateUserDb } from '../user-schema';

const LESSON = 'gen-001-01';
const DAY1 = new Date(2027, 0, 10, 23, 50);
const DAY2 = new Date(2027, 0, 11, 0, 10);

let opened: Awaited<ReturnType<typeof openTestDb>>;
let db: Db;
const all = (sql: string) => db.getAllAsync<Record<string, unknown>>(sql, []);
const record = (answers: LexemeAnswer[], now = DAY1) =>
  recordLessonAnswers(db, { lessonId: LESSON, stepType: 'warmup', responseMs: 1200, answers }, now);

beforeEach(async () => {
  opened = await openTestDb();
  db = opened.db;
});
afterEach(() => opened.close());

test('레슨을 4단계 순서의 화면으로 펼친다', async () => {
  const lesson = await loadLesson(db, new FallbackGenerator(db), LESSON);
  expect(lesson.pages.map((page) => page.kind)).toEqual([
    'warmup', 'warmup', 'warmup', 'warmup', 'decode', 'cloze', 'word_bank', 'example', 'transfer_check',
  ]);
  expect(lesson.pages[0]).toMatchObject({ lemma: 'in the beginning', canSkip: true });
  expect(lesson.pages[4]).toMatchObject({
    verse: { text: 'In the beginning, God created the heavens and the earth.', chunks: { length: 4 } },
  });
  expect(lesson.pages[7]).toMatchObject({
    example: { text: "In the beginning, I didn't like my new job, but now I love it." },
  });
  expect(lesson.pages[6]).toMatchObject({
    excerpt: { text: 'In the beginning, God created the heavens and the earth.', tokens: { length: 10 } },
    promptKo: '맨 처음에 하나님께서 하늘과 땅을 창조하셨다.',
  });
});

test('구간 레슨은 절 전체를 보여주고 구간만 조립한다', async () => {
  const { pages } = await loadLesson(db, new FallbackGenerator(db), 'matt-005-13');
  expect(pages.map((page) => page.kind)).toEqual([
    'warmup', 'warmup', 'warmup', 'decode', 'cloze', 'word_bank', 'example', 'transfer_check',
  ]);
  expect(pages[3]).toMatchObject({ verse: { translationId: 'engbsb', tokens: { length: 37 } } });
  expect(pages[4]).toMatchObject({ translationId: 'engbsb' });
  expect(pages[5]).toMatchObject({
    excerpt: {
      text: 'You are the salt of the earth.',
      tokens: ['You', 'are', 'the', 'salt', 'of', 'the', 'earth'],
      chunks: [{ lemma: 'the salt of the earth', tokenStart: 2, tokenEnd: 6 }],
    },
    promptKo: '너희는 세상의 소금이다.',
  });
});

test('검수 전 예문은 개발용 콘텐츠에서만 보여준다', async () => {
  const raw = new DatabaseSync(opened.contentPath);
  const { id } = raw.prepare("SELECT id FROM lexeme WHERE lemma = 'the salt of the earth'").get() as { id: number };
  const examples = new FallbackGenerator(db);
  expect(await examples.generate({ lexemeId: id })).toMatchObject({ text: expect.stringContaining('grandparents') });
  raw.exec("DELETE FROM meta WHERE key = 'unapproved'");
  raw.close();
  await expect(examples.generate({ lexemeId: id })).rejects.toThrow('예문이 없음');
});

test('소리로 읽을 말이 따로 있으면 그것을 쓴다', async () => {
  const raw = new DatabaseSync(opened.contentPath);
  raw.exec("UPDATE lexeme SET speech_text = 'the earth' WHERE lemma = 'earth'");
  raw.close();
  const { pages } = await loadLesson(db, new FallbackGenerator(db), LESSON);
  expect(pages[3]).toMatchObject({ lemma: 'earth', speechText: 'the earth' });
  expect(pages[0]).toMatchObject({ lemma: 'in the beginning', speechText: 'in the beginning' });
});

test('없는 레슨은 실패한다', async () => {
  await expect(loadLesson(db, new FallbackGenerator(db), 'none')).rejects.toThrow('"none"');
});

test('답을 이력과 학습 상태에 기록한다', async () => {
  await record([{ lexemeId: 1, result: 'correct' }, { lexemeId: 2, result: 'wrong' }]);
  await record([{ lexemeId: 3, result: 'skipped_known' }]);
  expect(await all('SELECT lexeme_id, lesson_id, step_type, result, response_ms, created_at FROM review_log')).toEqual(
    [[1, 'correct'], [2, 'wrong'], [3, 'skipped_known']].map(([lexeme_id, result]) => ({
      lexeme_id, lesson_id: LESSON, step_type: 'warmup', result, response_ms: 1200, created_at: DAY1.toISOString(),
    })),
  );
  expect(await all('SELECT lexeme_id, status, box, due_date, correct_count, wrong_count FROM user_lexeme_state')).toEqual([
    { lexeme_id: 1, status: 'learning', box: 1, due_date: '2027-01-11', correct_count: 1, wrong_count: 0 },
    { lexeme_id: 2, status: 'learning', box: 1, due_date: '2027-01-11', correct_count: 0, wrong_count: 1 },
    { lexeme_id: 3, status: 'known_claimed', box: 1, due_date: '2027-01-11', correct_count: 0, wrong_count: 0 },
  ]);
});

test('"이미 알아요"를 누른 표현을 나중에 틀리면 학습 중으로 돌아간다', async () => {
  await record([{ lexemeId: 1, result: 'skipped_known' }]);
  await record([{ lexemeId: 1, result: 'wrong' }]);
  expect(await all('SELECT status, wrong_count FROM user_lexeme_state')).toEqual([
    { status: 'learning', wrong_count: 1 },
  ]);
});

test('완료하면 XP, 스트릭, 내일 복습할 단어를 돌려준다', async () => {
  await startLesson(db, LESSON);
  await record([
    { lexemeId: 1, result: 'correct' },
    { lexemeId: 2, result: 'wrong' },
    { lexemeId: 3, result: 'skipped_known' },
  ]);
  const summary = await completeLesson(db, LESSON, 80, DAY1);
  expect(summary).toMatchObject({ xp: 10, streak: 1 });
  expect(summary.tomorrowWords.map((word) => word.lemma)).toEqual(['in the beginning', 'create']);
  expect(await all('SELECT * FROM daily_activity')).toEqual([
    { local_date: '2027-01-10', lessons_done: 1, reviews_done: 0, xp: 10 },
  ]);
});

test('자정을 넘기면 다음 날로 기록되고, 최고 점수와 완료 상태는 유지된다', async () => {
  await completeLesson(db, LESSON, 80, DAY1);
  await startLesson(db, LESSON);
  const summary = await completeLesson(db, LESSON, 60, DAY2);
  expect(summary.streak).toBe(2);
  expect(await all('SELECT status, best_score, completed_at FROM lesson_progress')).toEqual([
    { status: 'completed', best_score: 80, completed_at: DAY2.toISOString() },
  ]);
  expect(await all('SELECT local_date, lessons_done FROM daily_activity')).toHaveLength(2);
});

test('레슨을 진행해도 content.db는 바뀌지 않는다', async () => {
  const before = readFileSync(opened.contentPath);
  await loadLesson(db, new FallbackGenerator(db), LESSON);
  await record([{ lexemeId: 1, result: 'wrong' }]);
  await completeLesson(db, LESSON, 0, DAY1);
  expect(readFileSync(opened.contentPath).equals(before)).toBe(true);
});

test('마이그레이션을 다시 실행해도 기록이 남는다', async () => {
  await record([{ lexemeId: 1, result: 'correct' }]);
  await migrateUserDb(db);
  expect(await all('SELECT lexeme_id FROM review_log')).toEqual([{ lexeme_id: 1 }]);
});

test.each([
  ['알 수 없는 단계', 'quiz', {}, '"quiz"'],
  ['값이 빠짐', 'decode', { verse_id: 'Gen.1.1' }, 'decode.min_listens'],
  ['정답 번호가 범위 밖', 'warmup', { allow_skip_known: true, cards: [{ lexeme_id: 1, choices_ko: ['a'], answer_index: 1 }] }, 'warmup.cards[0]'],
  ['알 수 없는 문제 유형', 'assemble', { tasks: [{ mode: 'typing' }] }, '"typing"'],
])('잘못된 단계 데이터: %s', (_name, type, payload, message) => {
  expect(() => parseStep(type, JSON.stringify(payload))).toThrow(message);
});
