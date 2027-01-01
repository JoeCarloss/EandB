import type { Db } from '../db/types';
import type { ExampleGenerator } from '../slm/example-generator';
import { parseStep, type Step } from './parse-step';
import type { Lesson, LessonChunk, LessonPage, LessonVerse } from './types';

interface VerseRow {
  id: string;
  textId: number;
  text: string;
  tokensJson: string;
  koGloss: string | null;
}

async function loadVerses(db: Db, lessonId: string): Promise<Map<string, LessonVerse>> {
  const rows = await db.getAllAsync<VerseRow>(
    `SELECT t.verse_id AS id, t.id AS textId, t.text, t.tokens_json AS tokensJson, t.ko_gloss AS koGloss
     FROM content.lesson l
     JOIN content.lesson_verse lv ON lv.lesson_id = l.id
     JOIN content.verse_text t ON t.verse_id = lv.verse_id AND t.translation_id = l.translation_id
     WHERE l.id = ? ORDER BY lv.seq`,
    [lessonId],
  );
  const verses = new Map<string, LessonVerse>();
  for (const row of rows) {
    const chunks = await db.getAllAsync<Omit<LessonChunk, 'isCore'> & { isCore: number }>(
      `SELECT c.lexeme_id AS lexemeId, x.lemma, x.ko_meaning AS koMeaning, c.note_ko AS noteKo,
              c.token_start AS tokenStart, c.token_end AS tokenEnd, c.is_core AS isCore
       FROM content.chunk c JOIN content.lexeme x ON x.id = c.lexeme_id
       WHERE c.verse_text_id = ? ORDER BY c.token_start`,
      [row.textId],
    );
    verses.set(row.id, {
      id: row.id,
      text: row.text,
      tokens: JSON.parse(row.tokensJson) as string[],
      koGloss: row.koGloss ?? '',
      chunks: chunks.map((chunk) => ({ ...chunk, isCore: chunk.isCore === 1 })),
    });
  }
  return verses;
}

/** 레슨을 읽어 화면 순서대로 펼친다. 중간에 막히지 않도록 필요한 것을 시작 전에 모두 불러온다. */
export async function loadLesson(
  db: Db,
  examples: ExampleGenerator,
  lessonId: string,
): Promise<Lesson> {
  const lesson = await db.getFirstAsync<{ titleKo: string }>(
    'SELECT title_ko AS titleKo FROM content.lesson WHERE id = ?',
    [lessonId],
  );
  if (!lesson) throw new Error(`레슨 "${lessonId}"가 없음`);

  const verses = await loadVerses(db, lessonId);
  const verseOf = (id: string): LessonVerse => {
    const verse = verses.get(id);
    if (!verse) throw new Error(`구절 "${id}"가 없음`);
    return verse;
  };
  const lemmaOf = async (lexemeId: number): Promise<string> => {
    const row = await db.getFirstAsync<{ lemma: string }>(
      'SELECT lemma FROM content.lexeme WHERE id = ?',
      [lexemeId],
    );
    if (!row) throw new Error(`표현 ${lexemeId}이 없음`);
    return row.lemma;
  };

  const toPages = async (step: Step): Promise<LessonPage[]> => {
    switch (step.type) {
      case 'warmup':
        return Promise.all(
          step.cards.map(async (card) => ({
            kind: 'warmup' as const,
            ...card,
            lemma: await lemmaOf(card.lexemeId),
            canSkip: step.canSkip,
          })),
        );
      case 'decode':
        return [
          {
            kind: 'decode',
            verse: verseOf(step.verseId),
            glossHidden: step.glossHidden,
            minListens: step.minListens,
          },
        ];
      case 'assemble':
        return step.tasks.map((task): LessonPage => {
          if (task.mode === 'word_bank') {
            const { promptKo, distractors } = task;
            return { kind: 'word_bank', verse: verseOf(task.verseId), promptKo, distractors };
          }
          const { lexemeId, text, choices, answerIndex } = task;
          return { kind: 'cloze', lexemeId, text, choices, answerIndex };
        });
      case 'transfer': {
        const { lexemeId, text, answerTokens } = step;
        return [
          {
            kind: 'example',
            lemma: await lemmaOf(lexemeId),
            example: await examples.generate({ lexemeId }),
          },
          { kind: 'transfer_check', lexemeId, text, answerTokens },
        ];
      }
    }
  };

  const rows = await db.getAllAsync<{ type: string; payloadJson: string }>(
    `SELECT type, payload_json AS payloadJson FROM content.lesson_step
     WHERE lesson_id = ? ORDER BY seq`,
    [lessonId],
  );
  const pages: LessonPage[] = [];
  for (const row of rows) pages.push(...(await toPages(parseStep(row.type, row.payloadJson))));
  return { id: lessonId, titleKo: lesson.titleKo, pages };
}
