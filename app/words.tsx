import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { SectionList, StyleSheet, Text, View } from 'react-native';

import { useDatabase } from '../src/db/DatabaseProvider';
import { loadWords, relearnWord, type Word } from '../src/db/words';
import { Button } from '../src/ui/Button';
import { ErrorView } from '../src/ui/ErrorView';
import { Screen } from '../src/ui/Screen';
import { colors } from '../src/ui/theme';
import { useScreenData } from '../src/ui/use-screen-data';

const SECTIONS: { status: Word['status']; title: string }[] = [
  { status: 'learning', title: '학습 중' },
  { status: 'known_claimed', title: '이미 아는 표현' },
  { status: 'mastered', title: '익힌 표현' },
];

/** '2027-01-02' → '1월 2일' */
function formatDate(date: string): string {
  const [, month, day] = date.split('-').map(Number);
  return `${month}월 ${day}일`;
}

/** 상태별로 나눈다. 비어 있는 상태는 보여주지 않는다. */
const groupByStatus = (words: Word[]) =>
  SECTIONS.map(({ status, title }) => {
    const data = words.filter((word) => word.status === status);
    return { title: `${title} ${data.length}개`, data };
  }).filter(({ data }) => data.length > 0);

/** S7 학습 단어 목록 */
export default function WordsScreen() {
  const db = useDatabase();
  const router = useRouter();
  const load = useCallback(() => loadWords(db), [db]);
  const { data, error, reload } = useScreenData(load);
  const [saveError, setSaveError] = useState<Error | null>(null);

  const relearn = (lexemeId: number) => void relearnWord(db, lexemeId, new Date()).then(reload, setSaveError);
  const retry = () => {
    setSaveError(null);
    reload();
  };

  const shownError = error ?? saveError;
  return (
    <Screen title="학습 단어" onBack={router.back}>
      {shownError ? (
        <ErrorView title="목록을 처리하지 못했어요." error={shownError} actionLabel="다시 시도" onAction={retry} />
      ) : (
        <SectionList
          sections={groupByStatus(data ?? [])}
          keyExtractor={(word) => String(word.lexemeId)}
          contentContainerStyle={styles.list}
          stickySectionHeadersEnabled={false}
          ListEmptyComponent={data ? <Text style={styles.text}>아직 배운 단어가 없어요.</Text> : undefined}
          renderSectionHeader={({ section }) => <Text style={styles.heading}>{section.title}</Text>}
          renderItem={({ item }) => (
            <View style={styles.word}>
              <Text style={styles.lemma}>{item.lemma}</Text>
              <Text style={styles.text}>{item.koMeaning}</Text>
              {item.status === 'learning' ? (
                <Text style={styles.text}>{`다음 복습 ${formatDate(item.dueDate)}`}</Text>
              ) : (
                <Button label="다시 학습하기" variant="text" onPress={() => relearn(item.lexemeId)} />
              )}
            </View>
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 20, gap: 10 },
  heading: { fontSize: 17, fontWeight: '700', color: colors.text, marginTop: 8 },
  word: { padding: 14, gap: 3, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  lemma: { fontSize: 17, fontWeight: '700', color: colors.text },
  text: { fontSize: 15, color: colors.muted },
});
