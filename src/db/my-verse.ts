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

type Nullable<T> = { [K in keyof T]: T[K] | null };

interface SavedVerse extends VerseTranslation {
  /** 이 절을 배운 레슨. 나눈 절을 이었으면 마지막 레슨이고, 그 레슨의 오늘의 말씀에 절 전체가 있다. */
  lessonId: string;
  completedAt: string;
  lastShownAt: string | null;
  /** 콘텐츠를 바꿔 레슨이 없어졌으면 null */
  source: {
    pathId: string;
    translationId: string;
    text: string;
    tokensJson: string;
    tokenStart: number;
    tokenEnd: number;
  } | null;
  /** 나눈 절인데 아직 마치지 않은 레슨이 있는가 */
  isUnfinished: boolean;
}

/**
 * 저장한 번역. 나눈 절은 그 절의 레슨을 모두 마쳤으면 번역을 이어 하나로 만든다(Q-75).
 * 저장한 행은 레슨마다 그대로 두고 읽을 때만 잇는다.
 */
async function loadSavedVerses(db: Db): Promise<SavedVerse[]> {
  const rows = await db.getAllAsync<
    Omit<SavedVerse, 'source' | 'isUnfinished'> & Nullable<NonNullable<SavedVerse['source']>> & { lessonsOfVerse: number }
  >(
    `SELECT m.lesson_id AS lessonId, m.verse_id AS verseId, m.translation_ko AS translationKo,
            m.completed_at AS completedAt, m.last_shown_at AS lastShownAt, l.path_id AS pathId,
            t.translation_id AS translationId, t.text, t.tokens_json AS tokensJson,
            lv.token_start AS tokenStart, lv.token_end AS tokenEnd,
            (SELECT COUNT(*) FROM content.lesson_verse ov JOIN content.lesson o ON o.id = ov.lesson_id
             WHERE o.path_id = l.path_id AND ov.verse_id = m.verse_id) AS lessonsOfVerse
     FROM my_verse m
     LEFT JOIN content.lesson_verse lv ON lv.lesson_id = m.lesson_id AND lv.verse_id = m.verse_id
     LEFT JOIN content.lesson l ON l.id = lv.lesson_id
     LEFT JOIN content.verse_text t ON t.verse_id = lv.verse_id AND t.translation_id = lv.translation_id
     ORDER BY lv.token_start, m.lesson_id`,
    [],
  );
  const groups = new Map<string, typeof rows>();
  for (const row of rows) {
    // 같은 절이 짧은 말씀에도 있을 수 있으므로 장마다 따로 잇는다.
    const key = `${row.pathId ?? row.lessonId} ${row.verseId}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const toVerse = (parts: typeof rows, isUnfinished: boolean): SavedVerse => {
    const first = parts[0]!;
    const last = parts.at(-1)!;
    const { pathId, translationId, text, tokensJson, tokenStart } = first;
    const shown = parts.flatMap((part) => part.lastShownAt ?? []).sort();
    return {
      lessonId: last.lessonId,
      verseId: first.verseId,
      translationKo: parts.map((part) => part.translationKo).join(' '),
      completedAt: parts.map((part) => part.completedAt).sort().at(-1)!,
      lastShownAt: shown.at(-1) ?? null,
      source:
        pathId === null || translationId === null || text === null || tokensJson === null || tokenStart === null || last.tokenEnd === null
          ? null
          : { pathId, translationId, text, tokensJson, tokenStart, tokenEnd: last.tokenEnd },
      isUnfinished,
    };
  };
  return [...groups.values()].flatMap((parts) =>
    parts.length < parts[0]!.lessonsOfVerse
      ? parts.map((part) => toVerse([part], true))
      : [toVerse(parts, false)],
  );
}

export interface MyVerse extends VerseTranslation {
  lessonId: string;
  completedAt: string;
  /** 배운 영어 본문. 나눈 절을 아직 다 배우지 않았으면 배운 부분이다. 콘텐츠를 바꿔 레슨이 없어졌으면 null */
  english: { translationId: string; text: string; isPartial: boolean } | null;
}

/** S8 나의 말씀 모음. 최근에 마친 것부터 보여준다. */
export async function loadMyVerses(db: Db): Promise<MyVerse[]> {
  const saved = await loadSavedVerses(db);
  return saved
    .sort((a, b) => (a.completedAt < b.completedAt ? 1 : a.completedAt > b.completedAt ? -1 : 0))
    .map(({ lessonId, verseId, translationKo, completedAt, source }) => {
      const verse = { lessonId, verseId, translationKo, completedAt };
      if (!source) return { ...verse, english: null };
      const { translationId, text, tokensJson, ...range } = source;
      const whole = { text, tokens: JSON.parse(tokensJson) as string[], chunks: [], glosses: [] };
      const excerpt = cutExcerpt(whole, range);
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
 * 지금 여는 레슨의 구절과 콘텐츠에서 없어진 구절은 뺀다. 나눈 절은 모두 배운 뒤에만 낸다(Q-75). 없으면 null
 */
export async function loadPastVerse(db: Db, lessonId: string, now: Date): Promise<LessonPage | null> {
  const opening = await db.getAllAsync<{ verseId: string }>(
    'SELECT verse_id AS verseId FROM content.lesson_verse WHERE lesson_id = ?',
    [lessonId],
  );
  const today = toLocalDate(now);
  const seenAt = ({ completedAt, lastShownAt }: SavedVerse) =>
    lastShownAt && lastShownAt > completedAt ? lastShownAt : completedAt;
  const [past] = (await loadSavedVerses(db))
    .filter(
      (verse) =>
        verse.source !== null &&
        !verse.isUnfinished &&
        !opening.some(({ verseId }) => verseId === verse.verseId) &&
        toLocalDate(new Date(verse.completedAt)) < today,
    )
    .sort((a, b) => (seenAt(a) < seenAt(b) ? -1 : seenAt(a) > seenAt(b) ? 1 : 0));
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
