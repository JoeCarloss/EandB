/** @jest-environment node */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { buildContent, type BuildOptions } from '../build.ts';
import { addLessonIds, validateLessonIds } from '../lesson-ids.ts';
import { assignLexemeIds, findMissingLemmas, validateLedger, validateRetired } from '../lexeme-ids.ts';
import { buildRelease } from '../release.ts';
import { parseLines, parseOsis, toOsis } from '../source-texts.ts';
import { approveAll, sourceTextsFrom } from '../test-support/content-fixtures.ts';
import type { LessonSource, LexemeIdEntry } from '../types.ts';

const CONTENT = join(__dirname, '../../../content');
const LESSON = 'lessons/gen-001-01.json';

const read = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;
const loadLesson = () => read<LessonSource>(join(CONTENT, LESSON));
const sourceTexts = sourceTextsFrom(CONTENT);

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

  test('폐기한 표현은 정의를 보관하고 레슨에서 쓰지 않아야 한다', () => {
    const old = { lemma: 'old', kind: 'word', ko_meaning: '오래된' } as const;
    expect(validateRetired(ledger, [old], ['earth'])).toEqual([]);
    expect(validateRetired(ledger, [], ['earth'])).toEqual([expect.stringContaining('정의가 retired-lexemes.json에 없음')]);
    expect(validateRetired(ledger, [old], ['earth', 'old'])).toEqual([expect.stringContaining('레슨에서 쓰고 있음')]);
    expect(validateRetired([ledger[0]!], [old], ['earth'])).toEqual([
      expect.stringContaining('deprecated로 표시되지 않음'),
    ]);
  });
});

describe('레슨 ID 대장', () => {
  const ledger = [{ id: 'a' }, { id: 'b', deprecated: true }];

  test('새 레슨만 뒤에 붙인다', () => {
    expect(addLessonIds(ledger, ['c', 'a'])).toEqual([...ledger, { id: 'c' }]);
  });

  test('사라진 레슨, 다시 쓴 폐기 ID, 중복을 찾는다', () => {
    expect(validateLessonIds(ledger, ['a', 'c'])).toEqual([]);
    expect(validateLessonIds(ledger, ['c'])).toEqual([expect.stringContaining('"a"가 레슨에 없음')]);
    expect(validateLessonIds(ledger, ['a', 'b'])).toEqual([expect.stringContaining('폐기한 "b"')]);
    expect(validateLessonIds([...ledger, { id: 'a' }], ['a'])).toEqual([expect.stringContaining('중복')]);
  });
});

describe('성경 원본 읽기', () => {
  test('절 좌표를 OSIS로 바꾸고, 쓰지 않는 책은 뺀다', () => {
    expect(['GEN 1:1', 'MAT 5:13', '1CO 13:4', 'PSA 23:1', 'JHN 8:32', 'TOB 1:1', ''].map(toOsis)).toEqual([
      'Gen.1.1', 'Matt.5.13', '1Cor.13.4', 'Ps.23.1', 'John.8.32', null, null,
    ]);
  });

  test('줄을 맞춰 읽고, 합쳐진 절과 빈 절은 뺀다', () => {
    expect([...parseLines('GEN 1:1\nGEN 1:2\nGEN 1:3\n', 'a b\n<range>\n\n')]).toEqual([['Gen.1.1', 'a b']]);
    expect(() => parseLines('GEN 1:1\n', 'a')).toThrow('줄 수가 다름');
  });

  test('OSIS 본문을 그대로 읽고, 본문에 태그가 있으면 실패한다', () => {
    expect([...parseOsis('<verse osisID="Gen.1.1">태초에 &amp; 땅</verse>')]).toEqual([['Gen.1.1', '태초에 & 땅']]);
    expect(() => parseOsis('<verse osisID="Gen.1.1">가<note>나</note></verse>')).toThrow('태그가 있음');
  });
});

describe('빌드', () => {
  let dir: string;
  let output: string;
  const ledgerPath = () => join(dir, 'lexeme-ids.json');
  const build = (options: BuildOptions = {}) =>
    buildContent(dir, output, { allowUnapproved: true, sourceTexts, ...options });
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
    writeFileSync(join(dir, 'lesson-ids.json'), '[]');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  test('원본 내용이 DB에 들어간다', () => {
    build();
    const verse = loadLesson().verses[0]!;
    expect(query("SELECT key, value FROM meta WHERE key <> 'unapproved' ORDER BY key")).toEqual([
      { key: 'kg_version', value: '1' },
      { key: 'schema_version', value: '5' },
    ]);
    expect(query("SELECT translation_id, text, tokens_json FROM verse_text WHERE verse_id = 'Gen.1.1'")).toEqual([
      { translation_id: 'engwebp', text: verse.text, tokens_json: JSON.stringify(verse.tokens) },
      { translation_id: 'korrv', text: verse.krv, tokens_json: null },
    ]);
    const matthew = read<LessonSource>(join(CONTENT, 'lessons/matt-005-13.json')).verses[0]!;
    const ofMatthew = (table: string, columns: string, order: string) =>
      query(`SELECT ${columns} FROM ${table} WHERE lesson_id = 'matt-005-13' ORDER BY ${order}`);
    expect(ofMatthew('lesson_part', 'token_start, token_end, excerpt_ko', 'seq')).toEqual(matthew.parts);
    expect(ofMatthew('lesson_gloss', 'token_start, token_end, ko_meaning', 'token_start')).toEqual(matthew.glosses);
    expect(ofMatthew('lesson_verse', 'translation_id, excerpt_ko', 'seq')).toEqual([
      { translation_id: 'engbsb', excerpt_ko: matthew.parts.map((part) => part.excerpt_ko).join(' ') },
    ]);
    expect(
      query(`SELECT l.lemma, c.surface FROM chunk c JOIN lexeme l ON l.id = c.lexeme_id
             JOIN verse_text t ON t.id = c.verse_text_id WHERE t.verse_id = 'Gen.1.1' ORDER BY c.token_start`),
    ).toEqual(loadLesson().chunks.map(({ lemma, surface }) => ({ lemma, surface })));
    expect(
      query("SELECT type FROM lesson_step WHERE lesson_id = 'gen-001-01' ORDER BY seq").map((row) => row.type),
    ).toEqual(['decode', 'warmup', 'assemble', 'recall', 'transfer']);
    expect(query('SELECT id, seq, kind FROM path ORDER BY seq')).toEqual([
      { id: 'comfort-courage', seq: 1, kind: 'topic' },
      { id: 'love-wisdom', seq: 2, kind: 'topic' },
      { id: 'ps-023', seq: 3, kind: 'chapter' },
    ]);
    expect(
      query("SELECT lesson_id, token_start, token_end FROM lesson_verse WHERE verse_id IN ('Gen.1.1', 'Ps.23.4') ORDER BY 1"),
    ).toEqual([
      { lesson_id: 'gen-001-01', token_start: 0, token_end: 9 },
      { lesson_id: 'ps-023-04', token_start: 0, token_end: 21 },
      { lesson_id: 'ps-023-05', token_start: 22, token_end: 29 },
    ]);
  });

  test('생략한 영어 보기를 채운다', () => {
    const path = join(dir, 'lessons/matt-005-13.json');
    const lesson = read<LessonSource>(path);
    const step = lesson.steps.find((item) => item.type === 'warmup')!;
    delete step.payload.cards[1]!.choices_en;
    writeFileSync(path, JSON.stringify(lesson));
    build();
    const [, warmup] = query(
      "SELECT payload_json FROM lesson_step WHERE lesson_id = 'matt-005-13' ORDER BY seq",
    ).map((row) => JSON.parse(String(row.payload_json)));
    expect(warmup.cards[1].choices_en).toEqual(['earth', 'create', 'salt', 'lose']);
  });

  test('소리로 읽을 말을 넣는다', () => {
    const lesson = loadLesson();
    lesson.lexemes.push({ lemma: 'set ~ free', kind: 'chunk', ko_meaning: '놓아주다', speech_text: 'set free' });
    writeFileSync(join(dir, LESSON), JSON.stringify(lesson));
    build();
    expect(query('SELECT lemma, speech_text FROM lexeme WHERE speech_text IS NOT NULL')).toEqual([
      { lemma: 'set ~ free', speech_text: 'set free' },
    ]);
  });

  test('승인하지 않은 레슨은 개발용으로만 만들고 표시를 남긴다', () => {
    const unapproved = "SELECT value FROM meta WHERE key = 'unapproved'";
    expect(() => build({ allowUnapproved: false })).toThrow('최종 승인이 없음');
    expect(existsSync(output)).toBe(false);
    expect(() => buildRelease(dir, join(dir, 'release'), 'https://x', sourceTexts)).toThrow('최종 승인이 없음');
    build();
    expect(query(unapproved)).toEqual([{ value: '1' }]);

    approveAll(dir);
    build({ allowUnapproved: false });
    expect(query(unapproved)).toEqual([]);
  });

  test('원본 파일이 없으면 실패한다', () => {
    rmSync(join(dir, 'source'), { recursive: true, force: true });
    expect(() => buildContent(dir, output, { allowUnapproved: true })).toThrow('npm run fetch:sources');
  });

  test('원본 파일이 기록한 해시와 다르면 실패한다', () => {
    mkdirSync(join(dir, 'source'), { recursive: true });
    writeFileSync(join(dir, 'source/vref.txt'), 'GEN 1:1');
    expect(() => buildContent(dir, output, { allowUnapproved: true })).toThrow('해시가 sources.json과 다름');
  });

  test('레슨 파일을 지우거나 ID를 바꾸면 실패한다', () => {
    build();
    const lesson = loadLesson();
    lesson.lesson.id = 'gen-1-1';
    writeFileSync(join(dir, LESSON), JSON.stringify(lesson));
    expect(() => build()).toThrow('"gen-001-01"가 레슨에 없음');
    rmSync(join(dir, LESSON));
    expect(() => build()).toThrow('"gen-001-01"가 레슨에 없음');
  });

  test('스텝의 lemma가 ID로 바뀐다', () => {
    build();
    const payloads = query("SELECT payload_json FROM lesson_step WHERE lesson_id = 'gen-001-01' ORDER BY seq").map((row) => String(row.payload_json));
    expect(payloads.join()).not.toMatch(/lemma/);
    const [row] = query("SELECT id FROM lexeme WHERE lemma = 'in the beginning'");
    expect(JSON.parse(payloads[4]!).target_lexeme_id).toBe(row!.id);
  });

  test('두 번 빌드해도 ID와 대장이 같다', () => {
    build();
    const ids = query('SELECT id, lemma FROM lexeme ORDER BY id');
    const ledger = readFileSync(ledgerPath(), 'utf8');
    expect(ids).toHaveLength(41);

    expect(build().newLexemes).toEqual([]);
    expect(query('SELECT id, lemma FROM lexeme ORDER BY id')).toEqual(ids);
    expect(readFileSync(ledgerPath(), 'utf8')).toBe(ledger);
  });

  test('앞 순서에 새 레슨을 넣어도 기존 ID가 유지된다', () => {
    build();
    const before = query('SELECT id, lemma FROM lexeme ORDER BY id');
    const lesson = loadLesson();
    lesson.lesson.id = 'aaa';
    lesson.lesson.seq = 2;
    lesson.lexemes.unshift({ lemma: 'light', kind: 'word', ko_meaning: '빛' });
    writeFileSync(join(dir, 'lessons/aaa.json'), JSON.stringify(lesson));

    build();
    expect(query('SELECT id, lemma FROM lexeme ORDER BY id')).toEqual([...before, { id: 42, lemma: 'light' }]);
  });

  test('검증에 실패하면 기존 DB와 대장이 그대로 남는다', () => {
    build();
    const db = readFileSync(output);
    const ledger = readFileSync(ledgerPath(), 'utf8');
    const lesson = loadLesson();
    lesson.lexemes.push({ lemma: 'light', kind: 'word', ko_meaning: '빛' });
    lesson.chunks[0]!.token_end = 99;
    writeFileSync(join(dir, LESSON), JSON.stringify(lesson));

    expect(() => build()).toThrow('콘텐츠 검증 실패');
    expect(readFileSync(output).equals(db)).toBe(true);
    expect(readFileSync(ledgerPath(), 'utf8')).toBe(ledger);
    expect(existsSync(`${output}.tmp`)).toBe(false);
  });

  test('DB를 만들다 실패해도 기존 DB와 대장이 그대로 남는다', () => {
    build();
    const db = readFileSync(output);
    const ledger = readFileSync(ledgerPath(), 'utf8');
    const lesson = loadLesson();
    lesson.lexemes.push({ lemma: 'light', kind: 'word' } as LessonSource['lexemes'][number]);
    writeFileSync(join(dir, LESSON), JSON.stringify(lesson));

    expect(() => build()).toThrow();
    expect(readFileSync(output).equals(db)).toBe(true);
    expect(readFileSync(ledgerPath(), 'utf8')).toBe(ledger);
    expect(existsSync(`${output}.tmp`)).toBe(false);
  });

  test('대장 파일이 없으면 새로 만들지 않고 실패한다', () => {
    rmSync(ledgerPath());
    expect(() => build()).toThrow('lexeme-ids.json');
  });
});
