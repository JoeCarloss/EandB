import { toLocalDate, type LocalDate } from '../domain/local-date';
import { REVIEW_XP } from '../domain/score';
import { applyReviewAnswer } from '../domain/srs';
import { parseStep } from '../lesson/parse-step';
import type { Register } from '../lesson/types';
import { addActivity, logAnswer } from './learning-log';
import type { Db } from './types';

/** 한 세션의 최대 장수. 넘치는 카드는 다음 세션에 나온다. */
export const REVIEW_SESSION_SIZE = 10;

export interface ReviewCard {
  lexemeId: number;
  lemma: string;
  /** 소리로 읽을 말 */
  speechText: string;
  register: Register;
  choices: string[];
  answerIndex: number;
}

type WarmupChoices = Pick<ReviewCard, 'lexemeId' | 'choices' | 'answerIndex'>;

/** 표현마다 레슨의 warmup 카드를 찾아 둔다. 사람이 고른 오답 보기를 복습에서도 쓰기 위함이다. */
async function loadWarmupCards(db: Db): Promise<Map<number, WarmupChoices>> {
  const rows = await db.getAllAsync<{ payloadJson: string }>(
    "SELECT payload_json AS payloadJson FROM content.lesson_step WHERE type = 'warmup' ORDER BY id",
    [],
  );
  const cards = new Map<number, WarmupChoices>();
  for (const { payloadJson } of rows) {
    const step = parseStep('warmup', payloadJson);
    if (step.type !== 'warmup') continue;
    for (const card of step.cards) if (!cards.has(card.lexemeId)) cards.set(card.lexemeId, card);
  }
  return cards;
}

/** 오늘까지 만기인 카드 전부. 오래 밀린 것부터 나온다. */
export async function loadDueCards(db: Db, today: LocalDate): Promise<ReviewCard[]> {
  // 조건은 domain/srs.ts의 isDue와 같아야 한다.
  const due = await db.getAllAsync<Omit<ReviewCard, 'choices' | 'answerIndex'>>(
    `SELECT l.id AS lexemeId, l.lemma, COALESCE(l.speech_text, l.lemma) AS speechText, l.register
     FROM user_lexeme_state s JOIN content.lexeme l ON l.id = s.lexeme_id
     WHERE s.status = 'learning' AND s.due_date <= ? AND l.deprecated = 0
     ORDER BY s.due_date, l.id`,
    [today],
  );
  const cards = await loadWarmupCards(db);
  return due.flatMap(({ lexemeId, ...word }) => {
    const card = cards.get(lexemeId);
    return card ? [{ ...card, ...word }] : [];
  });
}

export async function recordReviewAnswer(
  db: Db,
  answer: { lexemeId: number; isCorrect: boolean; responseMs: number },
  now: Date,
): Promise<void> {
  const { lexemeId, isCorrect, responseMs } = answer;
  const result = isCorrect ? 'correct' : 'wrong';
  await db.withTransactionAsync(() =>
    logAnswer(db, { lexemeId, lessonId: null, stepType: 'review', result, responseMs }, now, (before) => {
      if (!before) throw new Error(`표현 ${lexemeId}의 학습 기록이 없음`);
      return applyReviewAnswer(before, isCorrect, toLocalDate(now));
    }),
  );
}

/** 세션을 끝까지 마쳤을 때만 부른다. 그날이 학습일로 인정된다. */
export async function completeReview(db: Db, now: Date): Promise<{ xp: number }> {
  await addActivity(db, toLocalDate(now), { lessons: 0, reviews: 1, xp: REVIEW_XP });
  return { xp: REVIEW_XP };
}
