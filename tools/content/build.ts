import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { assignLexemeIds, findMissingLemmas, validateLedger } from './lexeme-ids.ts';
import { SCHEMA_SQL, SCHEMA_VERSION } from './schema.ts';
import type { ContentMeta, LessonSource, LexemeIdEntry } from './types.ts';
import { findChunkVerse, validateLessons } from './validate.ts';

function readJson<T>(path: string): T {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T;
  } catch (error) {
    throw new Error(`${path}를 읽을 수 없음: ${(error as Error).message}`);
  }
}

/** 스텝 payload의 lemma 참조를 lexeme ID로 바꾼다. 앱은 ID만 사용한다. */
export function replaceLemmas(value: unknown, idOf: (lemma: string) => number): unknown {
  if (Array.isArray(value)) return value.map((item) => replaceLemmas(item, idOf));
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => {
      if (key === 'lemma' && typeof child === 'string') return ['lexeme_id', idOf(child)];
      if (key === 'target_lemma' && typeof child === 'string') return ['target_lexeme_id', idOf(child)];
      return [key, replaceLemmas(child, idOf)];
    }),
  );
}

function writeDatabase(
  path: string,
  sources: LessonSource[],
  meta: ContentMeta,
  ledger: LexemeIdEntry[],
): void {
  const entries = new Map(ledger.map((entry) => [entry.lemma, entry]));
  const idOf = (lemma: string): number => {
    const entry = entries.get(lemma);
    if (!entry) throw new Error(`"${lemma}"의 ID가 없음`);
    return entry.id;
  };

  const db = new DatabaseSync(path);
  try {
    db.exec('PRAGMA foreign_keys = ON');
    db.exec('BEGIN');
    db.exec(SCHEMA_SQL);

    const insertMeta = db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)');
    insertMeta.run('kg_version', String(meta.kg_version));
    insertMeta.run('schema_version', String(SCHEMA_VERSION));

    const insertTranslation = db.prepare(
      'INSERT INTO translation (id, name, lang, license_type, attribution) VALUES (?, ?, ?, ?, ?)',
    );
    for (const t of meta.translations) {
      insertTranslation.run(t.id, t.name, t.lang, t.license_type, t.attribution);
    }

    // 표현을 먼저 모두 넣는다. 다른 레슨에 정의된 표현을 참조할 수 있기 때문이다.
    // 여러 레슨에 나온 같은 항목은 내용이 같다는 것을 검증했으므로 한 번만 넣는다.
    const insertLexeme = db.prepare(
      `INSERT OR IGNORE INTO lexeme (id, lemma, kind, pos, cefr, register, ko_meaning, audio_url, deprecated)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const lexeme of sources.flatMap((source) => source.lexemes)) {
      insertLexeme.run(
        idOf(lexeme.lemma),
        lexeme.lemma,
        lexeme.kind,
        lexeme.pos ?? null,
        lexeme.cefr ?? null,
        lexeme.register ?? 'everyday',
        lexeme.ko_meaning,
        lexeme.audio_url ?? null,
        entries.get(lexeme.lemma)?.deprecated ? 1 : 0,
      );
    }

    const insertVerse = db.prepare(
      'INSERT OR IGNORE INTO verse (id, book, chapter, verse) VALUES (?, ?, ?, ?)',
    );
    const insertVerseText = db.prepare(
      `INSERT INTO verse_text (verse_id, translation_id, text, tokens_json, audio_url, ko_gloss)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    const findVerseText = db.prepare(
      'SELECT id FROM verse_text WHERE verse_id = ? AND translation_id = ?',
    );
    const insertRelation = db.prepare(
      'INSERT OR IGNORE INTO lexeme_relation (from_id, to_id, type) VALUES (?, ?, ?)',
    );
    const findChunk = db.prepare(
      'SELECT 1 FROM chunk WHERE verse_text_id = ? AND lexeme_id = ? AND token_start = ? AND token_end = ?',
    );
    const insertChunk = db.prepare(
      `INSERT INTO chunk (verse_text_id, lexeme_id, surface, token_start, token_end, is_core, note_ko)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertExample = db.prepare(
      `INSERT INTO usage_example (lexeme_id, text, ko_gloss, audio_url, source, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    const insertLesson = db.prepare(
      `INSERT INTO lesson (id, translation_id, path_id, seq, title_ko, est_seconds)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    const insertLessonVerse = db.prepare(
      'INSERT INTO lesson_verse (lesson_id, verse_id, seq) VALUES (?, ?, ?)',
    );
    const insertStep = db.prepare(
      'INSERT INTO lesson_step (lesson_id, seq, type, payload_json) VALUES (?, ?, ?, ?)',
    );

    for (const source of sources) {
      const { lesson } = source;
      insertLesson.run(
        lesson.id,
        lesson.translation_id,
        lesson.path_id,
        lesson.seq,
        lesson.title_ko,
        lesson.est_seconds ?? null,
      );

      const verseTextIds = new Map<string, number>();
      source.verses.forEach((verse, index) => {
        const [book, chapter, number] = verse.verse_id.split('.');
        insertVerse.run(verse.verse_id, book, Number(chapter), Number(number));
        const existing = findVerseText.get(verse.verse_id, lesson.translation_id);
        const verseTextId =
          existing?.id ??
          insertVerseText.run(
            verse.verse_id,
            lesson.translation_id,
            verse.text,
            JSON.stringify(verse.tokens),
            verse.audio_url ?? null,
            verse.ko_gloss ?? null,
          ).lastInsertRowid;
        verseTextIds.set(verse.verse_id, Number(verseTextId));
        insertLessonVerse.run(lesson.id, verse.verse_id, index + 1);
      });

      for (const relation of source.relations) {
        insertRelation.run(idOf(relation.from), idOf(relation.to), relation.type);
      }

      for (const chunk of source.chunks) {
        const verseTextId = verseTextIds.get(findChunkVerse(source, chunk)!.verse_id)!;
        const position = [verseTextId, idOf(chunk.lemma), chunk.token_start, chunk.token_end] as const;
        if (findChunk.get(...position)) continue;
        insertChunk.run(
          verseTextId,
          idOf(chunk.lemma),
          chunk.surface,
          chunk.token_start,
          chunk.token_end,
          chunk.is_core === false ? 0 : 1,
          chunk.note_ko ?? null,
        );
      }

      for (const example of source.usage_examples) {
        insertExample.run(
          idOf(example.lemma),
          example.text,
          example.ko_gloss,
          example.audio_url ?? null,
          example.source,
          example.status,
        );
      }

      source.steps.forEach((step, index) => {
        insertStep.run(lesson.id, index + 1, step.type, JSON.stringify(replaceLemmas(step.payload, idOf)));
      });
    }

    db.exec('COMMIT');
  } finally {
    db.close();
  }
}

export interface BuildResult {
  lessons: number;
  lexemes: number;
  newLexemes: LexemeIdEntry[];
}

/** contentDir의 원본을 검증하고 outputPath에 content.db를 만든다. 오류가 있으면 아무것도 바꾸지 않는다. */
export function buildContent(contentDir: string, outputPath: string): BuildResult {
  const lessonsDir = join(contentDir, 'lessons');
  const ledgerPath = join(contentDir, 'lexeme-ids.json');
  const meta = readJson<ContentMeta>(join(contentDir, 'meta.json'));
  // 대장이 없을 때 새로 만들면 모든 ID가 다시 발급되므로, 파일이 없으면 실패하게 둔다.
  const ledger = readJson<LexemeIdEntry[]>(ledgerPath);
  const sources = readdirSync(lessonsDir)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => readJson<LessonSource>(join(lessonsDir, name)));

  const lemmas = new Set(sources.flatMap((source) => source.lexemes.map((lexeme) => lexeme.lemma)));
  const errors = [
    ...(sources.length === 0 ? [`${lessonsDir}에 레슨이 없음`] : []),
    ...validateLedger(ledger),
    ...findMissingLemmas(ledger, lemmas),
    ...validateLessons(sources, meta),
  ];
  if (errors.length > 0) {
    throw new Error(`콘텐츠 검증 실패 (${errors.length}건)\n- ${errors.join('\n- ')}`);
  }

  const nextLedger = assignLexemeIds(ledger, lemmas);
  const newLexemes = nextLedger.slice(ledger.length);

  mkdirSync(dirname(outputPath), { recursive: true });
  const temporaryPath = `${outputPath}.tmp`;
  rmSync(temporaryPath, { force: true });
  try {
    writeDatabase(temporaryPath, sources, meta, nextLedger);
    // 대장을 먼저 저장한다. 반대 순서면 대장에 없는 ID가 든 DB가 남을 수 있다.
    if (newLexemes.length > 0) {
      const lines = nextLedger.map((entry) => `  ${JSON.stringify(entry)}`);
      writeFileSync(ledgerPath, `[\n${lines.join(',\n')}\n]\n`);
    }
    renameSync(temporaryPath, outputPath);
  } finally {
    if (existsSync(temporaryPath)) rmSync(temporaryPath);
  }

  return { lessons: sources.length, lexemes: lemmas.size, newLexemes };
}
