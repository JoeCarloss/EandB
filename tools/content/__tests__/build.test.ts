/** @jest-environment node */
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { buildContent } from '../build.ts';
import { assignLexemeIds, findMissingLemmas, validateLedger } from '../lexeme-ids.ts';
import type { ContentMeta, LessonSource, LexemeIdEntry } from '../types.ts';
import { validateLessons } from '../validate.ts';

const CONTENT = join(__dirname, '../../../content');
const LESSON = 'lessons/gen-001-01.json';

const read = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;
const loadLesson = () => read<LessonSource>(join(CONTENT, LESSON));
const meta = read<ContentMeta>(join(CONTENT, 'meta.json'));

describe('검증', () => {
  /** 정상 레슨을 망가뜨린 뒤 나오는 오류 */
  const errorsAfter = (breakIt: (lesson: LessonSource) => void) => {
    const lesson = loadLesson();
    breakIt(lesson);
    return validateLessons([lesson], meta);
  };
  const warmupCards = (lesson: LessonSource) => lesson.steps[0]!.payload.cards as { lemma: string }[];

  test('첫 레슨은 오류가 없다', () => {
    expect(errorsAfter(() => {})).toEqual([]);
  });

  test.each<[string, (lesson: LessonSource) => void, RegExp]>([
    ['토큰 범위가 문장을 벗어남', (l) => { l.chunks[3]!.token_end = 10; }, /토큰 범위 8~10/],
    ['토큰 범위가 음수', (l) => { l.chunks[0]!.token_start = -1; }, /토큰 범위 -1~2/],
    ['토큰 범위의 시작이 끝보다 큼', (l) => { l.chunks[0]!.token_start = 3; }, /토큰 범위 3~2/],
    ['surface가 토큰과 다름', (l) => { l.chunks[1]!.surface = 'create'; }, /"create"가 해당 위치의 토큰 "created"와 다름/],
    ['청크의 lemma가 없음', (l) => { l.chunks[1]!.lemma = 'creat'; }, /lemma "creat"/],
    ['관계의 lemma가 없음', (l) => { l.relations[0]!.to = 'sky'; }, /lemma "sky"/],
    ['예문의 lemma가 없음', (l) => { l.usage_examples.push({ ...l.usage_examples[0]!, lemma: 'begin' }); }, /lemma "begin"/],
    ['transfer 표현이 성경 전용', (l) => { l.lexemes[0]!.register = 'biblical'; }, /성경 전용/],
    ['transfer 표현에 검수된 예문이 없음', (l) => { l.usage_examples[0]!.status = 'draft'; }, /published 예문이 없음/],
    ['warmup 카드의 lemma가 없음', (l) => { warmupCards(l)[0]!.lemma = 'x'; }, /lemma "x"/],
    ['빈칸 문제의 target_lemma가 없음', (l) => { (l.steps[2]!.payload.tasks as { target_lemma?: string }[])[1]!.target_lemma = 'y'; }, /lemma "y"/],
    ['warmup 카드가 2개', (l) => { warmupCards(l).splice(2); }, /카드가 2개/],
    ['warmup 카드가 6개', (l) => { warmupCards(l).push(...warmupCards(l).slice(0, 2)); }, /카드가 6개/],
    ['핵심 표현에 warmup 카드가 없음', (l) => { warmupCards(l).splice(3); }, /"earth"에 복습에 쓸 warmup 카드가 없음/],
    ['warmup 단계가 없음', (l) => { l.steps.shift(); }, /카드가 0개/],
    ['스텝이 없는 구절을 참조', (l) => { l.steps[1]!.payload.verse_id = 'Gen.1.2'; }, /구절 "Gen.1.2"/],
    ['번역본이 없음', (l) => { l.lesson.translation_id = 'kjv'; }, /번역본 "kjv"/],
  ])('%s', (_name, breakIt, message) => {
    const errors = errorsAfter(breakIt);
    expect(errors).toContainEqual(expect.stringMatching(message));
  });

  test('카드 3개와 5개는 허용한다', () => {
    expect(errorsAfter((l) => { warmupCards(l).splice(3); l.chunks[3]!.is_core = false; })).toEqual([]);
    expect(errorsAfter((l) => { warmupCards(l).push(warmupCards(l)[0]!); })).toEqual([]);
  });

  test('다른 레슨에 정의된 표현을 참조할 수 있다', () => {
    const second = loadLesson();
    second.lesson.id = 'gen-001-02';
    second.lexemes = [];
    expect(validateLessons([loadLesson(), second], meta)).toEqual([]);
  });

  test('같은 표현의 뜻이 레슨마다 다르면 실패한다', () => {
    const second = loadLesson();
    second.lesson.id = 'gen-001-02';
    second.lexemes[1]!.ko_meaning = '다른 뜻';
    expect(validateLessons([loadLesson(), second], meta)).toEqual(['표현 "create"의 내용이 레슨마다 다름']);
  });
});

describe('ID 대장', () => {
  const ledger: LexemeIdEntry[] = [
    { id: 3, lemma: 'earth' },
    { id: 7, lemma: 'old', deprecated: true },
  ];

  test('기존 ID는 그대로 두고 새 표현에 최댓값 + 1을 발급한다', () => {
    expect(assignLexemeIds(ledger, ['light', 'earth', 'dark'])).toEqual([
      ...ledger,
      { id: 8, lemma: 'light' },
      { id: 9, lemma: 'dark' },
    ]);
  });

  test('사라진 표현을 찾고, deprecated는 허용한다', () => {
    expect(findMissingLemmas(ledger, ['light'])).toEqual([expect.stringContaining('"earth"(ID 3)')]);
    expect(findMissingLemmas(ledger, ['earth'])).toEqual([]);
  });

  test('중복된 ID와 lemma를 찾는다', () => {
    expect(validateLedger(ledger)).toEqual([]);
    expect(validateLedger([...ledger, { id: 3, lemma: 'earth' }])).toHaveLength(2);
  });
});

describe('빌드', () => {
  let dir: string;
  let output: string;
  const ledgerPath = () => join(dir, 'lexeme-ids.json');
  const query = (sql: string) => {
    const db = new DatabaseSync(output, { readOnly: true });
    try {
      return db.prepare(sql).all().map((row) => ({ ...row }));
    } finally {
      db.close();
    }
  };

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'content-'));
    output = join(dir, 'out', 'content.db');
    cpSync(CONTENT, dir, { recursive: true });
    writeFileSync(ledgerPath(), '[]');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  test('원본 내용이 DB에 들어간다', () => {
    buildContent(dir, output);
    const verse = loadLesson().verses[0]!;
    expect(query('SELECT key, value FROM meta ORDER BY key')).toEqual([
      { key: 'kg_version', value: '1' },
      { key: 'schema_version', value: '1' },
    ]);
    expect(query('SELECT text, tokens_json FROM verse_text')).toEqual([
      { text: verse.text, tokens_json: JSON.stringify(verse.tokens) },
    ]);
    expect(
      query('SELECT l.lemma, c.surface FROM chunk c JOIN lexeme l ON l.id = c.lexeme_id ORDER BY c.token_start'),
    ).toEqual(loadLesson().chunks.map(({ lemma, surface }) => ({ lemma, surface })));
    expect(query('SELECT type FROM lesson_step ORDER BY seq').map((row) => row.type)).toEqual([
      'warmup', 'decode', 'assemble', 'transfer',
    ]);
  });

  test('스텝의 lemma가 ID로 바뀐다', () => {
    buildContent(dir, output);
    const payloads = query('SELECT payload_json FROM lesson_step').map((row) => String(row.payload_json));
    expect(payloads.join()).not.toMatch(/lemma/);
    const [row] = query("SELECT id FROM lexeme WHERE lemma = 'in the beginning'");
    expect(JSON.parse(payloads[3]!).target_lexeme_id).toBe(row!.id);
  });

  test('두 번 빌드해도 ID와 대장이 같다', () => {
    buildContent(dir, output);
    const ids = query('SELECT id, lemma FROM lexeme ORDER BY id');
    const ledger = readFileSync(ledgerPath(), 'utf8');
    expect(ids).toHaveLength(5);

    expect(buildContent(dir, output).newLexemes).toEqual([]);
    expect(query('SELECT id, lemma FROM lexeme ORDER BY id')).toEqual(ids);
    expect(readFileSync(ledgerPath(), 'utf8')).toBe(ledger);
  });

  test('앞 순서에 새 레슨을 넣어도 기존 ID가 유지된다', () => {
    buildContent(dir, output);
    const before = query('SELECT id, lemma FROM lexeme ORDER BY id');
    const lesson = loadLesson();
    lesson.lesson.id = 'aaa';
    lesson.lexemes.unshift({ lemma: 'light', kind: 'word', ko_meaning: '빛' });
    writeFileSync(join(dir, 'lessons/aaa.json'), JSON.stringify(lesson));

    buildContent(dir, output);
    expect(query('SELECT id, lemma FROM lexeme ORDER BY id')).toEqual([...before, { id: 6, lemma: 'light' }]);
  });

  test('검증에 실패하면 기존 DB와 대장이 그대로 남는다', () => {
    buildContent(dir, output);
    const db = readFileSync(output);
    const ledger = readFileSync(ledgerPath(), 'utf8');
    const lesson = loadLesson();
    lesson.lexemes.push({ lemma: 'light', kind: 'word', ko_meaning: '빛' });
    lesson.chunks[0]!.token_end = 99;
    writeFileSync(join(dir, LESSON), JSON.stringify(lesson));

    expect(() => buildContent(dir, output)).toThrow('콘텐츠 검증 실패 (1건)');
    expect(readFileSync(output).equals(db)).toBe(true);
    expect(readFileSync(ledgerPath(), 'utf8')).toBe(ledger);
    expect(existsSync(`${output}.tmp`)).toBe(false);
  });

  test('DB를 만들다 실패해도 기존 DB와 대장이 그대로 남는다', () => {
    buildContent(dir, output);
    const db = readFileSync(output);
    const ledger = readFileSync(ledgerPath(), 'utf8');
    const lesson = loadLesson();
    lesson.lexemes.push({ lemma: 'light', kind: 'word' } as LessonSource['lexemes'][number]);
    writeFileSync(join(dir, LESSON), JSON.stringify(lesson));

    expect(() => buildContent(dir, output)).toThrow();
    expect(readFileSync(output).equals(db)).toBe(true);
    expect(readFileSync(ledgerPath(), 'utf8')).toBe(ledger);
    expect(existsSync(`${output}.tmp`)).toBe(false);
  });

  test('대장 파일이 없으면 새로 만들지 않고 실패한다', () => {
    rmSync(ledgerPath());
    expect(() => buildContent(dir, output)).toThrow('lexeme-ids.json');
  });
});
