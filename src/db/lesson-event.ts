import type { LessonStep } from '../lesson/lesson-flow';
import type { Db } from './types';

export interface LessonEvent {
  lessonId: string;
  /** 레슨을 한 번 여는 동안 같은 값 */
  sessionId: string;
  /** resumed는 나갔던 자리에서 이어 열었을 때 started 대신 남긴다. 완주 시간을 셀 때 뺀다.
   *  step은 새 단계에 들어갔을 때, exited는 마치지 않고 나갔을 때 남긴다. */
  event: 'started' | 'resumed' | 'step' | 'exited' | 'completed';
  step: LessonStep | null;
}

/**
 * 완주 시간과 이탈한 단계를 보기 위한 기록. 기기 안에만 둔다.
 * 앱이 꺼지면 exited가 남지 않으므로, completed가 없는 세션은 마지막 step에서 그만둔 것으로 본다.
 */
export async function logLessonEvent(db: Db, { lessonId, sessionId, event, step }: LessonEvent, now: Date) {
  await db.runAsync(
    'INSERT INTO lesson_event (lesson_id, session_id, event, step_type, created_at) VALUES (?, ?, ?, ?, ?)',
    [lessonId, sessionId, event, step, now.toISOString()],
  );
}
