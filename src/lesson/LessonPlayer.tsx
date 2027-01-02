import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { markVerseShown } from '../db/my-verse';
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
import { advance, flowProgress, markWrong, pagesFor, startFlow } from './lesson-flow';
import { LessonComplete } from './LessonComplete';
import {
  DecodePage,
  ExamplePage,
  FindInVersePage,
  PastVersePage,
  PhrasesPage,
  RecallPage,
  SituationPage,
  SpeakPage,
  TodayVersePage,
  TransferCheckPage,
  TranslatePage,
  UsagePage,
  WarmupPage,
  WarmupWordPage,
} from './pages';
import { SessionHeader } from './SessionHeader';
import type { Lesson, LessonPage } from './types';
import { useExitConfirm, useWriteQueue } from './use-session';

/** 답을 받는 화면이 어느 단계에 속하는지. 여기에 없는 화면은 채점하지 않고 기록도 남기지 않는다. */
const STEP_OF: Partial<Record<LessonPage['kind'], AnswerRecord['stepType']>> = {
  warmup: 'warmup',
  warmup_word: 'warmup',
  find_in_verse: 'warmup',
  translate_ko: 'assemble',
  situation: 'transfer',
  usage: 'transfer',
  transfer_check: 'transfer',
};

interface Props {
  db: Db;
  lesson: Lesson;
  silentMode: boolean;
  onExit: () => void;
  onError: (error: Error) => void;
}

/** S4 레슨 플레이어. 화면을 한 장씩 넘기고, 답을 받을 때마다 저장한다. 순서는 lesson-flow.ts가 정한다. */
export function LessonPlayer({ db, lesson, silentMode, onExit, onError }: Props) {
  const [flow, setFlow] = useState(() => startFlow(pagesFor(lesson.pages, silentMode), lesson.todayVerse));
  // 구절마다 내가 완성한 번역. 레슨을 마칠 때 저장한다.
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState<LessonSummary | null>(null);
  /** 처음 답만 넣는다. */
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
  }, [flow.done]);

  if (summary) return <LessonComplete summary={summary} onHome={onExit} />;

  const { page, isRetry, done } = flow;

  const handleAnswer = (isCorrect: boolean | null, answers: LexemeAnswer[]) => {
    const stepType = isRetry ? 'retry' : STEP_OF[page.kind];
    if (!stepType) throw new Error(`${page.kind}는 답을 받는 화면이 아님`);
    if (isCorrect !== null && !isRetry) results.current.push(isCorrect);
    if (isCorrect === false) setFlow(markWrong(flow));
    const now = new Date();
    const responseMs = now.getTime() - pageShownAt.current;
    enqueue(() =>
      recordLessonAnswers(db, { lessonId: lesson.id, stepType, responseMs, answers }, now),
    );
  };
  const handleNext = () => {
    const next = advance(flow);
    if (next) {
      setFlow(next);
      return;
    }
    if (finishing.current) return; // 마지막 버튼을 두 번 눌러도 한 번만 완료한다
    finishing.current = true;
    // 번역을 맞히지 못한 구절은 화면에 보여준 모범 번역을 저장한다.
    const verses = lesson.todayVerse.verses.map(({ id, excerptKo }) => ({
      verseId: id,
      translationKo: translations[id] ?? excerptKo,
    }));
    enqueue(async () => {
      setSummary(await completeLesson(db, lesson.id, lessonScore(results.current), verses, new Date()));
    });
  };

  const actions = { isRetry, onAnswer: handleAnswer, onNext: handleNext };
  const renderPage = () => {
    // key가 바뀌면 이전 문제의 선택 상태가 남지 않고 새로 시작한다.
    switch (page.kind) {
      case 'past_verse': {
        // 건너뛰어도 보여준 것으로 친다. 아니면 건너뛴 구절이 레슨마다 나온다.
        const leave = () => {
          enqueue(() => markVerseShown(db, page.lessonId, page.verseId, new Date()));
          handleNext();
        };
        return <PastVersePage key={done} page={page} onNext={leave} />;
      }
      case 'warmup':
        return <WarmupPage key={done} page={page} silentMode={silentMode} {...actions} />;
      case 'warmup_word':
        return <WarmupWordPage key={done} page={page} silentMode={silentMode} {...actions} />;
      case 'find_in_verse':
        return <FindInVersePage key={done} page={page} {...actions} />;
      case 'decode':
        return <DecodePage key={done} page={page} silentMode={silentMode} onNext={handleNext} />;
      case 'phrases':
        return <PhrasesPage key={done} page={page} silentMode={silentMode} onNext={handleNext} />;
      case 'translate_ko': {
        const keep = (translation: string) => setTranslations({ ...translations, [page.verseId]: translation });
        return <TranslatePage key={done} page={page} onTranslated={keep} {...actions} />;
      }
      case 'recall':
        return <RecallPage key={done} page={page} myTranslation={translations[page.verseId]} onNext={handleNext} />;
      case 'example':
        return <ExamplePage key={done} page={page} onNext={handleNext} />;
      case 'transfer_check':
        return <TransferCheckPage key={done} page={page} {...actions} />;
      case 'situation':
        return <SituationPage key={done} page={page} {...actions} />;
      case 'usage':
        return <UsagePage key={done} page={page} {...actions} />;
      case 'speak':
        return <SpeakPage key={done} page={page} onNext={handleNext} />;
      case 'today_verse':
        return <TodayVersePage key={done} page={page} translations={translations} onNext={handleNext} />;
    }
  };

  return (
    <View style={styles.container}>
      <SessionHeader label={isRetry ? '다시 풀기' : undefined} {...flowProgress(flow)} onExit={requestExit} />
      {renderPage()}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
