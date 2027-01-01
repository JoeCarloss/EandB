import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { useDatabase } from '../src/db/DatabaseProvider';
import { loadLearningWords } from '../src/db/overview';
import { ErrorView } from '../src/ui/ErrorView';
import { Screen } from '../src/ui/Screen';
import { colors } from '../src/ui/theme';
import { useScreenData } from '../src/ui/use-screen-data';

/** '2027-01-02' → '1월 2일' */
function formatDate(date: string): string {
  const [, month, day] = date.split('-').map(Number);
  return `${month}월 ${day}일`;
}

/** S7 학습 단어 목록 */
export default function WordsScreen() {
  const db = useDatabase();
  const router = useRouter();
  const load = useCallback(() => loadLearningWords(db), [db]);
  const { data, error, reload } = useScreenData(load);

  return (
    <Screen title="학습 단어" onBack={router.back}>
      {error ? (
        <ErrorView title="목록을 불러오지 못했어요." error={error} actionLabel="다시 시도" onAction={reload} />
      ) : (
        <FlatList
          data={data ?? []}
          keyExtractor={(word) => String(word.lexemeId)}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            data ? <Text style={styles.text}>아직 학습 중인 단어가 없어요.</Text> : undefined
          }
          renderItem={({ item }) => (
            <View style={styles.word}>
              <Text style={styles.lemma}>{item.lemma}</Text>
              <Text style={styles.text}>{item.koMeaning}</Text>
              <Text style={styles.text}>{`다음 복습 ${formatDate(item.dueDate)}`}</Text>
            </View>
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 20, gap: 10 },
  word: { padding: 14, gap: 3, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  lemma: { fontSize: 17, fontWeight: '700', color: colors.text },
  text: { fontSize: 15, color: colors.muted },
});
