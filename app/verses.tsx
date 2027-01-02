import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { FlatList, Pressable, StyleSheet, Text } from 'react-native';

import { useDatabase } from '../src/db/DatabaseProvider';
import { loadMyVerses, type MyVerse } from '../src/db/my-verse';
import { BibleLabel, MyTranslationLabel } from '../src/lesson/components';
import { formatReference } from '../src/lesson/verse-reference';
import { ErrorView } from '../src/ui/ErrorView';
import { Screen } from '../src/ui/Screen';
import { colors } from '../src/ui/theme';
import { useScreenData } from '../src/ui/use-screen-data';

function formatDate(iso: string): string {
  const date = new Date(iso);
  return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일`;
}

/** S8 나의 말씀 모음 */
export default function VersesScreen() {
  const db = useDatabase();
  const router = useRouter();
  const load = useCallback(() => loadMyVerses(db), [db]);
  const { data, error, reload } = useScreenData(load);

  return (
    <Screen title="나의 말씀 모음" onBack={router.back}>
      {error ? (
        <ErrorView title="말씀을 불러오지 못했어요." error={error} actionLabel="다시 시도" onAction={reload} />
      ) : (
        <FlatList
          data={data ?? []}
          keyExtractor={(verse) => `${verse.lessonId} ${verse.verseId}`}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            data ? <Text style={styles.date}>레슨을 마치면 그 구절과 내 번역이 여기에 모여요.</Text> : undefined
          }
          renderItem={({ item }) => (
            <VerseCard verse={item} onPress={() => router.push(`/verse/${item.lessonId}`)} />
          )}
        />
      )}
    </Screen>
  );
}

/** 레슨이 없어진 구절은 위치와 번역만 보여주고 누를 수 없다. */
function VerseCard({ verse, onPress }: { verse: MyVerse; onPress: () => void }) {
  const { english } = verse;
  return (
    <Pressable
      accessibilityRole={english ? 'button' : undefined}
      disabled={!english}
      onPress={onPress}
      style={styles.card}
    >
      <Text style={styles.reference}>{formatReference(verse.verseId)}</Text>
      {english && (
        <>
          <BibleLabel translationId={english.translationId} isPartial={english.isPartial} />
          <Text style={styles.english}>{english.text}</Text>
        </>
      )}
      <MyTranslationLabel />
      <Text style={styles.translation}>{verse.translationKo}</Text>
      <Text style={styles.date}>{`${formatDate(verse.completedAt)}에 마침`}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { padding: 20, gap: 12 },
  card: { padding: 16, gap: 6, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  reference: { fontSize: 16, fontWeight: '700', color: colors.text },
  english: { fontSize: 18, lineHeight: 27, color: colors.text },
  translation: { fontSize: 16, lineHeight: 24, color: colors.text },
  date: { fontSize: 14, color: colors.muted },
});
