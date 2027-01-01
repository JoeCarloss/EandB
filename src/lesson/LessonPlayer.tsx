import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  completeLesson,
  recordLessonAnswers,
  startLesson,
  type LessonSummary,
  type LexemeAnswer,
  type StepType,
} from '../db/progress';
import type { Db } from '../db/types';
import { lessonScore } from '../domain/score';
import { colors } from '../ui/theme';
import { LessonComplete } from './LessonComplete';
import {
  ClozePage,
  DecodePage,
  ExamplePage,
  TransferCheckPage,
  WarmupPage,
  WordBankPage,
} from './pages';
import type { Lesson, LessonPage } from './types';

const STEP_OF: Record<LessonPage['kind'], StepType> = {
  warmup: 'warmup',
  decode: 'decode',
  word_bank: 'assemble',
  cloze: 'assemble',
  example: 'transfer',
  transfer_check: 'transfer',
};

interface Props {
  db: Db;
  lesson: Lesson;
  onExit: () => void;
  onError: (error: Error) => void;
}

/** S4 레슨 플레이어. 화면을 한 장씩 넘기고, 답을 받을 때마다 저장한다. */
export function LessonPlayer({ db, lesson, onExit, onError }: Props) {
  const [index, setIndex] = useState(0);
  const [summary, setSummary] = useState<LessonSummary | null>(null);
  const results = useRef<boolean[]>([]);
  const pageShownAt = useRef(0);
  const finishing = useRef(false);

  // 저장을 한 줄로 세운다. 연결 하나에서 트랜잭션이 겹치면 안 되기 때문이다.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const enqueue = useCallback(
    (task: () => Promise<void>) => {
      queue.current = queue.current.then(task);
      queue.current.catch(onError);
    },
    [onError],
  );

  useEffect(() => {
    enqueue(() => startLesson(db, lesson.id));
  }, [db, lesson.id, enqueue]);

  useEffect(() => {
    pageShownAt.current = Date.now();
  }, [index]);

  const isComplete = summary !== null;
  const requestExit = useCallback(() => {
    if (isComplete) {
      onExit();
      return;
    }
    Alert.alert(
      '레슨을 그만할까요?',
      '다음에는 처음부터 다시 시작해요.',
      [
        { text: '계속하기', style: 'cancel' },
        { text: '그만하기', style: 'destructive', onPress: onExit },
      ],
      { cancelable: true }, // Android에서 창 밖이나 뒤로 가기를 누르면 레슨을 계속한다
    );
  }, [isComplete, onExit]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      requestExit();
      return true;
    });
    return () => subscription.remove();
  }, [requestExit]);

  if (summary) return <LessonComplete summary={summary} onHome={onExit} />;

  const page = lesson.pages[index]!;

  const handleAnswer = (isCorrect: boolean | null, answers: LexemeAnswer[]) => {
    if (isCorrect !== null) results.current.push(isCorrect);
    const now = new Date();
    const responseMs = now.getTime() - pageShownAt.current;
    enqueue(() =>
      recordLessonAnswers(db, { lessonId: lesson.id, stepType: STEP_OF[page.kind], responseMs, answers }, now),
    );
  };
  const handleNext = () => {
    if (index + 1 < lesson.pages.length) {
      setIndex(index + 1);
      return;
    }
    if (finishing.current) return; // 마지막 버튼을 두 번 눌러도 한 번만 완료한다
    finishing.current = true;
    enqueue(async () => {
      setSummary(await completeLesson(db, lesson.id, lessonScore(results.current), new Date()));
    });
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="레슨 그만하기" hitSlop={12} onPress={requestExit}>
          <Text style={styles.close}>✕</Text>
        </Pressable>
        <View
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: lesson.pages.length, now: index + 1 }}
          style={styles.track}
        >
          <View style={[styles.bar, { width: `${((index + 1) / lesson.pages.length) * 100}%` }]} />
        </View>
      </View>
      {/* key가 바뀌면 이전 문제의 선택 상태가 남지 않고 새로 시작한다. */}
      <Page key={index} page={page} onAnswer={handleAnswer} onNext={handleNext} />
    </View>
  );
}

function Page({
  page,
  ...actions
}: {
  page: LessonPage;
  onAnswer: (isCorrect: boolean | null, answers: LexemeAnswer[]) => void;
  onNext: () => void;
}) {
  switch (page.kind) {
    case 'warmup':
      return <WarmupPage page={page} {...actions} />;
    case 'decode':
      return <DecodePage page={page} onNext={actions.onNext} />;
    case 'word_bank':
      return <WordBankPage page={page} {...actions} />;
    case 'cloze':
      return <ClozePage page={page} {...actions} />;
    case 'example':
      return <ExamplePage page={page} onNext={actions.onNext} />;
    case 'transfer_check':
      return <TransferCheckPage page={page} {...actions} />;
  }
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 10 },
  close: { fontSize: 20, color: colors.muted },
  track: { flex: 1, height: 10, borderRadius: 5, backgroundColor: colors.surface, overflow: 'hidden' },
  bar: { height: '100%', borderRadius: 5, backgroundColor: colors.accent },
});
