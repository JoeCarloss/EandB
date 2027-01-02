import { toLocalDate, type LocalDate } from '../domain/local-date';
import { countDays } from './learning-log';
import { loadDueCards } from './review';
import type { Db } from './types';

export interface LessonListItem {
  id: string;
  titleKo: string;
  estSeconds: number | null;
  /** 레슨의 첫 구절. 'Gen.1.1' */
  verseId: string;
  pathId: string;
  pathTitle: string;
  /** 레슨 등급. 1 초급 | 2 중급 | 3 상급 */
  level: number;
  isCompleted: boolean;
}

/** S3 경로: 모든 레슨을 주제의 순서, 주제 안의 순서대로 */
export async function loadLessons(db: Db): Promise<LessonListItem[]> {
  const rows = await db.getAllAsync<Omit<LessonListItem, 'isCompleted'> & { isCompleted: number }>(
    `SELECT l.id, l.title_ko AS titleKo, l.est_seconds AS estSeconds,
            lv.verse_id AS verseId, l.path_id AS pathId, h.title_ko AS pathTitle, l.level,
            COALESCE(p.status = 'completed', 0) AS isCompleted
     FROM content.lesson l
     JOIN content.lesson_verse lv
       ON lv.lesson_id = l.id
      AND lv.seq = (SELECT MIN(seq) FROM content.lesson_verse WHERE lesson_id = l.id)
     JOIN content.path h ON h.id = l.path_id
     LEFT JOIN lesson_progress p ON p.lesson_id = l.id
     ORDER BY h.seq, l.seq`,
    [],
  );
  return rows.map((row) => ({ ...row, isCompleted: row.isCompleted === 1 }));
}

/** 아직 마치지 않은 첫 레슨. 홈의 오늘의 레슨이자 경로의 다음 레슨이다. 모두 마쳤으면 null */
export const findNextLesson = (lessons: LessonListItem[]): LessonListItem | null =>
  lessons.find((lesson) => !lesson.isCompleted) ?? null;

export interface HomeSummary {
  /** 말씀과 함께한 날의 수 */
  learningDays: number;
  dueCount: number;
  todayLesson: LessonListItem | null;
}

/** S2 홈 */
export async function loadHome(db: Db, now: Date): Promise<HomeSummary> {
  const today = toLocalDate(now);
  return {
    learningDays: await countDays(db),
    dueCount: (await loadDueCards(db, today)).length,
    todayLesson: findNextLesson(await loadLessons(db)),
  };
}

export interface LearningWord {
  lexemeId: number;
  lemma: string;
  koMeaning: string;
  dueDate: LocalDate;
}

/** S7의 학습 단어 목록. 학습 중인 표현만 보여준다. */
export function loadLearningWords(db: Db): Promise<LearningWord[]> {
  return db.getAllAsync<LearningWord>(
    `SELECT l.id AS lexemeId, l.lemma, l.ko_meaning AS koMeaning, s.due_date AS dueDate
     FROM user_lexeme_state s JOIN content.lexeme l ON l.id = s.lexeme_id
     WHERE s.status = 'learning' AND l.deprecated = 0
     ORDER BY s.due_date, l.id`,
    [],
  );
}
