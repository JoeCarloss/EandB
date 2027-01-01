import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { completeReview, recordReviewAnswer, type ReviewCard } from '../db/review';
import type { Db } from '../db/types';
import { Button } from '../ui/Button';
import { colors } from '../ui/theme';
import { PageFrame } from './components';
import { WarmupPage } from './pages';
import { SessionHeader } from './SessionHeader';
import { useExitConfirm, useWriteQueue } from './use-session';

interface Props {
  db: Db;
  /** 1장 이상 */
  cards: ReviewCard[];
  silentMode: boolean;
  /** 이어서 할 레슨이 없으면 null */
  onStartLesson: (() => void) | null;
  onExit: () => void;
  onError: (error: Error) => void;
}

/** S6 복습 세션. 답할 때마다 저장하므로, 중간에 나가면 남은 카드만 다시 나온다. */
export function ReviewSession({ db, cards, silentMode, onStartLesson, onExit, onError }: Props) {
  const [index, setIndex] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [xp, setXp] = useState<number | null>(null);
  const cardShownAt = useRef(0);
  const finishing = useRef(false);
  const enqueue = useWriteQueue(onError);
  const requestExit = useExitConfirm({
    title: '복습을 그만할까요?',
    message: '답한 카드는 저장했어요. 남은 카드는 다음에 이어서 해요.',
    needsConfirm: xp === null,
    onExit,
  });

  useEffect(() => {
    cardShownAt.current = Date.now();
  }, [index]);

  if (xp !== null) {
    return (
      <PageFrame
        footer={
          <>
            {onStartLesson && <Button label="레슨 시작" onPress={onStartLesson} />}
            <Button label="홈으로" variant={onStartLesson ? 'secondary' : 'primary'} onPress={onExit} />
          </>
        }
      >
        <Text style={styles.title}>복습 완료</Text>
        <View style={styles.result}>
          <Text style={styles.score}>{`${cards.length}장 중 ${correctCount}장 정답`}</Text>
          <Text style={styles.xp}>{`XP +${xp}`}</Text>
        </View>
      </PageFrame>
    );
  }

  const card = cards[index]!;

  const handleAnswer = (isCorrect: boolean | null) => {
    if (isCorrect === null) return; // 복습에는 "이미 알아요"가 없다
    if (isCorrect) setCorrectCount((count) => count + 1);
    const now = new Date();
    const responseMs = now.getTime() - cardShownAt.current;
    enqueue(() => recordReviewAnswer(db, { lexemeId: card.lexemeId, isCorrect, responseMs }, now));
  };
  const handleNext = () => {
    if (index + 1 < cards.length) {
      setIndex(index + 1);
      return;
    }
    if (finishing.current) return;
    finishing.current = true;
    enqueue(async () => setXp((await completeReview(db, new Date())).xp));
  };

  return (
    <View style={styles.container}>
      <SessionHeader
        label={`복습 ${index + 1} / ${cards.length}`}
        current={index + 1}
        total={cards.length}
        onExit={requestExit}
      />
      <WarmupPage
        key={index}
        page={{ kind: 'warmup', ...card, canSkip: false }}
        silentMode={silentMode}
        onAnswer={handleAnswer}
        onNext={handleNext}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  title: { fontSize: 28, fontWeight: '700', color: colors.primary, textAlign: 'center', marginTop: 24 },
  result: { padding: 20, gap: 6, borderRadius: 10, alignItems: 'center', backgroundColor: colors.surface },
  score: { fontSize: 20, fontWeight: '700', color: colors.text },
  xp: { fontSize: 15, color: colors.muted },
});
