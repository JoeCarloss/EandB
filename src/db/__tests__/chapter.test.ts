/** @jest-environment node */
import { advance, findResumePoint, joinTranslations, keyOf, markWrong, startFlow, type LessonFlow } from '../../lesson/lesson-flow';
import { loadLesson, loadTodayVerses } from '../../lesson/load-lesson';
import type { LessonPage } from '../../lesson/types';
import { FallbackGenerator } from '../../slm/example-generator';
import { loadMyVerses, loadPastVerse, markVerseShown } from '../my-verse';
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

describe('나눈 절 잇기', () => {
  const finish = (number: number, translationKo: string, date: number) =>
    completeLesson(db, lessonId(number), 100, [{ verseId: 'Ps.23.4', translationKo }], day(date));

  test('한쪽만 마쳤으면 모음에 배운 부분을 "일부"로 두고, 지난 구절로는 내지 않는다', async () => {
    await finish(5, '뒷부분', 7);
    expect(await loadMyVerses(db)).toMatchObject([
      { translationKo: '뒷부분', english: { text: 'Your rod and Your staff, they comfort me.', isPartial: true } },
    ]);
    expect(await loadPastVerse(db, 'gen-001-01', day(10))).toBeNull();
  });

  test('모두 마치면 마친 순서와 관계없이 절 하나로 잇고, 저장한 기록은 그대로 둔다', async () => {
    await finish(5, '뒷부분', 7);
    await finish(4, '앞부분', 8);
    expect(await loadMyVerses(db)).toEqual([
      {
        lessonId: lessonId(5), verseId: 'Ps.23.4', translationKo: '앞부분 뒷부분', completedAt: day(8).toISOString(),
        english: { translationId: 'engbsb', text: VERSE_4, isPartial: false },
      },
    ]);
    expect(await db.getAllAsync('SELECT lesson_id FROM my_verse', [])).toHaveLength(2);
    expect(await loadPastVerse(db, 'gen-001-01', day(8))).toBeNull(); // 오늘 마친 것
    expect(await loadPastVerse(db, 'gen-001-01', day(9))).toMatchObject({
      verseId: 'Ps.23.4', myTranslation: '앞부분 뒷부분', excerpt: { text: VERSE_4, isPartial: false },
    });
  });

  test('이은 절도 지난 구절로 본 때를 기억해 차례로 돌아간다', async () => {
    await finish(4, '앞부분', 5);
    await finish(5, '뒷부분', 6);
    await completeLesson(db, lessonId(1), 100, [{ verseId: 'Ps.23.1', translationKo: '내 번역' }], day(7));
    const past = async () => (await loadPastVerse(db, 'gen-001-01', day(10))) as Extract<LessonPage, { kind: 'past_verse' }>;
    const first = await past();
    expect(first.verseId).toBe('Ps.23.4');
    await markVerseShown(db, first.lessonId, first.verseId, day(9));
    expect((await past()).verseId).toBe('Ps.23.1');
  });
});

test('장의 절도 짧은 말씀의 지난 구절로 나오고, 장 레슨은 지난 구절로 시작하지 않는다', async () => {
  await completeLesson(db, lessonId(1), 100, [{ verseId: 'Ps.23.1', translationKo: '내 번역' }], day(8));
  expect(await loadOpening(db, 'gen-001-01', day(10))).toMatchObject({ kind: 'past_verse', verseId: 'Ps.23.1' });
  expect((await loadOpening(db, lessonId(2), day(10)))!.kind).toBe('reread');
  expect(await loadOpening(db, lessonId(1), day(10))).toBeNull();
});

describe('완독 레슨', () => {
  const VERSES = [1, 2, 3, 4, 5, 6].map((verse) => `Ps.23.${verse}`);
  const writes = (pages: LessonPage[]) => pages.filter((page) => page.kind === 'write');
  const compares = (pages: LessonPage[]) => pages.filter((page) => page.kind === 'compare');

  test('장 전체 읽기, 절마다 쓰기, 절마다 비교 순서이고 앞에 이어 읽기가 없다', async () => {
    const { pages } = await load(8);
    expect(pages.map((page) => page.kind)).toEqual(['read_chapter', ...Array(6).fill('write'), ...Array(6).fill('compare')]);
    expect(pageOf(pages, 'read_chapter').verses.map(({ verseId, excerpt }) => [verseId, excerpt.isPartial])).toEqual(
      VERSES.map((id) => [id, false]),
    );
    expect(writes(pages).map(({ excerpt, blanks }) => blanks.map(({ position }) => excerpt.tokens[position]))).toEqual([
      ['shepherd'], ['leads'], ['soul'], ['fear'], ['cup'], ['forever'],
    ]);
    // 카드로 배운 표현은 틀리면 복습으로 간다. cup은 카드가 없어 점수에만 넣는다.
    const withoutCard = writes(pages).filter(({ blanks }) => blanks[0]!.lexemeId === null);
    expect(withoutCard.map((page) => page.verseId)).toEqual(['Ps.23.5']);
    expect(compares(pages).map((page) => page.verseId)).toEqual(VERSES);
    expect(await loadOpening(db, lessonId(8), day(10))).toBeNull();
  });

  test('내 번역을 보여주고, 마치지 않은 레슨의 절은 모범 번역이라고 알린다', async () => {
    await completeLesson(db, lessonId(1), 100, [{ verseId: 'Ps.23.1', translationKo: '내 번역' }], day(8));
    await completeLesson(db, lessonId(4), 100, [{ verseId: 'Ps.23.4', translationKo: '앞부분' }], day(8));
    const { pages, todayVerse } = await load(8);
    expect(compares(pages)[0]).toMatchObject({ translation: '내 번역', isModel: false });
    expect(writes(pages)[0]).toMatchObject({ excerptKo: '내 번역' });
    expect(compares(pages)[1]).toMatchObject({ translation: expect.stringMatching(/^그분은/), isModel: true });
    expect(compares(pages)[3]).toMatchObject({ translation: '앞부분 주님의 막대기와 지팡이가 나를 위로한다.', isModel: true });
    expect(todayVerse.verses[0]).toMatchObject({ excerptKo: '내 번역', isModel: false });
  });

  test('마지막에 장 전체의 영어, 번역, 개역한글을 잇고, 그 전에는 개역한글이 없다', async () => {
    const { pages, todayVerse } = await load(8);
    expect(todayVerse.chapterTitle).toBe('시편 23편');
    expect(todayVerse.verses.map((verse) => verse.id)).toEqual(VERSES);
    for (const verse of todayVerse.verses) {
      expect(verse).toMatchObject({ excerpt: { isPartial: false }, koreanText: expect.stringMatching(/./), excerptKo: expect.stringMatching(/./) });
      expect(JSON.stringify(pages)).not.toContain(verse.koreanText);
    }
    expect(todayVerse.verses[0]!.koNote).toMatch(/여호와.*주님/);
  });

  test('마친 부분의 다음부터 이어 하고, 다시 보기로 한 절만 한 번 더 나온다', async () => {
    const { pages, todayVerse } = await load(8);
    const resume = (partsDone: number, retries: string[] = []) =>
      startFlow(pages, todayVerse, findResumePoint(pages, { partsDone, translations: {}, results: [], retries }));
    expect(resume(1).page).toMatchObject({ kind: 'write', verseId: 'Ps.23.1' });
    expect(resume(2, ['write Ps.23.3']).page).toMatchObject({ kind: 'compare', verseId: 'Ps.23.1' });
    expect(resume(3).page.kind).toBe('today_verse');

    // 2절과 5절만 다시 보기로 한다.
    const seen: string[] = [];
    let flow: LessonFlow | null = resume(2);
    while (flow) {
      const { page, isRetry }: LessonFlow = flow;
      if (isRetry) seen.push(keyOf(page)!);
      const again = !isRetry && page.kind === 'compare' && ['Ps.23.2', 'Ps.23.5'].includes(page.verseId);
      flow = advance(again ? markWrong(flow) : flow);
    }
    expect(seen).toEqual(['compare Ps.23.2', 'compare Ps.23.5']);
    expect(resume(3, seen)).toMatchObject({ isRetry: true, page: { kind: 'compare', verseId: 'Ps.23.2' } });
  });

  test('마쳐도 모음에 새 카드가 생기지 않고 앞에서 만든 번역이 그대로다', async () => {
    await completeLesson(db, lessonId(1), 100, [{ verseId: 'Ps.23.1', translationKo: '내 번역' }], day(8));
    const before = await loadMyVerses(db);
    const { pages } = await load(8);
    const verses = Object.entries(joinTranslations(pages, {})).map(([verseId, translationKo]) => ({ verseId, translationKo }));
    await completeLesson(db, lessonId(8), 100, verses, day(9));
    expect(await loadMyVerses(db)).toEqual(before);
  });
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
  expect(keyOf(pageOf(pages, 'write'))).toBe('write Ps.23.1');
  expect(joinTranslations(pages, saved.translations)).toEqual({ 'Ps.23.1': '가 나' });
});
