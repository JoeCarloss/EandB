/** @jest-environment node */
import { findResumePoint, joinTranslations, keyOf } from '../../lesson/lesson-flow';
import { loadLesson, loadTodayVerses } from '../../lesson/load-lesson';
import type { LessonPage } from '../../lesson/types';
import { FallbackGenerator } from '../../slm/example-generator';
import { loadMyVerses, loadPastVerse } from '../my-verse';
import { loadOpening } from '../opening';
import { completeLesson, recordLessonAnswers } from '../progress';
import { loadDueCards } from '../review';
import { openTestDb } from '../test-support/open-test-db';
import type { Db } from '../types';

const lessonId = (number: number) => `ps-023-0${number}`;
const day = (date: number) => new Date(2027, 0, date, 9);
const VERSE_4 =
  'Even though I walk through the valley of the shadow of death, I will fear no evil, for You are with me; Your rod and Your staff, they comfort me.';

let opened: Awaited<ReturnType<typeof openTestDb>>;
let db: Db;
beforeEach(async () => {
  opened = await openTestDb();
  db = opened.db;
});
afterEach(() => opened.close());

const load = (number: number) => loadLesson(db, new FallbackGenerator(db), lessonId(number));
const pageOf = <K extends LessonPage['kind']>(pages: LessonPage[], kind: K) =>
  pages.find((page) => page.kind === kind) as Extract<LessonPage, { kind: K }>;
const reread = async (number: number) => {
  const page = await loadOpening(db, lessonId(number), day(10));
  return page?.kind === 'reread' ? page.verses : null;
};

test('만나기, 단어, 문법, 번역, 쓰기 순서의 화면으로 펼친다', async () => {
  const { pages } = await load(1);
  expect(pages.map((page) => page.kind)).toEqual([
    'decode', 'phrases', 'warmup', 'find_in_verse', 'grammar_note', 'grammar', 'translate_ko', 'translate_ko', 'write',
  ]);
  expect(pageOf(pages, 'grammar_note')).toMatchObject({ excerpt: { text: 'I shall not want.' } });
  expect(pageOf(pages, 'grammar')).toMatchObject({ question: 'I shall not go.', choices: { length: 3 }, answerIndex: 0 });
});

test('쓰기의 빈칸은 카드로 배운 표현이면 그 표현과 이어지고, 아니면 점수에만 쓴다', async () => {
  const blanksOf = async (number: number) => {
    const { excerpt, blanks } = pageOf((await load(number)).pages, 'write');
    const lemmaOf = (id: number | null) => excerpt.chunks.find((chunk) => chunk.lexemeId === id)?.lemma ?? null;
    return blanks.map(({ position, lexemeId }) => [excerpt.tokens[position], lemmaOf(lexemeId)]);
  };
  expect(await blanksOf(1)).toEqual([['shepherd', 'shepherd'], ['want', 'shall not want']]);
  expect(await blanksOf(3)).toEqual([['soul', 'soul'], ['name', null]]);
  // 나눈 절은 위치를 배우는 범위의 처음부터 센다.
  expect(await blanksOf(5)).toEqual([['staff', 'staff'], ['comfort', 'comfort']]);
});

test('나눈 절은 배우는 범위만 강조하고 끊어 읽는다', async () => {
  const { pages } = await load(5);
  expect(pageOf(pages, 'decode').excerpt).toMatchObject({
    before: VERSE_4.slice(0, VERSE_4.indexOf('Your rod')),
    text: 'Your rod and Your staff, they comfort me.',
    after: '',
    isPartial: true,
  });
  expect(pageOf(pages, 'phrases').phrases).toEqual(['Your rod ', 'and Your staff, ', 'they comfort me.']);
  expect(pageOf(pages, 'find_in_verse')).toMatchObject({ lemma: 'staff', excerpt: { tokens: { length: 8 } } });
  expect(pageOf(pages, 'translate_ko').excerpt.text).toBe('Your rod and Your staff, they comfort me.');
  expect(pageOf(pages, 'write').excerptKo).toBe('주님의 막대기와 지팡이가 나를 위로한다.');
});

describe('이어 읽기', () => {
  test('첫 레슨에는 없고, 앞 레슨까지의 절을 차례로 보여준다', async () => {
    expect(await reread(1)).toBeNull();
    expect((await reread(3))!.map((verse) => verse.verseId)).toEqual(['Ps.23.1', 'Ps.23.2']);
  });

  test('나눈 절은 배운 곳까지만, 모두 배웠으면 하나로 이어 보여준다', async () => {
    const half = (await reread(5))!.at(-1)!;
    expect(half).toMatchObject({ verseId: 'Ps.23.4', excerpt: { isPartial: true, text: expect.stringMatching(/with me;$/) } });
    const whole = (await reread(6))!;
    expect(whole).toHaveLength(4);
    const { excerpt } = whole.at(-1)!;
    expect(excerpt).toMatchObject({ isPartial: false, text: VERSE_4 });
    // 모든 단어를 눌러 뜻을 볼 수 있다.
    const covered = [...excerpt.chunks, ...excerpt.glosses].flatMap(({ tokenStart, tokenEnd }) =>
      Array.from({ length: tokenEnd - tokenStart + 1 }, (_, index) => tokenStart + index),
    );
    expect(covered.sort((a, b) => a - b)).toEqual(excerpt.tokens.map((_, index) => index));
  });
});

describe('오늘의 말씀', () => {
  const today = async (number: number) => (await loadTodayVerses(db, lessonId(number)))[0]!;

  test('나눈 절의 개역한글은 마지막 레슨에서만 절 전체와 함께 보여준다', async () => {
    expect(await today(4)).toMatchObject({ koreanText: null, earlierKo: null, excerpt: { isPartial: true } });
    expect(await today(5)).toMatchObject({
      koreanText: expect.stringMatching(/^내가 사망의 음침한 골짜기로/),
      excerpt: { isPartial: false, text: VERSE_4 },
      earlierKo: expect.stringMatching(/^죽음의 그림자가 드리운/),
    });
    expect(await today(6)).toMatchObject({ koreanText: expect.any(String), earlierKo: null, excerpt: { isPartial: false } });
  });

  test('앞부분을 마쳤으면 내가 완성한 번역을 잇는다', async () => {
    await completeLesson(db, lessonId(4), 100, [{ verseId: 'Ps.23.4', translationKo: '내가 옮긴 앞부분' }], day(10));
    expect((await today(5)).earlierKo).toBe('내가 옮긴 앞부분');
  });

  test('the LORD를 다르게 옮긴 절에는 설명이 있다', async () => {
    for (const number of [1, 7]) expect((await today(number)).koNote).toMatch(/여호와.*주님/);
  });
});

test('나의 말씀 모음에는 배운 부분의 본문과 번역이 짝을 이룬다', async () => {
  await completeLesson(db, lessonId(5), 100, [{ verseId: 'Ps.23.4', translationKo: '뒷부분' }], day(10));
  expect(await loadMyVerses(db)).toMatchObject([
    { translationKo: '뒷부분', english: { text: 'Your rod and Your staff, they comfort me.', isPartial: true } },
  ]);
});

test('장의 절은 지난 구절로 나오지 않고, 장 레슨도 지난 구절로 시작하지 않는다', async () => {
  await completeLesson(db, lessonId(1), 100, [{ verseId: 'Ps.23.1', translationKo: '내 번역' }], day(8));
  expect(await loadPastVerse(db, 'gen-001-01', day(10))).toBeNull();
  await completeLesson(db, 'gen-001-01', 100, [{ verseId: 'Gen.1.1', translationKo: '내 번역' }], day(8));
  expect(await loadOpening(db, 'matt-005-13', day(10))).toMatchObject({ kind: 'past_verse', verseId: 'Gen.1.1' });
  expect(await loadOpening(db, lessonId(1), day(10))).toBeNull();
});

test('틀린 쓰기는 다음 날 복습에 나오고, 문법은 복습에 남지 않는다', async () => {
  const { pages } = await load(1);
  const [shepherd, want] = pageOf(pages, 'write').blanks.map((blank) => blank.lexemeId!);
  const record = (stepType: 'grammar' | 'write', answers: Parameters<typeof recordLessonAnswers>[1]['answers']) =>
    recordLessonAnswers(db, { lessonId: lessonId(1), stepType, responseMs: 1, answers }, day(10));
  await record('grammar', []);
  expect(await db.getAllAsync('SELECT * FROM review_log', [])).toEqual([]);
  await record('write', [{ lexemeId: shepherd!, result: 'wrong' }, { lexemeId: want!, result: 'correct' }]);
  expect((await loadDueCards(db, '2027-01-11')).map((card) => card.lemma)).toContain('shepherd');
});

test('토막을 모두 마치고 나가면 쓰기부터 잇고, 틀린 문법 문제도 다시 나온다', async () => {
  const { pages } = await load(1);
  const saved = { partsDone: 2, translations: { 1: '가', 2: '나' }, results: [true], retries: ['grammar'] };
  const point = findResumePoint(pages, saved)!;
  expect(pages[point.start]!.kind).toBe('write');
  expect(point.retries).toMatchObject([{ kind: 'grammar' }]);
  expect(keyOf(pageOf(pages, 'write'))).toBe('write');
  expect(joinTranslations(pages, saved.translations)).toEqual({ 'Ps.23.1': '가 나' });
});
