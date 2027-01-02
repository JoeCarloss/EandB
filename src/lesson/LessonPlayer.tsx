import { randomUUID } from 'expo-crypto';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { logLessonEvent, type LessonEvent } from '../db/lesson-event';
import { saveResume } from '../db/lesson-resume';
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
import {
  advance,
  flowProgress,
  joinTranslations,
  keyOf,
  markWrong,
  pagesFor,
  startFlow,
  stepOf,
  type PartTranslations,
  type ResumePoint,
} from './lesson-flow';
import { LessonComplete } from './LessonComplete';
import {
  DecodePage,
  ExamplePage,
  FindInVersePage,
  GrammarNotePage,
  GrammarPage,
  PastVersePage,
  PhrasesPage,
  RecallPage,
  RereadPage,
  SituationPage,
  SpeakPage,
  TodayVersePage,
  TransferCheckPage,
  TranslatePage,
  UsagePage,
  WarmupPage,
  WarmupWordPage,
  WritePage,
} from './pages';
import { SessionHeader } from './SessionHeader';
import type { Lesson } from './types';
import { useExitConfirm, useWriteQueue } from './use-session';

/** 채점하는 단계. 다른 단계의 화면은 답을 받지 않는다. */
const GRADED_STEPS: AnswerRecord['stepType'][] = [
  'warmup', 'grammar', 'assemble', 'write', 'transfer', 'retry',
];

interface Props {
  db: Db;
  lesson: Lesson;
  /** 전에 나간 자리. 처음부터 하면 null */
  resume: ResumePoint | null;
  silentMode: boolean;
  onExit: () => void;
  onError: (error: Error) => void;
}

/** S4 레슨 플레이어. 화면을 한 장씩 넘기고, 답을 받을 때마다 저장한다. 순서는 lesson-flow.ts가 정한다. */
export function LessonPlayer({ db, lesson, resume, silentMode, onExit, onError }: Props) {
  const [flow, setFlow] = useState(() => startFlow(pagesFor(lesson.pages, silentMode), lesson.todayVerse, resume));
  // 토막마다 내가 완성한 번역. 레슨을 마칠 때 절마다 이어서 저장한다.
  const [translations, setTranslations] = useState<PartTranslations>(resume?.saved.translations ?? {});
  /** 마친 토막 수. 나갔다 들어오면 그다음부터 시작한다. */
  const [partsDone, setPartsDone] = useState(resume?.saved.partsDone ?? 0);
  const [summary, setSummary] = useState<LessonSummary | null>(null);
  /** 처음 답만 넣는다. */
  const results = useRef<boolean[]>(resume?.saved.results ?? []);
  const pageShownAt = useRef(0);
  const finishing = useRef(false);
  const enqueue = useWriteQueue(onError);
  const [sessionId] = useState(randomUUID);
  const step = stepOf(flow);
  const logEvent = useCallback(
    (event: LessonEvent['event'], at: LessonEvent['step']) => {
      const now = new Date();
      enqueue(() => logLessonEvent(db, { lessonId: lesson.id, sessionId, event, step: at }, now));
    },
    [db, lesson.id, sessionId, enqueue],
  );
  const exit = useCallback(() => {
    logEvent('exited', step);
    onExit();
  }, [logEvent, step, onExit]);
  const requestExit = useExitConfirm({
    title: '레슨을 그만할까요?',
    message:
      partsDone > 0 ? '마친 부분까지 저장했어요. 다음에 이어서 할 수 있어요.' : '다음에는 처음부터 다시 시작해요.',
    needsConfirm: summary === null,
    onExit: summary === null ? exit : onExit,
  });

  useEffect(() => {
    enqueue(() => startLesson(db, lesson.id));
    logEvent(resume ? 'resumed' : 'started', null);
  }, [db, lesson.id, resume, enqueue, logEvent]);

  useEffect(() => logEvent('step', step), [logEvent, step]);

  useEffect(() => {
    pageShownAt.current = Date.now();
  }, [flow.done]);

  if (summary) return <LessonComplete summary={summary} onHome={onExit} />;

  const { page, isRetry, done } = flow;
  const verseTranslations = joinTranslations(lesson.pages, translations);
  /** 내가 완성한 번역. 맞힌 토막이 하나도 없으면 없다. */
  const mineOf = (verseId: string) =>
    Object.keys(translations).length > 0 ? verseTranslations[verseId] : undefined;

  const handleAnswer = (isCorrect: boolean | null, answers: LexemeAnswer[]) => {
    const stepType = GRADED_STEPS.find((graded) => graded === step);
    if (!stepType) throw new Error(`${page.kind}는 답을 받는 화면이 아님`);
    if (isCorrect !== null && !isRetry) results.current = [...results.current, isCorrect];
    const answered = isCorrect === false ? markWrong(flow) : flow;
    setFlow(answered);
    const now = new Date();
    const responseMs = now.getTime() - pageShownAt.current;
    enqueue(() =>
      recordLessonAnswers(db, { lessonId: lesson.id, stepType, responseMs, answers }, now),
    );
    return answered;
  };
  /** 번역에 답하면 그 토막을 마친 것이다. 다시 풀 때는 저장한 자리를 바꾸지 않는다. */
  const handleTranslated = (part: number, translation: string | null, answers: LexemeAnswer[]) => {
    const { retries } = handleAnswer(translation !== null, answers);
    const kept = translation === null ? translations : { ...translations, [part]: translation };
    setTranslations(kept);
    if (isRetry) return;
    setPartsDone(part);
    const progress = {
      partsDone: part,
      translations: kept,
      results: results.current,
      retries: retries.map((retry) => keyOf(retry)!),
    };
    enqueue(() => saveResume(db, lesson.id, progress, new Date()));
  };
  const handleNext = () => {
    const next = advance(flow);
    if (next) {
      setFlow(next);
      return;
    }
    if (finishing.current) return; // 마지막 버튼을 두 번 눌러도 한 번만 완료한다
    finishing.current = true;
    const now = new Date();
    const verses = Object.entries(verseTranslations).map(([verseId, translationKo]) => ({ verseId, translationKo }));
    enqueue(async () => {
      setSummary(await completeLesson(db, lesson.id, lessonScore(results.current), verses, now));
    });
    logEvent('completed', null);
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
      case 'reread':
        return <RereadPage key={done} page={page} onNext={handleNext} />;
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
      case 'grammar_note':
        return <GrammarNotePage key={done} page={page} onNext={handleNext} />;
      case 'grammar':
        return <GrammarPage key={done} page={page} {...actions} />;
      case 'write':
        return <WritePage key={done} page={page} myTranslation={mineOf(page.verseId)} {...actions} />;
      case 'translate_ko': {
        const answer = (translation: string | null, answers: LexemeAnswer[]) =>
          handleTranslated(page.part, translation, answers);
        return <TranslatePage key={done} page={page} isRetry={isRetry} onAnswer={answer} onNext={handleNext} />;
      }
      case 'recall':
        return <RecallPage key={done} page={page} myTranslation={mineOf(page.verseId)} onNext={handleNext} />;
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
        return <TodayVersePage key={done} page={page} translations={verseTranslations} onNext={handleNext} />;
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
