import { StyleSheet, Text, View } from 'react-native';

import type { LessonSummary } from '../db/progress';
import { Button } from '../ui/Button';
import { colors } from '../ui/theme';
import { PageFrame } from './components';

/** S5 레슨 완료 */
export function LessonComplete({
  summary,
  chapterTitle,
  onHome,
}: {
  summary: LessonSummary;
  /** 완독 레슨이면 장의 이름 */
  chapterTitle?: string;
  onHome: () => void;
}) {
  return (
    <PageFrame footer={<Button label="홈으로" onPress={onHome} />}>
      <Text style={styles.title}>{chapterTitle ? `${chapterTitle} 완독` : '레슨 완료'}</Text>
      <View style={styles.stat}>
        <Text style={styles.text}>말씀과 함께한 날</Text>
        <Text style={styles.value}>{`${summary.learningDays}일`}</Text>
      </View>
      <Text style={styles.heading}>내일 복습할 단어</Text>
      {summary.tomorrowWords.length === 0 && <Text style={styles.text}>내일 복습할 단어가 없어요.</Text>}
      {summary.tomorrowWords.map((word) => (
        <View key={word.lexemeId} style={styles.word}>
          <Text style={styles.lemma}>{word.lemma}</Text>
          <Text style={styles.text}>{word.koMeaning}</Text>
        </View>
      ))}
    </PageFrame>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 28, fontWeight: '700', color: colors.primary, textAlign: 'center', marginTop: 24 },
  stat: { padding: 16, gap: 4, borderRadius: 10, alignItems: 'center', backgroundColor: colors.surface },
  value: { fontSize: 24, fontWeight: '700', color: colors.text },
  heading: { fontSize: 17, fontWeight: '700', color: colors.text, marginTop: 8 },
  word: { padding: 14, gap: 2, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  lemma: { fontSize: 16, fontWeight: '700', color: colors.text },
  text: { fontSize: 15, color: colors.muted },
});
