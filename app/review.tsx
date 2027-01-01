import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { useDatabase } from '../src/db/DatabaseProvider';
import { loadTodayLesson } from '../src/db/overview';
import { loadDueCards, REVIEW_SESSION_SIZE, type ReviewCard } from '../src/db/review';
import { toLocalDate } from '../src/domain/local-date';
import { ReviewSession } from '../src/lesson/ReviewSession';
import { ErrorView } from '../src/ui/ErrorView';
import { Screen } from '../src/ui/Screen';

/** S6 복습 세션. 카드 목록은 들어올 때 한 번만 정한다. */
export default function ReviewScreen() {
  const db = useDatabase();
  const router = useRouter();
  const [session, setSession] = useState<{ cards: ReviewCard[]; lessonId: string | null } | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const goHome = useCallback(() => router.dismissTo('/'), [router]);

  useEffect(() => {
    const load = async () => {
      const due = await loadDueCards(db, toLocalDate(new Date()));
      if (due.length === 0) {
        goHome();
        return;
      }
      const lesson = await loadTodayLesson(db);
      setSession({ cards: due.slice(0, REVIEW_SESSION_SIZE), lessonId: lesson?.id ?? null });
    };
    load().catch(setError);
  }, [db, goHome]);

  const lessonId = session?.lessonId;
  return (
    <Screen>
      {error ? (
        <ErrorView title="복습을 진행하지 못했어요." error={error} actionLabel="홈으로" onAction={goHome} />
      ) : (
        session && (
          <ReviewSession
            db={db}
            cards={session.cards}
            onStartLesson={lessonId ? () => router.replace(`/lesson/${lessonId}`) : null}
            onExit={goHome}
            onError={setError}
          />
        )
      )}
    </Screen>
  );
}
