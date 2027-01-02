import { Redirect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useDatabase } from '../src/db/DatabaseProvider';
import { loadHome } from '../src/db/overview';
import { loadProfile } from '../src/db/profile';
import { formatReference } from '../src/lesson/verse-reference';
import { Button } from '../src/ui/Button';
import { ErrorView } from '../src/ui/ErrorView';
import { Screen } from '../src/ui/Screen';
import { colors } from '../src/ui/theme';
import { useScreenData } from '../src/ui/use-screen-data';

/** S2 홈. 지금 할 일을 하나만 보여준다. 처음 켰으면 온보딩으로 보낸다. */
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

  const { learningDays, dueCount, todayLesson, replayLesson } = data.home;
  const lesson = todayLesson ?? replayLesson;
  // 만기 복습이 있으면 복습을 먼저 하고, 복습이 끝나면 레슨으로 이어진다.
  const action = () => {
    if (dueCount > 0) {
      return {
        label: todayLesson ? '복습하고 레슨 시작' : '복습 시작',
        onPress: () => router.push('/review'),
      };
    }
    return {
      label: todayLesson ? '레슨 시작' : '레슨 다시 하기',
      disabled: !lesson,
      onPress: () => router.push(`/lesson/${lesson!.id}`),
    };
  };

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.days}>{`말씀과 함께한 날 ${learningDays}일`}</Text>
        <Button label="설정" variant="text" onPress={() => router.push('/settings')} />
      </View>
      <View style={styles.body}>
        <View style={styles.lesson}>
          <Text style={styles.caption}>{todayLesson ? '오늘의 레슨' : '모든 레슨을 마쳤어요. 다시 만나 볼 말씀'}</Text>
          {lesson && (
            <>
              <Text style={styles.title}>{lesson.titleKo}</Text>
              <Text style={styles.caption}>{describe(lesson)}</Text>
            </>
          )}
        </View>
        <View style={styles.review}>
          <Text style={styles.reviewText}>
            {dueCount > 0 ? `복습 대기 ${dueCount}장` : '복습 대기 없음'}
          </Text>
        </View>
      </View>
      <View style={styles.footer}>
        <Button {...action()} />
        <Button label="나의 말씀 모음" variant="secondary" onPress={() => router.push('/verses')} />
        <Button label="전체 경로 보기" variant="text" onPress={() => router.push('/path')} />
      </View>
    </Screen>
  );
}

function describe({ verseId, estSeconds }: { verseId: string; estSeconds: number | null }): string {
  const reference = formatReference(verseId);
  return estSeconds ? `${reference} · 약 ${Math.round(estSeconds / 60)}분` : reference;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 20, paddingRight: 4 },
  days: { fontSize: 17, fontWeight: '700', color: colors.highlight },
  body: { flex: 1, padding: 20, gap: 12 },
  lesson: { padding: 24, gap: 8, borderRadius: 14, backgroundColor: colors.surface },
  caption: { fontSize: 15, color: colors.muted },
  title: { fontSize: 26, fontWeight: '700', color: colors.text },
  review: { padding: 16, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  reviewText: { fontSize: 16, color: colors.text, textAlign: 'center' },
  footer: { paddingHorizontal: 20, paddingVertical: 12, gap: 8 },
});
