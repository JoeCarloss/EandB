import type { Db } from '../db/types';
import type { ExampleGenerator } from '../slm/example-generator';
import { parseStep, type Step } from './parse-step';
import { cutExcerpt } from './segment-verse';
import type { Lesson, LessonChunk, LessonPage, LessonVerse, Register, TodayVerse } from './types';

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

interface Word {
  /** 화면에 보일 말 */
  lemma: string;
  /** 소리로 읽을 말 */
  speechText: string;
  register: Register;
  koMeaning: string;
}

interface KoreanRow {
  verseId: string;
  koreanText: string;
  koNote: string | null;
}

/** 마지막 화면에만 쓰는 개역한글을 따로 읽는다. */
async function loadTodayVerses(db: Db, lessonId: string, verses: Map<string, LessonVerse>): Promise<TodayVerse[]> {
  const rows = await db.getAllAsync<KoreanRow>(
    `SELECT lv.verse_id AS verseId, t.text AS koreanText, lv.ko_note AS koNote
     FROM content.lesson_verse lv
     JOIN content.verse_text t ON t.verse_id = lv.verse_id AND t.translation_id = 'korrv'
     WHERE lv.lesson_id = ?`,
    [lessonId],
  );
  return [...verses.values()].map((verse) => {
    const korean = rows.find((row) => row.verseId === verse.id);
    if (!korean) throw new Error(`구절 "${verse.id}"의 개역한글이 없음`);
    return {
      id: verse.id,
      translationId: verse.translationId,
      excerpt: cutExcerpt(verse),
      excerptKo: verse.excerptKo,
      koreanText: korean.koreanText,
      koNote: korean.koNote,
    };
  });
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
  const wordOf = async (lexemeId: number): Promise<Word> => {
    const row = await db.getFirstAsync<Word>(
      `SELECT lemma, COALESCE(speech_text, lemma) AS speechText, register, ko_meaning AS koMeaning
       FROM content.lexeme WHERE id = ?`,
      [lexemeId],
    );
    if (!row) throw new Error(`표현 ${lexemeId}이 없음`);
    return row;
  };
  // 빈칸 문제에는 구절이 적혀 있지 않다. 구절이 하나인 레슨에서만 출처를 알 수 있다.
  const clozeVerse = verses.size === 1 ? [...verses.values()][0]! : null;

  const toPages = async (step: Step): Promise<LessonPage[]> => {
    switch (step.type) {
      case 'warmup':
        return Promise.all(
          step.cards.map(async (card) => {
            const { lemma, speechText, register } = await wordOf(card.lexemeId);
            return { kind: 'warmup' as const, ...card, lemma, speechText, register, canSkip: step.canSkip };
          }),
        );
      case 'decode': {
        const verse = verseOf(step.verseId);
        return [
          {
            kind: 'decode',
            verseId: verse.id,
            translationId: verse.translationId,
            excerpt: cutExcerpt(verse),
            minListens: step.minListens,
          },
        ];
      }
      case 'assemble':
        return step.tasks.map((task): LessonPage => {
          if (task.mode === 'translate_ko') {
            const verse = verseOf(task.verseId);
            const { mode: kind, ...rest } = task;
            return {
              kind,
              ...rest,
              translationId: verse.translationId,
              excerpt: cutExcerpt(verse),
              excerptKo: verse.excerptKo,
            };
          }
          if (task.mode === 'word_bank') {
            const verse = verseOf(task.verseId);
            return {
              kind: 'word_bank',
              verseId: verse.id,
              excerpt: cutExcerpt(verse),
              promptKo: verse.excerptKo,
              distractors: task.distractors,
            };
          }
          const { lexemeId, text, choices, answerIndex } = task;
          return {
            kind: 'cloze',
            translationId: clozeVerse?.translationId ?? null,
            isPartial: clozeVerse !== null && cutExcerpt(clozeVerse).isPartial,
            lexemeId,
            text,
            choices,
            answerIndex,
          };
        });
      case 'transfer': {
        const { lexemeId, isIdiom, text, answerTokens } = step;
        const { lemma, koMeaning } = await wordOf(lexemeId);
        return [
          {
            kind: 'example',
            lemma,
            idiomMeaning: isIdiom ? koMeaning : null,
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
  const todayVerse: LessonPage = { kind: 'today_verse', verses: await loadTodayVerses(db, lessonId, verses) };
  return { id: lessonId, titleKo: lesson.titleKo, pages, todayVerse };
}
