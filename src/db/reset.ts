import type { Db } from './types';

/** 학습 기록이 든 테이블. 새로 만들면 여기에도 더한다. 프로필, 앱 상태, 받은 콘텐츠는 넣지 않는다. */
const LEARNING_TABLES = [
  'user_lexeme_state',
  'review_log',
  'lesson_progress',
  'daily_activity',
  'my_verse',
  'lesson_event',
  'lesson_resume',
];

/** 학습 기록과 나의 말씀 모음을 모두 지운다. 프로필과 알림 설정은 그대로 둔다. 되돌릴 수 없다. */
export async function resetLearning(db: Db): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (const table of LEARNING_TABLES) await db.runAsync(`DELETE FROM ${table}`, []);
  });
}
