import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, SectionList, StyleSheet, Text } from 'react-native';

import { useDatabase } from '../src/db/DatabaseProvider';
import { findNextLesson, loadLessons, progressOf, type LessonListItem } from '../src/db/overview';
import { gradeName } from '../src/db/profile';
import { describeLesson } from '../src/lesson/verse-reference';
import { ErrorView } from '../src/ui/ErrorView';
import { Screen } from '../src/ui/Screen';
import { colors } from '../src/ui/theme';
import { useScreenData } from '../src/ui/use-screen-data';

/** 장은 마친 레슨 수를, 짧은 말씀은 주제를 적는다. */
function titleOf({ pathId, pathKind, pathTitle }: LessonListItem, lessons: LessonListItem[]): string {
  if (pathKind === 'topic') return `짧은 말씀 · ${pathTitle}`;
  const { done, total } = progressOf(lessons, pathId);
  return `${pathTitle} · ${total}개 중 ${done}개 마침`;
}

/** 레슨의 순서를 지키면서 장과 주제별로 묶는다. */
function groupByPath(lessons: LessonListItem[]) {
  const sections = new Map<string, { title: string; data: LessonListItem[] }>();
  for (const lesson of lessons) {
    const section = sections.get(lesson.pathId) ?? { title: titleOf(lesson, lessons), data: [] };
    section.data.push(lesson);
    sections.set(lesson.pathId, section);
  }
  return [...sections.values()];
}

const describe = (lesson: LessonListItem) => `${describeLesson(lesson)} · ${gradeName(lesson.level)}`;

/** S3 경로. 잠긴 레슨은 없다. */
export default function PathScreen() {
  const db = useDatabase();
  const router = useRouter();
  const load = useCallback(() => loadLessons(db), [db]);
  const { data, error, reload } = useScreenData(load);
  const nextId = findNextLesson(data ?? [])?.id;

  return (
    <Screen title="경로" onBack={router.back}>
      {error ? (
        <ErrorView title="목록을 불러오지 못했어요." error={error} actionLabel="다시 시도" onAction={reload} />
      ) : (
        <SectionList
          sections={groupByPath(data ?? [])}
          keyExtractor={(lesson) => lesson.id}
          contentContainerStyle={styles.list}
          renderSectionHeader={({ section }) => <Text style={styles.topic}>{section.title}</Text>}
          renderItem={({ item, index }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${index + 1}. ${item.titleKo}, ${describe(item)}${item.isCompleted ? ', 완료' : ''}`}
              onPress={() => router.push(`/lesson/${item.id}`)}
              style={[styles.lesson, item.id === nextId && styles.nextLesson]}
            >
              <Text style={[styles.title, item.isCompleted && styles.completed]}>
                {`${item.isCompleted ? '✓ ' : ''}${index + 1}. ${item.titleKo}`}
              </Text>
              <Text style={styles.caption}>{describe(item)}</Text>
            </Pressable>
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 20, gap: 10 },
  topic: { fontSize: 17, fontWeight: '700', color: colors.text, backgroundColor: colors.background, paddingVertical: 6 },
  lesson: { minHeight: 52, padding: 14, gap: 4, borderRadius: 10, borderWidth: 1, borderColor: colors.border, justifyContent: 'center' },
  nextLesson: { borderWidth: 2, borderColor: colors.accent, backgroundColor: colors.surface },
  title: { fontSize: 16, color: colors.text },
  caption: { fontSize: 14, color: colors.muted },
  completed: { color: colors.accent, fontWeight: '700' },
});
