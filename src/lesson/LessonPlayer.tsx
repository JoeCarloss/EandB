import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  completeLesson,
  recordLessonAnswers,
  startLesson,
  type AnswerRecord,
  type LessonSummary,
  type LexemeAnswer,
} from '../db/progress';
import type { Db } from '../db/types';
import { lessonScore } from '../domain/score';
import { LessonComplete } from './LessonComplete';
import {
  ClozePage,
  DecodePage,
  ExamplePage,
  TransferCheckPage,
  WarmupPage,
  WordBankPage,
} from './pages';
import { SessionHeader } from './SessionHeader';
import type { Lesson, LessonPage } from './types';
import { useExitConfirm, useWriteQueue } from './use-session';

const STEP_OF: Record<LessonPage['kind'], AnswerRecord['stepType']> = {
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
  const enqueue = useWriteQueue(onError);
  const requestExit = useExitConfirm({
    title: '레슨을 그만할까요?',
    message: '다음에는 처음부터 다시 시작해요.',
    needsConfirm: summary === null,
    onExit,
  });

  useEffect(() => {
    enqueue(() => startLesson(db, lesson.id));
  }, [db, lesson.id, enqueue]);

  useEffect(() => {
    pageShownAt.current = Date.now();
  }, [index]);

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
      <SessionHeader current={index + 1} total={lesson.pages.length} onExit={requestExit} />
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
});
