import { countLearningDays, type DailyActivity } from '../domain/learning-days';
import type { LocalDate } from '../domain/local-date';
import type { Box, LexemeState } from '../domain/srs';
import type { Db } from './types';

// 레슨과 복습이 함께 쓰는 기록 함수. 트랜잭션은 부르는 쪽에서 연다.

interface StateRow {
  status: LexemeState['status'];
  box: number;
  due_date: string;
  correct_count: number;
  wrong_count: number;
}

export async function loadState(db: Db, lexemeId: number): Promise<LexemeState | undefined> {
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

/** seenAt은 답한 때. 생략하면 전의 값을 유지한다. */
export async function saveState(db: Db, lexemeId: number, state: LexemeState, seenAt: string | null = null) {
  await db.runAsync(
    `INSERT INTO user_lexeme_state
       (lexeme_id, status, box, due_date, correct_count, wrong_count, last_seen_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (lexeme_id) DO UPDATE SET
       status = excluded.status, box = excluded.box, due_date = excluded.due_date,
       correct_count = excluded.correct_count, wrong_count = excluded.wrong_count,
       last_seen_at = COALESCE(excluded.last_seen_at, last_seen_at)`,
    [lexemeId, state.status, state.box, state.dueDate, state.correctCount, state.wrongCount, seenAt],
  );
}

export interface LoggedAnswer {
  lexemeId: number;
  /** 복습에서 답했으면 null */
  lessonId: string | null;
  /** 'retry'는 레슨 끝에 다시 푼 답이다. */
  stepType: 'warmup' | 'grammar' | 'assemble' | 'write' | 'transfer' | 'review' | 'retry';
  result: 'correct' | 'wrong' | 'skipped_known';
  responseMs: number;
}

/** 답을 이력에만 추가한다. */
export async function appendLog(db: Db, answer: LoggedAnswer, now: Date): Promise<void> {
  await db.runAsync(
    `INSERT INTO review_log (lexeme_id, lesson_id, step_type, result, response_ms, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [answer.lexemeId, answer.lessonId, answer.stepType, answer.result, answer.responseMs, now.toISOString()],
  );
}

/** 답을 이력에 추가하고, nextState가 정한 대로 표현의 학습 상태를 바꾼다. */
export async function logAnswer(
  db: Db,
  answer: LoggedAnswer,
  now: Date,
  nextState: (before: LexemeState | undefined) => LexemeState,
): Promise<void> {
  await appendLog(db, answer, now);
  const before = await loadState(db, answer.lexemeId);
  await saveState(db, answer.lexemeId, nextState(before), now.toISOString());
}

/** 그날의 활동에 더한다. */
export async function addActivity(
  db: Db,
  today: LocalDate,
  added: { lessons: number; reviews: number },
): Promise<void> {
  await db.runAsync(
    `INSERT INTO daily_activity (local_date, lessons_done, reviews_done) VALUES (?, ?, ?)
     ON CONFLICT (local_date) DO UPDATE SET
       lessons_done = lessons_done + excluded.lessons_done,
       reviews_done = reviews_done + excluded.reviews_done`,
    [today, added.lessons, added.reviews],
  );
}

/** 말씀과 함께한 날의 수 */
export async function countDays(db: Db): Promise<number> {
  const activities = await db.getAllAsync<DailyActivity>(
    `SELECT local_date AS localDate, lessons_done AS lessonsDone, reviews_done AS reviewsDone
     FROM daily_activity`,
    [],
  );
  return countLearningDays(activities);
}
