import type { SavedProgress } from '../lesson/lesson-flow';
import type { Db } from './types';

// 중간에 나간 레슨을 마친 토막의 다음부터 이어 하기 위한 기록(Q-62).

/** 마친 토막까지의 상태를 저장한다. 지금 콘텐츠의 버전을 함께 남긴다. */
export async function saveResume(db: Db, lessonId: string, progress: SavedProgress, now: Date): Promise<void> {
  const { partsDone, ...state } = progress;
  await db.runAsync(
    `INSERT INTO lesson_resume (lesson_id, kg_version, parts_done, state, updated_at)
     VALUES (?, (SELECT value FROM content.meta WHERE key = 'kg_version'), ?, ?, ?)
     ON CONFLICT (lesson_id) DO UPDATE SET
       kg_version = excluded.kg_version, parts_done = excluded.parts_done,
       state = excluded.state, updated_at = excluded.updated_at`,
    [lessonId, partsDone, JSON.stringify(state), now.toISOString()],
  );
}

/** 저장한 뒤 콘텐츠가 새 버전으로 바뀌었으면 null. 토막이나 문제가 달라졌을 수 있다. */
export async function loadResume(db: Db, lessonId: string): Promise<SavedProgress | null> {
  const row = await db.getFirstAsync<{ partsDone: number; state: string }>(
    `SELECT r.parts_done AS partsDone, r.state FROM lesson_resume r
     JOIN content.meta m ON m.key = 'kg_version' AND m.value = r.kg_version
     WHERE r.lesson_id = ?`,
    [lessonId],
  );
  if (!row) return null;
  return { partsDone: row.partsDone, ...(JSON.parse(row.state) as Omit<SavedProgress, 'partsDone'>) };
}

/** 레슨을 마치면 지운다. 트랜잭션은 부르는 쪽에서 연다. */
export async function clearResume(db: Db, lessonId: string): Promise<void> {
  await db.runAsync('DELETE FROM lesson_resume WHERE lesson_id = ?', [lessonId]);
}
