import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useDatabase } from '../src/db/DatabaseProvider';
import { loadSources, type Source } from '../src/db/sources';
import { ErrorView } from '../src/ui/ErrorView';
import { Screen } from '../src/ui/Screen';
import { colors } from '../src/ui/theme';
import { useScreenData } from '../src/ui/use-screen-data';

/** S7 출처와 이용 조건 */
export default function SourcesScreen() {
  const db = useDatabase();
  const router = useRouter();
  const load = useCallback(() => loadSources(db), [db]);
  const { data, error, reload } = useScreenData(load);

  return (
    <Screen title="출처와 이용 조건" onBack={router.back}>
      {error ? (
        <ErrorView title="출처를 불러오지 못했어요." error={error} actionLabel="다시 시도" onAction={reload} />
      ) : (
        data && (
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.heading}>성경 본문</Text>
            <Text style={styles.text}>본문은 고치지 않고 원문 그대로 보여줘요.</Text>
            {data.translations.map((source) => (
              <SourceCard key={source.name} {...source} />
            ))}
            <Text style={styles.heading}>단어 수준</Text>
            <Text style={styles.text}>표현의 수준과 레슨의 등급을 정할 때 참고했어요.</Text>
            <SourceCard {...data.wordList} />
          </ScrollView>
        )
      )}
    </Screen>
  );
}

function SourceCard({ name, terms }: Source) {
  return (
    <View style={styles.card}>
      <Text style={styles.name}>{name}</Text>
      {terms && <Text style={styles.text}>{terms}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 12 },
  heading: { fontSize: 17, fontWeight: '700', color: colors.text, marginTop: 8 },
  card: { padding: 16, gap: 6, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  name: { fontSize: 16, fontWeight: '700', color: colors.text },
  text: { fontSize: 15, lineHeight: 22, color: colors.muted },
});
