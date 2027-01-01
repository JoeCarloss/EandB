import { addDays, toLocalDate } from '../domain/local-date';
import { LESSON_XP } from '../domain/score';
import { applyLessonAnswer, claimKnown, type Box, type LexemeState } from '../domain/srs';
import { countStreak, type DailyActivity } from '../domain/streak';
import type { Db } from './types';

export type StepType = 'warmup' | 'decode' | 'assemble' | 'transfer';

export interface LexemeAnswer {
  lexemeId: number;
  result: 'correct' | 'wrong' | 'skipped_known';
}

export interface AnswerRecord {
  lessonId: string;
  stepType: StepType;
  responseMs: number;
  /** 한 문제에 여러 표현이 들어 있을 수 있다(단어 블록 배열). */
  answers: LexemeAnswer[];
}

interface StateRow {
  status: LexemeState['status'];
  box: number;
  due_date: string;
  correct_count: number;
  wrong_count: number;
}

async function loadState(db: Db, lexemeId: number): Promise<LexemeState | undefined> {
  const row = await db.getFirstAsync<StateRow>(
    `SELECT status, box, due_date, correct_count, wrong_count
     FROM user_lexeme_state WHERE lexeme_id = ?`,
    [lexemeId],
  );
  if (!row) return undefined;
  return {
    status: row.status,
    box: row.box as Box,
    dueDate: row.due_date,
    correctCount: row.correct_count,
    wrongCount: row.wrong_count,
  };
}

async function saveState(db: Db, lexemeId: number, state: LexemeState, seenAt: string) {
  await db.runAsync(
    `INSERT OR REPLACE INTO user_lexeme_state
       (lexeme_id, status, box, due_date, correct_count, wrong_count, last_seen_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [lexemeId, state.status, state.box, state.dueDate, state.correctCount, state.wrongCount, seenAt],
  );
}

/** 레슨을 열었다는 기록. 이미 완료한 레슨은 완료 상태를 유지한다. */
export async function startLesson(db: Db, lessonId: string): Promise<void> {
  await db.runAsync(
    "INSERT OR IGNORE INTO lesson_progress (lesson_id, status) VALUES (?, 'started')",
    [lessonId],
  );
}

/** 레슨에서 답한 결과를 이력에 추가하고 표현의 학습 상태를 바꾼다. */
export async function recordLessonAnswers(db: Db, record: AnswerRecord, now: Date): Promise<void> {
  const today = toLocalDate(now);
  const timestamp = now.toISOString();
  await db.withTransactionAsync(async () => {
    for (const { lexemeId, result } of record.answers) {
      await db.runAsync(
        `INSERT INTO review_log (lexeme_id, lesson_id, step_type, result, response_ms, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [lexemeId, record.lessonId, record.stepType, result, record.responseMs, timestamp],
      );
      const before = await loadState(db, lexemeId);
      const after =
        result === 'skipped_known'
          ? claimKnown(before, today)
          : applyLessonAnswer(before, result === 'correct', today);
      await saveState(db, lexemeId, after, timestamp);
    }
  });
}

export interface LessonSummary {
  xp: number;
  streak: number;
  tomorrowWords: { lexemeId: number; lemma: string; koMeaning: string }[];
}

/** 레슨 완료를 기록하고 완료 화면(S5)에 보여줄 내용을 돌려준다. */
export async function completeLesson(
  db: Db,
  lessonId: string,
  score: number,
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
    await db.runAsync(
      `INSERT INTO daily_activity (local_date, lessons_done, xp) VALUES (?, 1, ?)
       ON CONFLICT (local_date) DO UPDATE SET
         lessons_done = lessons_done + 1,
         xp = xp + excluded.xp`,
      [today, LESSON_XP],
    );
  });

  const activities = await db.getAllAsync<DailyActivity>(
    `SELECT local_date AS localDate, lessons_done AS lessonsDone, reviews_done AS reviewsDone
     FROM daily_activity`,
    [],
  );
  const tomorrowWords = await db.getAllAsync<LessonSummary['tomorrowWords'][number]>(
    `SELECT l.id AS lexemeId, l.lemma, l.ko_meaning AS koMeaning
     FROM user_lexeme_state s JOIN content.lexeme l ON l.id = s.lexeme_id
     WHERE s.status = 'learning' AND s.due_date = ? AND l.deprecated = 0
     ORDER BY l.id`,
    [addDays(today, 1)],
  );
  return { xp: LESSON_XP, streak: countStreak(activities, today), tomorrowWords };
}
