import { toLocalDate } from '../domain/local-date';
import { countDays } from './learning-log';
import { loadDueCards } from './review';
import type { Db } from './types';

export interface LessonListItem {
  id: string;
  titleKo: string;
  estSeconds: number | null;
  /** 레슨의 첫 구절. 'Gen.1.1' */
  verseId: string;
  /** 절의 일부만 배우는 레슨인가 */
  isPartial: boolean;
  pathId: string;
  pathTitle: string;
  /** 레슨 등급. 1 초급 | 2 중급 | 3 상급 */
  level: number;
  isCompleted: boolean;
  /** 마지막으로 마친 때 */
  completedAt: string | null;
}

/** S3 경로: 모든 레슨을 주제의 순서, 주제 안의 순서대로 */
export async function loadLessons(db: Db): Promise<LessonListItem[]> {
  const rows = await db.getAllAsync<Omit<LessonListItem, 'isCompleted' | 'isPartial'> & { isCompleted: number; isPartial: number }>(
    `SELECT l.id, l.title_ko AS titleKo, l.est_seconds AS estSeconds,
            lv.verse_id AS verseId,
            (lv.token_start > 0 OR lv.token_end < json_array_length(t.tokens_json) - 1) AS isPartial,
            l.path_id AS pathId, h.title_ko AS pathTitle, l.level,
            COALESCE(p.status = 'completed', 0) AS isCompleted,
            p.completed_at AS completedAt
     FROM content.lesson l
     JOIN content.lesson_verse lv
       ON lv.lesson_id = l.id
      AND lv.seq = (SELECT MIN(seq) FROM content.lesson_verse WHERE lesson_id = l.id)
     JOIN content.verse_text t ON t.verse_id = lv.verse_id AND t.translation_id = lv.translation_id
     JOIN content.path h ON h.id = l.path_id
     LEFT JOIN lesson_progress p ON p.lesson_id = l.id
     ORDER BY h.seq, l.seq`,
    [],
  );
  return rows.map((row) => ({ ...row, isCompleted: row.isCompleted === 1, isPartial: row.isPartial === 1 }));
}

/** 아직 마치지 않은 첫 레슨. 홈의 오늘의 레슨이자 경로의 다음 레슨이다. 모두 마쳤으면 null */
export const findNextLesson = (lessons: LessonListItem[]): LessonListItem | null =>
  lessons.find((lesson) => !lesson.isCompleted) ?? null;

/** 마친 지 가장 오래된 레슨. 모든 레슨을 마친 뒤에 권한다. */
export const findOldestLesson = (lessons: LessonListItem[]): LessonListItem | null =>
  lessons.reduce<LessonListItem | null>(
    (oldest, lesson) => (!oldest || lesson.completedAt! < oldest.completedAt! ? lesson : oldest),
    null,
  );

export interface HomeSummary {
  /** 말씀과 함께한 날의 수 */
  learningDays: number;
  dueCount: number;
  /** 모두 마쳤으면 null */
  todayLesson: LessonListItem | null;
  /** 모두 마쳤을 때 다시 권할 레슨 */
  replayLesson: LessonListItem | null;
}

/** S2 홈 */
export async function loadHome(db: Db, now: Date): Promise<HomeSummary> {
  const today = toLocalDate(now);
  const lessons = await loadLessons(db);
  const todayLesson = findNextLesson(lessons);
  return {
    learningDays: await countDays(db),
    dueCount: (await loadDueCards(db, today)).length,
    todayLesson,
    replayLesson: todayLesson ? null : findOldestLesson(lessons),
  };
}
