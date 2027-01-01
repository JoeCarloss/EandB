import type { Db } from '../db/types';
import type { ExampleGenerator } from '../slm/example-generator';
import { parseStep, type Step } from './parse-step';
import { cutExcerpt } from './segment-verse';
import type { Lesson, LessonChunk, LessonPage, LessonVerse } from './types';

interface VerseRow {
  id: string;
  translationId: string;
  textId: number;
  text: string;
  tokensJson: string;
  tokenStart: number;
  tokenEnd: number;
  excerptKo: string;
}

async function loadVerses(db: Db, lessonId: string): Promise<Map<string, LessonVerse>> {
  const rows = await db.getAllAsync<VerseRow>(
    `SELECT lv.verse_id AS id, lv.translation_id AS translationId, t.id AS textId, t.text,
            t.tokens_json AS tokensJson, lv.token_start AS tokenStart, lv.token_end AS tokenEnd,
            lv.excerpt_ko AS excerptKo
     FROM content.lesson_verse lv
     JOIN content.verse_text t ON t.verse_id = lv.verse_id AND t.translation_id = lv.translation_id
     WHERE lv.lesson_id = ? ORDER BY lv.seq`,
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
      translationId: row.translationId,
      text: row.text,
      tokens: JSON.parse(row.tokensJson) as string[],
      excerpt: { tokenStart: row.tokenStart, tokenEnd: row.tokenEnd },
      excerptKo: row.excerptKo,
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
  /** 화면에 보일 말과 소리로 읽을 말 */
  const wordOf = async (lexemeId: number): Promise<{ lemma: string; speechText: string }> => {
    const row = await db.getFirstAsync<{ lemma: string; speechText: string }>(
      'SELECT lemma, COALESCE(speech_text, lemma) AS speechText FROM content.lexeme WHERE id = ?',
      [lexemeId],
    );
    if (!row) throw new Error(`표현 ${lexemeId}이 없음`);
    return row;
  };
  // 빈칸 문제에는 구절이 적혀 있지 않다. 구절이 하나인 레슨에서만 번역본을 알 수 있다.
  const clozeTranslation = verses.size === 1 ? [...verses.values()][0]!.translationId : null;

  const toPages = async (step: Step): Promise<LessonPage[]> => {
    switch (step.type) {
      case 'warmup':
        return Promise.all(
          step.cards.map(async (card) => ({
            kind: 'warmup' as const,
            ...card,
            ...(await wordOf(card.lexemeId)),
            canSkip: step.canSkip,
          })),
        );
      case 'decode':
        return [
          {
            kind: 'decode',
            verse: verseOf(step.verseId),
            minListens: step.minListens,
          },
        ];
      case 'assemble':
        return step.tasks.map((task): LessonPage => {
          if (task.mode === 'word_bank') {
            const verse = verseOf(task.verseId);
            return {
              kind: 'word_bank',
              excerpt: cutExcerpt(verse),
              promptKo: verse.excerptKo,
              distractors: task.distractors,
            };
          }
          const { lexemeId, text, choices, answerIndex } = task;
          return { kind: 'cloze', translationId: clozeTranslation, lexemeId, text, choices, answerIndex };
        });
      case 'transfer': {
        const { lexemeId, text, answerTokens } = step;
        return [
          {
            kind: 'example',
            lemma: (await wordOf(lexemeId)).lemma,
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
