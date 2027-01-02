import { Redirect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useDatabase } from '../src/db/DatabaseProvider';
import { loadHome, type LessonListItem } from '../src/db/overview';
import { loadProfile } from '../src/db/profile';
import { describeLesson } from '../src/lesson/verse-reference';
import { Button } from '../src/ui/Button';
import { ErrorView } from '../src/ui/ErrorView';
import { Screen } from '../src/ui/Screen';
import { colors } from '../src/ui/theme';
import { useScreenData } from '../src/ui/use-screen-data';

/** S2 홈. 버튼은 배우는 장의 다음 레슨이고, 짧은 말씀 하나를 그 아래에 둔다(Q-73). 처음 켰으면 온보딩으로 보낸다. */
export default function HomeScreen() {
  const db = useDatabase();
  const router = useRouter();
  const load = useCallback(
    async () => ({ profile: await loadProfile(db), home: await loadHome(db, new Date()) }),
    [db],
  );
  const { data, error, reload } = useScreenData(load);

  if (error) {
    return (
      <Screen>
        <ErrorView title="홈을 불러오지 못했어요." error={error} actionLabel="다시 시도" onAction={reload} />
      </Screen>
    );
  }
  if (!data) return <Screen>{null}</Screen>;
  if (!data.profile) return <Redirect href="/onboarding" />;

  const { learningDays, dueCount, chapter, shortVerse } = data.home;
  const hasNext = chapter !== null && !chapter.isReplay;
  const open = (lesson: LessonListItem) => router.push(`/lesson/${lesson.id}`);
  // 만기 복습이 있으면 복습을 먼저 하고, 복습이 끝나면 레슨으로 이어진다.
  const action = () => {
    if (dueCount > 0) {
      return {
        label: hasNext ? '복습하고 레슨 시작' : '복습 시작',
        onPress: () => router.push('/review'),
      };
    }
    return {
      label: hasNext ? '레슨 시작' : '레슨 다시 하기',
      disabled: !chapter,
      onPress: () => open(chapter!.lesson),
    };
  };

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.days}>{`말씀과 함께한 날 ${learningDays}일`}</Text>
        <Button label="설정" variant="text" onPress={() => router.push('/settings')} />
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
        {chapter && (
          <View style={styles.lesson}>
            <Text style={styles.caption}>
              {chapter.isReplay ? '장을 모두 마쳤어요. 다시 만나 볼 말씀' : `${chapter.lesson.pathTitle} 읽는 중`}
            </Text>
            <Text style={styles.title}>{chapter.lesson.titleKo}</Text>
            <Text style={styles.caption}>{describe(chapter.lesson)}</Text>
            <ProgressDots {...chapter.progress} />
          </View>
        )}
        {shortVerse && (
          <Pressable accessibilityRole="button" onPress={() => open(shortVerse.lesson)} style={styles.shortVerse}>
            <Text style={styles.caption}>{shortVerse.isReplay ? '짧은 말씀 다시 만나기' : '짧은 말씀'}</Text>
            <Text style={styles.shortTitle}>{shortVerse.lesson.titleKo}</Text>
            <Text style={styles.caption}>{describe(shortVerse.lesson)}</Text>
          </Pressable>
        )}
        <View style={styles.review}>
          <Text style={styles.reviewText}>
            {dueCount > 0 ? `복습 대기 ${dueCount}장` : '복습 대기 없음'}
          </Text>
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <Button {...action()} />
        <Button label="나의 말씀 모음" variant="secondary" onPress={() => router.push('/verses')} />
        <Button label="전체 경로 보기" variant="text" onPress={() => router.push('/path')} />
      </View>
    </Screen>
  );
}

function describe(lesson: LessonListItem): string {
  const reference = describeLesson(lesson);
  return lesson.estSeconds ? `${reference} · 약 ${Math.round(lesson.estSeconds / 60)}분` : reference;
}

/** 장의 레슨마다 칸 하나. 마친 수만큼 채운다. */
function ProgressDots({ done, total }: { done: number; total: number }) {
  return (
    <View accessible accessibilityLabel={`레슨 ${total}개 중 ${done}개 마침`} style={styles.progress}>
      <View style={styles.dots}>
        {Array.from({ length: total }, (_, index) => (
          <View key={index} style={[styles.dot, index < done && styles.dotDone]} />
        ))}
      </View>
      <Text style={styles.caption}>{`${done}/${total}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 20, paddingRight: 4 },
  days: { fontSize: 17, fontWeight: '700', color: colors.highlight },
  scroll: { flex: 1 },
  body: { padding: 20, gap: 12 },
  lesson: { padding: 24, gap: 8, borderRadius: 14, backgroundColor: colors.surface },
  caption: { fontSize: 15, color: colors.muted },
  title: { fontSize: 26, fontWeight: '700', color: colors.text },
  shortVerse: { padding: 16, gap: 4, borderRadius: 14, borderWidth: 1, borderColor: colors.border },
  shortTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  dots: { flex: 1, flexDirection: 'row', gap: 4 },
  dot: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.border },
  dotDone: { backgroundColor: colors.accent },
  review: { padding: 16, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  reviewText: { fontSize: 16, color: colors.text, textAlign: 'center' },
  footer: { paddingHorizontal: 20, paddingVertical: 12, gap: 8 },
});
