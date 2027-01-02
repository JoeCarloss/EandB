import { toLocalDate } from '../domain/local-date';
import { countDays } from './learning-log';
import { loadDueCards } from './review';
import type { Db } from './types';

export interface LessonListItem {
  id: string;
  titleKo: string;
  estSeconds: number | null;
  /** 레슨의 첫 구절. 'Gen.1.1'. 장 전체를 다시 보는 완독 레슨이면 null */
  verseId: string | null;
  /** 절의 일부만 배우는 레슨인가 */
  isPartial: boolean;
  pathId: string;
  pathTitle: string;
  /** topic은 짧은 말씀, chapter는 장 완독 */
  pathKind: 'topic' | 'chapter';
  /** 레슨 등급. 1 초급 | 2 중급 | 3 상급 */
  level: number;
  isCompleted: boolean;
  /** 마지막으로 마친 때 */
  completedAt: string | null;
}

/** S3 경로: 모든 레슨을 순서대로. 장이 먼저이고 짧은 말씀이 나중이다(Q-73). */
export async function loadLessons(db: Db): Promise<LessonListItem[]> {
  const rows = await db.getAllAsync<Omit<LessonListItem, 'isCompleted' | 'isPartial'> & { isCompleted: number; isPartial: number }>(
    `SELECT l.id, l.title_ko AS titleKo, l.est_seconds AS estSeconds,
            lv.verse_id AS verseId,
            COALESCE(lv.token_start > 0 OR lv.token_end < json_array_length(t.tokens_json) - 1, 0) AS isPartial,
            l.path_id AS pathId, h.title_ko AS pathTitle, h.kind AS pathKind, l.level,
            COALESCE(p.status = 'completed', 0) AS isCompleted,
            p.completed_at AS completedAt
     FROM content.lesson l
     LEFT JOIN content.lesson_verse lv
       ON lv.lesson_id = l.id
      AND lv.seq = (SELECT MIN(seq) FROM content.lesson_verse WHERE lesson_id = l.id)
     LEFT JOIN content.verse_text t ON t.verse_id = lv.verse_id AND t.translation_id = lv.translation_id
     JOIN content.path h ON h.id = l.path_id
     LEFT JOIN lesson_progress p ON p.lesson_id = l.id
     ORDER BY h.kind = 'topic', h.seq, l.seq`,
    [],
  );
  return rows.map((row) => ({ ...row, isCompleted: row.isCompleted === 1, isPartial: row.isPartial === 1 }));
}

/** 아직 마치지 않은 첫 레슨. 모두 마쳤으면 null */
export const findNextLesson = (lessons: LessonListItem[]): LessonListItem | null =>
  lessons.find((lesson) => !lesson.isCompleted) ?? null;

/** 마친 지 가장 오래된 레슨. 모두 마친 레슨들만 넘긴다. */
const findOldestLesson = (lessons: LessonListItem[]): LessonListItem | null =>
  lessons.reduce<LessonListItem | null>(
    (oldest, lesson) => (!oldest || lesson.completedAt! < oldest.completedAt! ? lesson : oldest),
    null,
  );

export interface Suggestion {
  lesson: LessonListItem;
  /** 모두 마쳐서 다시 권하는 레슨인가 */
  isReplay: boolean;
}

/** 아직 마치지 않은 첫 레슨을 권하고, 모두 마쳤으면 마친 지 가장 오래된 레슨을 권한다. 레슨이 없으면 null */
function suggest(lessons: LessonListItem[]): Suggestion | null {
  const next = findNextLesson(lessons);
  const lesson = next ?? findOldestLesson(lessons);
  return lesson && { lesson, isReplay: !next };
}

export interface Progress {
  done: number;
  total: number;
}

/** 주제나 장에서 마친 레슨의 수 */
export function progressOf(lessons: LessonListItem[], pathId: string): Progress {
  const inPath = lessons.filter((lesson) => lesson.pathId === pathId);
  return { done: inPath.filter((lesson) => lesson.isCompleted).length, total: inPath.length };
}

/** 홈에서 권하는 것(Q-73). 장의 다음 레슨이 버튼이고, 짧은 말씀 하나가 그 아래에 있다. */
export const suggestLessons = (lessons: LessonListItem[]) => ({
  chapter: suggest(lessons.filter((lesson) => lesson.pathKind === 'chapter')),
  shortVerse: suggest(lessons.filter((lesson) => lesson.pathKind === 'topic')),
});

export interface HomeSummary {
  /** 말씀과 함께한 날의 수 */
  learningDays: number;
  dueCount: number;
  /** progress는 그 장에서 마친 레슨의 수 */
  chapter: (Suggestion & { progress: Progress }) | null;
  shortVerse: Suggestion | null;
}

/** S2 홈 */
export async function loadHome(db: Db, now: Date): Promise<HomeSummary> {
  const lessons = await loadLessons(db);
  const { chapter, shortVerse } = suggestLessons(lessons);
  return {
    learningDays: await countDays(db),
    dueCount: (await loadDueCards(db, toLocalDate(now))).length,
    chapter: chapter && { ...chapter, progress: progressOf(lessons, chapter.lesson.pathId) },
    shortVerse,
  };
}
