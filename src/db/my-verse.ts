import { toLocalDate } from '../domain/local-date';
import { loadTodayVerses } from '../lesson/load-lesson';
import { cutExcerpt } from '../lesson/segment-verse';
import type { LessonPage, TodayVerse } from '../lesson/types';
import type { Db } from './types';

// 나의 말씀 모음. 마친 레슨의 구절과 내가 완성한 번역을 user.db에만 둔다.

export interface VerseTranslation {
  verseId: string;
  translationKo: string;
}

/** 번역을 저장한다. 다시 마치면 새 번역으로 바꾼다. 트랜잭션은 부르는 쪽에서 연다. */
export async function saveMyVerses(db: Db, lessonId: string, verses: VerseTranslation[], now: Date): Promise<void> {
  for (const { verseId, translationKo } of verses) {
    await db.runAsync(
      `INSERT INTO my_verse (lesson_id, verse_id, translation_ko, completed_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (lesson_id, verse_id) DO UPDATE SET
         translation_ko = excluded.translation_ko,
         completed_at = excluded.completed_at`,
      [lessonId, verseId, translationKo, now.toISOString()],
    );
  }
}

export interface MyVerse extends VerseTranslation {
  lessonId: string;
  completedAt: string;
  /** 레슨이 배운 영어 본문. 나눈 절이면 그 부분이다. 콘텐츠를 바꿔 레슨이 없어졌으면 null */
  english: { translationId: string; text: string; isPartial: boolean } | null;
}

/** S8 나의 말씀 모음. 최근에 마친 것부터 보여준다. */
export async function loadMyVerses(db: Db): Promise<MyVerse[]> {
  const rows = await db.getAllAsync<
    Omit<MyVerse, 'english'> & {
      translationId: string | null;
      text: string;
      tokensJson: string;
      tokenStart: number;
      tokenEnd: number;
    }
  >(
    `SELECT m.lesson_id AS lessonId, m.verse_id AS verseId, m.translation_ko AS translationKo,
            m.completed_at AS completedAt, t.translation_id AS translationId, t.text,
            t.tokens_json AS tokensJson, lv.token_start AS tokenStart, lv.token_end AS tokenEnd
     FROM my_verse m
     LEFT JOIN content.lesson_verse lv ON lv.lesson_id = m.lesson_id AND lv.verse_id = m.verse_id
     LEFT JOIN content.verse_text t ON t.verse_id = lv.verse_id AND t.translation_id = lv.translation_id
     ORDER BY m.completed_at DESC, lv.seq`,
    [],
  );
  return rows.map(({ translationId, text, tokensJson, tokenStart, tokenEnd, ...verse }) => {
    if (translationId === null) return { ...verse, english: null };
    const whole = { text, tokens: JSON.parse(tokensJson) as string[], chunks: [], glosses: [] };
    const excerpt = cutExcerpt(whole, { tokenStart, tokenEnd });
    return { ...verse, english: { translationId, text: excerpt.text, isPartial: excerpt.isPartial } };
  });
}

/** 모음에서 누른 레슨의 오늘의 말씀 */
export async function loadMyTodayVerse(
  db: Db,
  lessonId: string,
): Promise<{ verses: TodayVerse[]; translations: Record<string, string> }> {
  const saved = await db.getAllAsync<VerseTranslation>(
    'SELECT verse_id AS verseId, translation_ko AS translationKo FROM my_verse WHERE lesson_id = ?',
    [lessonId],
  );
  const verses = await loadTodayVerses(db, lessonId);
  if (verses.length === 0) throw new Error(`레슨 "${lessonId}"의 구절이 없음`);
  return { verses, translations: Object.fromEntries(saved.map((row) => [row.verseId, row.translationKo])) };
}

/**
 * 레슨을 시작할 때 떠올릴 지난 구절(Q-56). 오늘보다 앞선 날에 마친 것 중 본 지 가장 오래된 구절이다.
 * 지금 여는 레슨의 구절과 콘텐츠에서 없어진 구절은 뺀다. 없으면 null
 * 장 레슨의 절은 내지 않는다. 나눈 절을 하나로 잇는 일(Q-75)은 M5h에서 한다.
 */
export async function loadPastVerse(db: Db, lessonId: string, now: Date): Promise<LessonPage | null> {
  const rows = await db.getAllAsync<VerseTranslation & { lessonId: string; completedAt: string }>(
    `SELECT m.lesson_id AS lessonId, m.verse_id AS verseId, m.translation_ko AS translationKo,
            m.completed_at AS completedAt
     FROM my_verse m
     JOIN content.lesson_verse lv ON lv.lesson_id = m.lesson_id AND lv.verse_id = m.verse_id
     JOIN content.lesson l ON l.id = m.lesson_id
     JOIN content.path p ON p.id = l.path_id AND p.kind = 'topic'
     WHERE m.verse_id NOT IN (SELECT verse_id FROM content.lesson_verse WHERE lesson_id = ?)
     ORDER BY MAX(m.completed_at, COALESCE(m.last_shown_at, '')), m.lesson_id, lv.seq`,
    [lessonId],
  );
  const today = toLocalDate(now);
  const past = rows.find((row) => toLocalDate(new Date(row.completedAt)) < today);
  if (!past) return null;
  const verse = (await loadTodayVerses(db, past.lessonId)).find(({ id }) => id === past.verseId)!;
  return {
    kind: 'past_verse',
    lessonId: past.lessonId,
    verseId: past.verseId,
    translationId: verse.translationId,
    excerpt: verse.excerpt,
    myTranslation: past.translationKo,
  };
}

/** 지난 구절을 보여준 때를 남긴다. 다음에 고를 순서에만 쓰며 점수와 복습에는 넣지 않는다. */
export async function markVerseShown(db: Db, lessonId: string, verseId: string, now: Date): Promise<void> {
  await db.runAsync('UPDATE my_verse SET last_shown_at = ? WHERE lesson_id = ? AND verse_id = ?', [
    now.toISOString(), lessonId, verseId,
  ]);
}
