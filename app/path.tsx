import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, SectionList, StyleSheet, Text } from 'react-native';

import { useDatabase } from '../src/db/DatabaseProvider';
import { loadLessons, type LessonListItem } from '../src/db/overview';
import { bookName } from '../src/lesson/verse-reference';
import { ErrorView } from '../src/ui/ErrorView';
import { Screen } from '../src/ui/Screen';
import { colors } from '../src/ui/theme';
import { useScreenData } from '../src/ui/use-screen-data';

/** 레슨 순서를 지키면서 책과 장이 같은 것끼리 묶는다. */
function groupByChapter(lessons: LessonListItem[]) {
  const sections = new Map<string, { title: string; data: LessonListItem[] }>();
  for (const lesson of lessons) {
    const title = `${bookName(lesson.book)} ${lesson.chapter}장`;
    const section = sections.get(title) ?? { title, data: [] };
    section.data.push(lesson);
    sections.set(title, section);
  }
  return [...sections.values()];
}

/** S3 경로. 잠긴 레슨은 없다. */
export default function PathScreen() {
  const db = useDatabase();
  const router = useRouter();
  const load = useCallback(() => loadLessons(db), [db]);
  const { data, error, reload } = useScreenData(load);
  const nextId = data?.find((lesson) => !lesson.isCompleted)?.id;

  return (
    <Screen title="경로" onBack={router.back}>
      {error ? (
        <ErrorView title="목록을 불러오지 못했어요." error={error} actionLabel="다시 시도" onAction={reload} />
      ) : (
        <SectionList
          sections={groupByChapter(data ?? [])}
          keyExtractor={(lesson) => lesson.id}
          contentContainerStyle={styles.list}
          renderSectionHeader={({ section }) => <Text style={styles.chapter}>{section.title}</Text>}
          renderItem={({ item, index }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${index + 1}. ${item.titleKo}${item.isCompleted ? ', 완료' : ''}`}
              onPress={() => router.push(`/lesson/${item.id}`)}
              style={[styles.lesson, item.id === nextId && styles.nextLesson]}
            >
              <Text style={[styles.title, item.isCompleted && styles.completed]}>
                {`${item.isCompleted ? '✓ ' : ''}${index + 1}. ${item.titleKo}`}
              </Text>
            </Pressable>
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 20, gap: 10 },
  chapter: { fontSize: 17, fontWeight: '700', color: colors.text, backgroundColor: colors.background, paddingVertical: 6 },
  lesson: { minHeight: 52, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: colors.border, justifyContent: 'center' },
  nextLesson: { borderWidth: 2, borderColor: colors.accent, backgroundColor: colors.surface },
  title: { fontSize: 16, color: colors.text },
  completed: { color: colors.accent, fontWeight: '700' },
});
