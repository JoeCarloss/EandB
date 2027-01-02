import { addDays, toLocalDate } from '../domain/local-date';
import { applyLessonAnswer, claimKnown } from '../domain/srs';
import { addActivity, appendLog, countDays, logAnswer, type LoggedAnswer } from './learning-log';
import { clearResume } from './lesson-resume';
import { saveMyVerses, type VerseTranslation } from './my-verse';
import type { Db } from './types';

export type LexemeAnswer = Pick<LoggedAnswer, 'lexemeId' | 'result'>;

export interface AnswerRecord {
  lessonId: string;
  stepType: LoggedAnswer['stepType'];
  responseMs: number;
  /** 한 문제에 여러 표현이 들어 있을 수 있다(단어 블록 배열). */
  answers: LexemeAnswer[];
}

/** 레슨을 열었다는 기록. 이미 완료한 레슨은 완료 상태를 유지한다. */
export async function startLesson(db: Db, lessonId: string): Promise<void> {
  await db.runAsync(
    "INSERT OR IGNORE INTO lesson_progress (lesson_id, status) VALUES (?, 'started')",
    [lessonId],
  );
}

/** 레슨에서 답한 결과를 이력에 추가하고 표현의 학습 상태를 바꾼다. 다시 푼 답은 이력에만 남긴다. */
export async function recordLessonAnswers(db: Db, record: AnswerRecord, now: Date): Promise<void> {
  const today = toLocalDate(now);
  const { lessonId, stepType, responseMs } = record;
  await db.withTransactionAsync(async () => {
    for (const { lexemeId, result } of record.answers) {
      const answer = { lexemeId, lessonId, stepType, result, responseMs };
      if (stepType === 'retry') {
        await appendLog(db, answer, now);
        continue;
      }
      await logAnswer(db, answer, now, (before) =>
        result === 'skipped_known'
          ? claimKnown(before, today)
          : applyLessonAnswer(before, result === 'correct', today),
      );
    }
  });
}

export interface LessonSummary {
  /** 말씀과 함께한 날의 수 */
  learningDays: number;
  tomorrowWords: { lexemeId: number; lemma: string; koMeaning: string }[];
}

/** 레슨 완료와 내가 완성한 번역을 함께 저장하고 완료 화면(S5)에 보여줄 내용을 돌려준다. */
export async function completeLesson(
  db: Db,
  lessonId: string,
  score: number,
  translations: VerseTranslation[],
  now: Date,
): Promise<LessonSummary> {
  const today = toLocalDate(now);
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO lesson_progress (lesson_id, status, best_score, completed_at)
       VALUES (?, 'completed', ?, ?)
       ON CONFLICT (lesson_id) DO UPDATE SET
         status = 'completed',
         best_score = MAX(COALESCE(best_score, 0), excluded.best_score),
         completed_at = excluded.completed_at`,
      [lessonId, score, now.toISOString()],
    );
    await saveMyVerses(db, lessonId, translations, now);
    await clearResume(db, lessonId);
    await addActivity(db, today, { lessons: 1, reviews: 0 });
  });

  const tomorrowWords = await db.getAllAsync<LessonSummary['tomorrowWords'][number]>(
    `SELECT l.id AS lexemeId, l.lemma, l.ko_meaning AS koMeaning
     FROM user_lexeme_state s JOIN content.lexeme l ON l.id = s.lexeme_id
     WHERE s.status = 'learning' AND s.due_date = ? AND l.deprecated = 0
     ORDER BY l.id`,
    [addDays(today, 1)],
  );
  return { learningDays: await countDays(db), tomorrowWords };
}
