/** @jest-environment node */
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { loadLesson } from '../../lesson/load-lesson';
import { parseStep } from '../../lesson/parse-step';
import { segmentVerse } from '../../lesson/segment-verse';
import { FallbackGenerator } from '../../slm/example-generator';
import { loadProfile } from '../profile';
import { completeLesson, recordLessonAnswers, startLesson, type LexemeAnswer } from '../progress';
import { openTestDb, wrap } from '../test-support/open-test-db';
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

test('레슨을 다섯 단계 순서의 화면으로 펼친다', async () => {
  const lesson = await loadLesson(db, new FallbackGenerator(db), LESSON);
  expect(lesson.pages.map((page) => page.kind)).toEqual([
    'decode', 'phrases', 'warmup', 'find_in_verse', 'warmup', 'warmup', 'translate_ko', 'recall', 'example', 'usage', 'speak',
  ]);
  const text = 'In the beginning, God created the heavens and the earth.';
  expect(lesson.pages[0]).toMatchObject({ excerpt: { text, isPartial: false, chunks: { length: 4 } } });
  expect(lesson.pages[1]).toMatchObject({
    phrases: ['In the beginning, ', 'God created ', 'the heavens and the earth.'],
  });
  expect(lesson.pages[2]).toMatchObject({ lemma: 'in the beginning', canSkip: true });
  expect(lesson.pages[3]).toMatchObject({
    lexemeId: 2, lemma: 'create', koMeaning: '창조하다, 만들어 내다', verseId: 'Gen.1.1', excerpt: { text }, canSkip: true,
  });
  expect(lesson.pages[6]).toMatchObject({
    verseId: 'Gen.1.1',
    part: 1,
    blocks: ['맨 처음에', '하나님은', '하늘과', '땅을', '만드셨다'],
    acceptedOrders: { length: 5 },
    koChunks: [
      { lexemeId: 1, tokenStart: 0, tokenEnd: 0 },
      { lexemeId: 3, tokenStart: 2, tokenEnd: 2 },
      { lexemeId: 4, tokenStart: 3, tokenEnd: 3 },
      { lexemeId: 2, tokenStart: 4, tokenEnd: 4 },
    ],
  });
  expect(lesson.pages[7]).toMatchObject({ excerpt: { text }, excerptKo: '맨 처음에 하나님은 하늘과 땅을 만드셨다.' });
  const example = "In the beginning, I didn't like my new job, but now I love it.";
  expect(lesson.pages[8]).toMatchObject({ idiomMeaning: null, example: { text: example } });
  expect(lesson.pages[9]).toMatchObject({
    lexemeId: 1, lemma: 'in the beginning', choices: { length: 3 }, answerIndex: 0, noteKo: expect.any(String),
  });
  expect(lesson.pages[10]).toEqual({ kind: 'speak', text: example });
});

test('토막이 셋인 레슨은 토막마다 표현을 익히고 번역한 뒤 절 전체를 떠올린다', async () => {
  const { pages } = await loadLesson(db, new FallbackGenerator(db), 'matt-005-13');
  expect(pages.map((page) => page.kind)).toEqual([
    'decode', 'phrases',
    'warmup', 'warmup_word', 'warmup', 'translate_ko',
    'warmup', 'find_in_verse', 'translate_ko',
    'warmup', 'find_in_verse', 'warmup_word', 'translate_ko',
    'recall', 'example', 'situation', 'transfer_check', 'example', 'usage',
  ]);
  const whole = { isPartial: false, tokens: { length: 37 }, text: expect.stringMatching(/^You are .* by men\.$/) };
  expect(pages[0]).toMatchObject({ translationId: 'engbsb', excerpt: whole });
  expect(pages[1]).toMatchObject({ phrases: { length: 7 } });
  expect(pages[3]).toMatchObject({
    lemma: 'earth', koMeaning: '땅, 지구', choices: ['earth', 'ear', 'east', 'heart'], answerIndex: 0, canSkip: true,
  });
  expect(pages[5]).toMatchObject({
    part: 1, excerptKo: '너희는 세상의 소금이다.',
    excerpt: { before: '', text: 'You are the salt of the earth.', isPartial: true },
  });
  const second = { before: 'You are the salt of the earth. ', text: 'But if the salt loses its savor, how can it be made salty again?' };
  expect(pages[7]).toMatchObject({ lemma: 'savor', excerpt: second });
  expect(pages[8]).toMatchObject({ part: 2, excerpt: second });
  expect(pages[12]).toMatchObject({ part: 3, excerpt: { text: expect.stringMatching(/^It is no longer .* by men\.$/), after: '' } });
  expect(pages[13]).toMatchObject({ excerpt: whole, excerptKo: expect.stringMatching(/^너희는 세상의 소금이다\. 하지만 .*\? 그것은 .*\.$/) });
  expect(pages[14]).toMatchObject({ idiomMeaning: '선량하고 믿음직한 사람' });
  expect(pages[16]).toMatchObject({ answerTokens: ['the', 'salt', 'of', 'the', 'earth'] });
  expect(pages[17]).toMatchObject({ lemma: 'no longer', idiomMeaning: null });
});

test.each([LESSON, 'matt-005-13'])('%s: 모든 단어에 눌러서 볼 뜻이 있다', async (id) => {
  const { pages } = await loadLesson(db, new FallbackGenerator(db), id);
  const [page] = pages;
  if (page?.kind !== 'decode') throw new Error('첫 화면이 decode가 아님');
  const plain = segmentVerse(page.excerpt).filter(({ chunk, gloss }) => !chunk && !gloss);
  expect(plain.map(({ text }) => text).join('')).not.toMatch(/[A-Za-z]/);
});

test.each([LESSON, 'matt-005-13'])('%s: 개역한글은 오늘의 말씀에만 있다', async (id) => {
  const { pages, todayVerse } = await loadLesson(db, new FallbackGenerator(db), id);
  const [row] = await db.getAllAsync<{ text: string }>(
    `SELECT t.text FROM content.lesson_verse lv
     JOIN content.verse_text t ON t.verse_id = lv.verse_id AND t.translation_id = 'korrv' WHERE lv.lesson_id = ?`,
    [id],
  );
  expect(todayVerse).toMatchObject({ kind: 'today_verse', verses: [{ koreanText: row!.text, koNote: null }] });
  expect(JSON.stringify(pages)).not.toContain(row!.text);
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
  expect(pages[5]).toMatchObject({ lemma: 'earth', speechText: 'the earth' });
  expect(pages[2]).toMatchObject({ lemma: 'in the beginning', speechText: 'in the beginning' });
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

test('다시 푼 답은 이력에만 남고 학습 상태는 처음 답 그대로다', async () => {
  await record([{ lexemeId: 1, result: 'wrong' }]);
  const before = await all('SELECT * FROM user_lexeme_state');
  await recordLessonAnswers(
    db, { lessonId: LESSON, stepType: 'retry', responseMs: 900, answers: [{ lexemeId: 1, result: 'correct' }] }, DAY2,
  );
  expect(await all('SELECT * FROM user_lexeme_state')).toEqual(before);
  expect(await all('SELECT step_type, result FROM review_log ORDER BY id')).toEqual([
    { step_type: 'warmup', result: 'wrong' },
    { step_type: 'retry', result: 'correct' },
  ]);
});

test('완료하면 말씀과 함께한 날과 내일 복습할 단어를 돌려준다', async () => {
  await startLesson(db, LESSON);
  await record([
    { lexemeId: 1, result: 'correct' },
    { lexemeId: 2, result: 'wrong' },
    { lexemeId: 3, result: 'skipped_known' },
  ]);
  const summary = await completeLesson(db, LESSON, 80, [], DAY1);
  expect(summary.learningDays).toBe(1);
  expect(summary.tomorrowWords.map((word) => word.lemma)).toEqual(['in the beginning', 'create']);
  expect(await all('SELECT * FROM daily_activity')).toEqual([
    { local_date: '2027-01-10', lessons_done: 1, reviews_done: 0, xp: 0 },
  ]);
});

test('자정을 넘기면 다음 날로 기록되고, 최고 점수와 완료 상태는 유지된다', async () => {
  await completeLesson(db, LESSON, 80, [], DAY1);
  await startLesson(db, LESSON);
  const summary = await completeLesson(db, LESSON, 60, [], DAY2);
  expect(summary.learningDays).toBe(2);
  expect(await all('SELECT status, best_score, completed_at FROM lesson_progress')).toEqual([
    { status: 'completed', best_score: 80, completed_at: DAY2.toISOString() },
  ]);
  expect(await all('SELECT local_date, lessons_done FROM daily_activity')).toHaveLength(2);
});

test('레슨을 진행해도 content.db는 바뀌지 않는다', async () => {
  const before = readFileSync(opened.contentPath);
  await loadLesson(db, new FallbackGenerator(db), LESSON);
  await record([{ lexemeId: 1, result: 'wrong' }]);
  await completeLesson(db, LESSON, 0, [], DAY1);
  expect(readFileSync(opened.contentPath).equals(before)).toBe(true);
});

test('마이그레이션을 다시 실행해도 기록이 남는다', async () => {
  await record([{ lexemeId: 1, result: 'correct' }]);
  await migrateUserDb(db);
  expect(await all('SELECT lexeme_id FROM review_log')).toEqual([{ lexeme_id: 1 }]);
});

test('이전 버전에서 올라와도 프로필과 기록이 남고, 소리 없이 학습은 꺼져 있다', async () => {
  const raw = new DatabaseSync(':memory:');
  const old = wrap(raw);
  await migrateUserDb(old);
  raw.exec("DROP TABLE lesson_resume; DROP TABLE lesson_event; DROP TABLE my_verse; ALTER TABLE user_profile DROP COLUMN silent_mode; PRAGMA user_version = 2;"); // M5b까지의 구조
  raw.exec("INSERT INTO user_profile VALUES (1, 'devotion', 'beginner', '07:00', '2027-01-01')");
  raw.exec("INSERT INTO user_lexeme_state (lexeme_id, status, due_date) VALUES (1, 'learning', '2027-01-02')");
  await migrateUserDb(old);
  expect(await loadProfile(old)).toEqual({
    goal: 'devotion', level: 'beginner', reminderTime: '07:00', silentMode: false,
  });
  expect(await old.getAllAsync('SELECT lexeme_id FROM user_lexeme_state', [])).toEqual([{ lexeme_id: 1 }]);
  raw.close();
});

test.each([
  ['알 수 없는 단계', 'quiz', {}, '"quiz"'],
  ['값이 빠짐', 'decode', { verse_id: 'Gen.1.1' }, 'decode.min_listens'],
  ['정답 번호가 범위 밖', 'warmup', { part: 1, allow_skip_known: true, cards: [{ lexeme_id: 1, mode: 'audio_to_meaning', choices_ko: ['a'], answer_index: 1 }] }, 'warmup.cards[0]'],
  ['알 수 없는 카드 유형', 'warmup', { part: 1, allow_skip_known: true, cards: [{ lexeme_id: 1, mode: 'typing' }] }, '"typing"'],
  ['영어 보기가 빠짐', 'warmup', { part: 1, allow_skip_known: true, cards: [{ lexeme_id: 1, mode: 'audio_to_word', choices_ko: ['a'], answer_index: 0 }] }, 'choices_en'],
  ['토막 번호가 빠짐', 'assemble', { tasks: [] }, 'assemble.part'],
  ['한국어 블록이 빠짐', 'assemble', { part: 1, tasks: [{ mode: 'translate_ko', verse_id: 'Gen.1.1' }] }, 'blocks'],
  ['알 수 없는 문제 유형', 'assemble', { part: 1, tasks: [{ mode: 'typing' }] }, '"typing"'],
  ['알 수 없는 써 보기 유형', 'transfer', { target_lexeme_id: 1, tasks: [{ mode: 'typing' }] }, '"typing"'],
  ['어색한 이유가 빠짐', 'transfer', { target_lexeme_id: 1, tasks: [{ mode: 'usage', choices: ['a'], answer_index: 0 }] }, 'note_ko'],
  ['떠올릴 구절이 빠짐', 'recall', {}, 'recall.verse_id'],
])('잘못된 단계 데이터: %s', (_name, type, payload, message) => {
  expect(() => parseStep(type, JSON.stringify(payload))).toThrow(message);
});
