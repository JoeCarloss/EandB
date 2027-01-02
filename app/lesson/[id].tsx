import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { useDatabase } from '../../src/db/DatabaseProvider';
import { loadResume } from '../../src/db/lesson-resume';
import { loadOpening } from '../../src/db/opening';
import { loadProfile } from '../../src/db/profile';
import { LessonPlayer } from '../../src/lesson/LessonPlayer';
import { findResumePoint, type ResumePoint } from '../../src/lesson/lesson-flow';
import { loadLesson } from '../../src/lesson/load-lesson';
import type { Lesson } from '../../src/lesson/types';
import { FallbackGenerator } from '../../src/slm/example-generator';
import { ErrorView } from '../../src/ui/ErrorView';
import { Screen } from '../../src/ui/Screen';

export default function LessonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const db = useDatabase();
  const [loaded, setLoaded] = useState<{ lesson: Lesson; resume: ResumePoint | null; silentMode: boolean } | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    const load = async () => {
      const lesson = await loadLesson(db, new FallbackGenerator(db), id);
      const saved = await loadResume(db, id);
      const resume = saved && findResumePoint(lesson.pages, saved);
      // 이어 할 때는 지난 구절이나 이어 읽기를 다시 내지 않는다.
      const opening = resume ? null : await loadOpening(db, id, new Date());
      if (opening) lesson.pages.unshift(opening);
      setLoaded({ lesson, resume, silentMode: (await loadProfile(db))?.silentMode ?? false });
    };
    load().catch(setError);
  }, [db, id]);

  const goHome = useCallback(() => router.dismissTo('/'), [router]);

  return (
    <Screen>
      {error ? (
        <ErrorView title="레슨을 진행하지 못했어요." error={error} actionLabel="홈으로" onAction={goHome} />
      ) : (
        loaded && <LessonPlayer db={db} {...loaded} onExit={goHome} onError={setError} />
      )}
    </Screen>
  );
}
