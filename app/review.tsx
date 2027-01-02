import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { useDatabase } from '../src/db/DatabaseProvider';
import { loadLessons, suggestLessons } from '../src/db/overview';
import { loadProfile } from '../src/db/profile';
import { loadDueCards, REVIEW_SESSION_SIZE, type ReviewCard } from '../src/db/review';
import { toLocalDate } from '../src/domain/local-date';
import { ReviewSession } from '../src/lesson/ReviewSession';
import { ErrorView } from '../src/ui/ErrorView';
import { Screen } from '../src/ui/Screen';

/** S6 복습 세션. 카드 목록은 들어올 때 한 번만 정한다. */
export default function ReviewScreen() {
  const db = useDatabase();
  const router = useRouter();
  const [session, setSession] = useState<{ cards: ReviewCard[]; lessonId: string | null; silentMode: boolean } | null>(
    null,
  );
  const [error, setError] = useState<Error | null>(null);
  const goHome = useCallback(() => router.dismissTo('/'), [router]);

  useEffect(() => {
    const load = async () => {
      const due = await loadDueCards(db, toLocalDate(new Date()));
      if (due.length === 0) {
        goHome();
        return;
      }
      // 홈의 버튼이 가리키는 레슨으로 이어진다.
      const { chapter } = suggestLessons(await loadLessons(db));
      const profile = await loadProfile(db);
      setSession({
        cards: due.slice(0, REVIEW_SESSION_SIZE),
        lessonId: chapter && !chapter.isReplay ? chapter.lesson.id : null,
        silentMode: profile?.silentMode ?? false,
      });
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
            silentMode={session.silentMode}
            onStartLesson={lessonId ? () => router.replace(`/lesson/${lessonId}`) : null}
            onExit={goHome}
            onError={setError}
          />
        )
      )}
    </Screen>
  );
}
