import type { Db } from '../db/types';
import type { ExampleGenerator } from '../slm/example-generator';
import { parseStep, type Step } from './parse-step';
import { cutExcerpt, cutPhrases } from './segment-verse';
import type {
  Gloss,
  Lesson,
  LessonChunk,
  LessonPage,
  LessonVerse,
  Register,
  TodayVerse,
  VersePart,
  VerseRange,
} from './types';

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
    const parts = await db.getAllAsync<LessonVerse['parts'][number]>(
      `SELECT token_start AS tokenStart, token_end AS tokenEnd, excerpt_ko AS excerptKo
       FROM content.lesson_part WHERE lesson_id = ? AND verse_id = ? ORDER BY seq`,
      [lessonId, row.id],
    );
    const glosses = await db.getAllAsync<Gloss>(
      `SELECT ko_meaning AS koMeaning, token_start AS tokenStart, token_end AS tokenEnd
       FROM content.lesson_gloss WHERE lesson_id = ? AND verse_id = ? ORDER BY token_start`,
      [lessonId, row.id],
    );
    verses.set(row.id, {
      id: row.id,
      translationId: row.translationId,
      text: row.text,
      tokens: JSON.parse(row.tokensJson) as string[],
      range: { tokenStart: row.tokenStart, tokenEnd: row.tokenEnd },
      excerptKo: row.excerptKo,
      parts,
      glosses,
      chunks: chunks.map((chunk) => ({ ...chunk, isCore: chunk.isCore === 1 })),
    });
  }
  return verses;
}

const toVersePart = (verse: LessonVerse, range: VerseRange = verse.range): VersePart => ({
  verseId: verse.id,
  translationId: verse.translationId,
  excerpt: cutExcerpt(verse, range),
});

/** 같은 장에서 이 레슨보다 앞선 레슨. 배우는 순서대로 */
const loadEarlierLessons = (db: Db, lessonId: string) =>
  db.getAllAsync<{ id: string }>(
    `SELECT e.id FROM content.lesson e JOIN content.lesson l ON l.path_id = e.path_id AND e.seq < l.seq
     WHERE l.id = ? ORDER BY e.seq`,
    [lessonId],
  );

/** 장의 첫 절부터 앞 레슨까지 배운 곳. 나눈 절은 배운 부분을 하나로 잇는다. 첫 레슨이면 빈 배열 */
export async function loadChapterSoFar(db: Db, lessonId: string): Promise<VersePart[]> {
  const learned = new Map<string, LessonVerse>();
  for (const { id } of await loadEarlierLessons(db, lessonId)) {
    for (const verse of (await loadVerses(db, id)).values()) {
      const before = learned.get(verse.id);
      learned.set(
        verse.id,
        before
          ? {
              ...verse,
              range: { tokenStart: before.range.tokenStart, tokenEnd: verse.range.tokenEnd },
              glosses: [...before.glosses, ...verse.glosses],
            }
          : verse,
      );
    }
  }
  return [...learned.values()].map((verse) => toVersePart(verse));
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
  /** 이 절의 나머지를 뒤 레슨에서 배우는가 */
  isContinued: number;
}

/** 나눈 절에서 앞 레슨이 배운 부분의 번역. 마친 레슨이면 내 번역, 아니면 모범 번역을 쓴다. */
async function loadEarlierTranslation(db: Db, lessonId: string, verseId: string): Promise<string | null> {
  const rows = await db.getAllAsync<{ text: string }>(
    `SELECT COALESCE(m.translation_ko, lv.excerpt_ko) AS text
     FROM content.lesson l
     JOIN content.lesson e ON e.path_id = l.path_id AND e.seq < l.seq
     JOIN content.path p ON p.id = l.path_id AND p.kind = 'chapter'
     JOIN content.lesson_verse lv ON lv.lesson_id = e.id AND lv.verse_id = ?
     LEFT JOIN my_verse m ON m.lesson_id = e.id AND m.verse_id = lv.verse_id
     WHERE l.id = ? ORDER BY e.seq`,
    [verseId, lessonId],
  );
  return rows.length > 0 ? rows.map((row) => row.text).join(' ') : null;
}

/** 오늘의 말씀. 개역한글은 여기에서만 읽는다. 없는 레슨이면 빈 배열 */
export async function loadTodayVerses(db: Db, lessonId: string): Promise<TodayVerse[]> {
  const rows = await db.getAllAsync<KoreanRow>(
    `SELECT lv.verse_id AS verseId, t.text AS koreanText, lv.ko_note AS koNote,
            EXISTS (
              SELECT 1 FROM content.lesson l
              JOIN content.path p ON p.id = l.path_id AND p.kind = 'chapter'
              JOIN content.lesson n ON n.path_id = l.path_id AND n.seq > l.seq
              JOIN content.lesson_verse nv ON nv.lesson_id = n.id AND nv.verse_id = lv.verse_id
              WHERE l.id = lv.lesson_id
            ) AS isContinued
     FROM content.lesson_verse lv
     JOIN content.verse_text t ON t.verse_id = lv.verse_id AND t.translation_id = 'korrv'
     WHERE lv.lesson_id = ?`,
    [lessonId],
  );
  const verses = await loadVerses(db, lessonId);
  const load = async (verse: LessonVerse): Promise<TodayVerse> => {
    const korean = rows.find((row) => row.verseId === verse.id);
    if (!korean) throw new Error(`구절 "${verse.id}"의 개역한글이 없음`);
    return {
      id: verse.id,
      translationId: verse.translationId,
      // 나눈 절도 마지막 레슨에서는 절 전체를 보여준다.
      excerpt: cutExcerpt(verse, korean.isContinued ? verse.range : undefined),
      excerptKo: verse.excerptKo,
      earlierKo: korean.isContinued ? null : await loadEarlierTranslation(db, lessonId, verse.id),
      koreanText: korean.isContinued ? null : korean.koreanText,
      koNote: korean.koNote,
    };
  };
  return Promise.all([...verses.values()].map(load));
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
  /** 배우는 범위 전체. 나누지 않은 절이면 절 전체다. */
  const wholeVerse = (id: string) => toVersePart(verseOf(id));
  /** 절 전체 기준의 위치를 배우는 범위의 처음부터 센다. */
  const shift = (id: string, position: number) => position - verseOf(id).range.tokenStart;
  /** 절의 토막 하나. part는 1부터 센다. */
  const versePart = (id: string, part: number) => {
    const range = verseOf(id).parts[part - 1];
    if (!range) throw new Error(`구절 "${id}"에 ${part}번째 토막이 없음`);
    return { ...toVersePart(verseOf(id), range), excerptKo: range.excerptKo };
  };
  /** 이 표현이 나오는 토막. part가 null이면 배우는 범위 전체에서 찾는다. 빌드가 있는지 검사한다. */
  const findVerse = (lexemeId: number, part: number | null) => {
    const found = [...verses.keys()]
      .map((id) => (part === null ? wholeVerse(id) : versePart(id, part)))
      .find(({ excerpt }) => excerpt.chunks.some((chunk) => chunk.lexemeId === lexemeId));
    if (!found) throw new Error(`표현 ${lexemeId}이 토막에 없음`);
    const { verseId, translationId, excerpt } = found;
    return { verseId, translationId, excerpt };
  };

  const toPages = async (step: Step): Promise<LessonPage[]> => {
    switch (step.type) {
      case 'decode': {
        const verse = wholeVerse(step.verseId);
        const pages: LessonPage[] = [{ kind: 'decode', ...verse, minListens: step.minListens }];
        if (step.phrases.length > 0) {
          const phrases = step.phrases.map(({ tokenStart, tokenEnd }) => ({
            tokenStart: shift(step.verseId, tokenStart),
            tokenEnd: shift(step.verseId, tokenEnd),
          }));
          pages.push({ kind: 'phrases', ...verse, phrases: cutPhrases(verse.excerpt, phrases) });
        }
        return pages;
      }
      case 'warmup':
        return Promise.all(
          step.cards.map(async ({ lexemeId, mode, choices, wordChoices, answerIndex }): Promise<LessonPage> => {
            const { koMeaning, ...word } = await wordOf(lexemeId);
            const common = { lexemeId, ...word, canSkip: step.canSkip };
            switch (mode) {
              case 'audio_to_meaning':
                return { kind: 'warmup', ...common, choices, answerIndex };
              case 'audio_to_word':
                return { kind: 'warmup_word', ...common, koMeaning, choices: wordChoices, answerIndex };
              case 'find_in_verse':
                return { kind: 'find_in_verse', ...common, koMeaning, ...findVerse(lexemeId, step.part) };
            }
          }),
        );
      case 'assemble':
        return step.tasks.map((task) => ({
          kind: 'translate_ko',
          part: step.part,
          ...task,
          ...versePart(task.verseId, step.part),
        }));
      case 'recall':
        return [{ kind: 'recall', ...wholeVerse(step.verseId), excerptKo: verseOf(step.verseId).excerptKo }];
      case 'grammar': {
        const { pattern, explanationKo, pointsKo, promptKo, question, choices, answerIndex, noteKo } = step;
        return [
          { kind: 'grammar_note', pattern, explanationKo, pointsKo, ...toVersePart(verseOf(step.verseId), step.phrase) },
          { kind: 'grammar', pattern, promptKo, question, choices, answerIndex, noteKo },
        ];
      }
      case 'write': {
        const verse = wholeVerse(step.verseId);
        const core = verse.excerpt.chunks.filter((chunk) => chunk.isCore);
        const blanks = step.blanks.map((blank) => {
          const position = shift(step.verseId, blank);
          const chunk = core.find(({ tokenStart, tokenEnd }) => position >= tokenStart && position <= tokenEnd);
          return { position, lexemeId: chunk?.lexemeId ?? null };
        });
        return [{ kind: 'write', ...verse, excerptKo: verseOf(step.verseId).excerptKo, blanks, distractors: step.distractors }];
      }
      case 'transfer': {
        const { lexemeId, isIdiom, tasks } = step;
        const { lemma, koMeaning } = await wordOf(lexemeId);
        const example = await examples.generate({ lexemeId });
        const activities = tasks.map((task): LessonPage => {
          switch (task.mode) {
            case 'situation': {
              const { mode: kind, ...rest } = task;
              return { kind, lexemeId, lemma, ...rest };
            }
            case 'usage': {
              const { mode: kind, ...rest } = task;
              return { kind, lexemeId, lemma, ...rest };
            }
            case 'cloze':
              return { kind: 'transfer_check', lexemeId, text: task.text, answerTokens: task.answerTokens };
            case 'speak':
              return { kind: 'speak', text: example.text };
          }
        });
        return [{ kind: 'example', lemma, idiomMeaning: isIdiom ? koMeaning : null, example }, ...activities];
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
  const todayVerse: Lesson['todayVerse'] = { kind: 'today_verse', verses: await loadTodayVerses(db, lessonId) };
  return { id: lessonId, titleKo: lesson.titleKo, pages, todayVerse };
}
