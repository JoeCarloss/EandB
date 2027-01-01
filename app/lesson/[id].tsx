import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useDatabase } from '../../src/db/DatabaseProvider';
import { LessonPlayer } from '../../src/lesson/LessonPlayer';
import { loadLesson } from '../../src/lesson/load-lesson';
import type { Lesson } from '../../src/lesson/types';
import { FallbackGenerator } from '../../src/slm/example-generator';
import { Button } from '../../src/ui/Button';
import { colors } from '../../src/ui/theme';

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
    <SafeAreaView style={styles.container}>
      {error ? (
        <View style={styles.error}>
          <Text>레슨을 진행하지 못했어요.</Text>
          <Text>{error.message}</Text>
          <Button label="홈으로" onPress={goHome} />
        </View>
      ) : (
        lesson && <LessonPlayer db={db} lesson={lesson} onExit={goHome} onError={setError} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  error: { flex: 1, padding: 24, gap: 12, justifyContent: 'center' },
});
