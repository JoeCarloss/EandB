import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { useDatabase } from '../../src/db/DatabaseProvider';
import { LessonPlayer } from '../../src/lesson/LessonPlayer';
import { loadLesson } from '../../src/lesson/load-lesson';
import type { Lesson } from '../../src/lesson/types';
import { FallbackGenerator } from '../../src/slm/example-generator';
import { ErrorView } from '../../src/ui/ErrorView';
import { Screen } from '../../src/ui/Screen';

export default function LessonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const db = useDatabase();
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    loadLesson(db, new FallbackGenerator(db), id).then(setLesson, setError);
  }, [db, id]);

  const goHome = useCallback(() => router.dismissTo('/'), [router]);

  return (
    <Screen>
      {error ? (
        <ErrorView title="레슨을 진행하지 못했어요." error={error} actionLabel="홈으로" onAction={goHome} />
      ) : (
        lesson && <LessonPlayer db={db} lesson={lesson} onExit={goHome} onError={setError} />
      )}
    </Screen>
  );
}
