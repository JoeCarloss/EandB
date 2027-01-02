import { toLocalDate, type LocalDate } from '../domain/local-date';
import { relearn, type LexemeState } from '../domain/srs';
import { loadState, saveState } from './learning-log';
import type { Db } from './types';

export interface Word {
  lexemeId: number;
  lemma: string;
  koMeaning: string;
  status: LexemeState['status'];
  /** 학습 중일 때만 의미가 있다. */
  dueDate: LocalDate;
}

/** S7의 학습 단어 목록. 학습 중인 것을 복습이 가까운 순서로 먼저 보여준다. */
export function loadWords(db: Db): Promise<Word[]> {
  return db.getAllAsync<Word>(
    `SELECT l.id AS lexemeId, l.lemma, l.ko_meaning AS koMeaning, s.status, s.due_date AS dueDate
     FROM user_lexeme_state s JOIN content.lexeme l ON l.id = s.lexeme_id
     WHERE l.deprecated = 0
     ORDER BY s.status <> 'learning', CASE s.status WHEN 'learning' THEN s.due_date END, l.id`,
    [],
  );
}

/** 아는 표현이나 익힌 표현을 다시 학습한다. 답한 것이 아니므로 응답 이력에는 남기지 않는다. */
export async function relearnWord(db: Db, lexemeId: number, now: Date): Promise<void> {
  await db.withTransactionAsync(async () => {
    const state = await loadState(db, lexemeId);
    if (!state) throw new Error(`표현 ${lexemeId}의 학습 기록이 없음`);
    await saveState(db, lexemeId, relearn(state, toLocalDate(now)));
  });
}
