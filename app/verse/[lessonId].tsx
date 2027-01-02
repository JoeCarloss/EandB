import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';

import { useDatabase } from '../../src/db/DatabaseProvider';
import { loadMyTodayVerse } from '../../src/db/my-verse';
import { TodayVersePage } from '../../src/lesson/pages';
import { ErrorView } from '../../src/ui/ErrorView';
import { Screen } from '../../src/ui/Screen';
import { useScreenData } from '../../src/ui/use-screen-data';

/** 나의 말씀 모음에서 다시 보는 오늘의 말씀 */
export default function VerseScreen() {
  const { lessonId } = useLocalSearchParams<{ lessonId: string }>();
  const router = useRouter();
  const db = useDatabase();
  const load = useCallback(() => loadMyTodayVerse(db, lessonId), [db, lessonId]);
  const { data, error } = useScreenData(load);

  return (
    <Screen>
      {error ? (
        <ErrorView title="말씀을 불러오지 못했어요." error={error} actionLabel="돌아가기" onAction={router.back} />
      ) : (
        data && (
          <TodayVersePage
            page={{ kind: 'today_verse', verses: data.verses }}
            translations={data.translations}
            actionLabel="닫기"
            onNext={router.back}
          />
        )
      )}
    </Screen>
  );
}
