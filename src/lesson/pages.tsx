import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { LexemeAnswer } from '../db/progress';
import { findWrongLexemeIds, gradeTokens, type GradeResult } from '../domain/grading';
import { shuffle } from '../domain/shuffle';
import { Button } from '../ui/Button';
import { colors } from '../ui/theme';
import { BibleLabel, Choice, Feedback, ModernLabel, PageFrame, SpeechNotice, WordTiles } from './components';
import { segmentVerse } from './segment-verse';
import type { LessonChunk, LessonPage } from './types';
import { useSpeech } from './use-speech';
import { formatReference } from './verse-reference';

type PageOf<K extends LessonPage['kind']> = Extract<LessonPage, { kind: K }>;

interface PageProps<K extends LessonPage['kind']> {
  page: PageOf<K>;
  onNext: () => void;
}

interface QuestionProps<K extends LessonPage['kind']> extends PageProps<K> {
  /** isCorrect가 null이면 점수에 넣지 않는다("이미 알아요"). */
  onAnswer: (isCorrect: boolean | null, answers: LexemeAnswer[]) => void;
}

/** 1단계: 소리를 듣고 뜻을 고른다. */
export function WarmupPage({ page, onAnswer, onNext }: QuestionProps<'warmup'>) {
  const { speak, failed } = useSpeech();
  const [order] = useState(() => shuffle(page.choices.map((_, index) => index)));
  const [chosen, setChosen] = useState<number | null>(null);
  const answered = chosen !== null;

  const choose = (index: number) => {
    const isCorrect = index === page.answerIndex;
    setChosen(index);
    onAnswer(isCorrect, [{ lexemeId: page.lexemeId, result: isCorrect ? 'correct' : 'wrong' }]);
  };
  const skip = () => {
    onAnswer(null, [{ lexemeId: page.lexemeId, result: 'skipped_known' }]);
    onNext();
  };
  const stateOf = (index: number) => {
    if (!answered) return 'idle';
    if (index === page.answerIndex) return 'correct';
    return index === chosen ? 'wrong' : 'idle';
  };

  return (
    <PageFrame
      footer={
        answered ? (
          <Button label="계속" onPress={onNext} />
        ) : (
          page.canSkip && <Button label="이미 알아요" variant="text" onPress={skip} />
        )
      }
    >
      <Text style={styles.instruction}>소리를 듣고 뜻을 고르세요</Text>
      <Button label="듣기" variant="secondary" onPress={() => speak(page.speechText)} />
      <SpeechNotice failed={failed} />
      {/* 철자는 답한 뒤에 보여준다. 소리를 낼 수 없으면 풀 수 있도록 미리 보여준다. */}
      <Text style={styles.lemma}>{answered || failed ? page.lemma : ' '}</Text>
      {order.map((index) => (
        <Choice
          key={index}
          label={page.choices[index]!}
          state={stateOf(index)}
          disabled={answered}
          onPress={() => choose(index)}
        />
      ))}
    </PageFrame>
  );
}

/** 2단계: 본문을 듣고, 표현을 눌러 뜻을 본다. */
export function DecodePage({ page, onNext }: PageProps<'decode'>) {
  const { verse } = page;
  const { speak, failed } = useSpeech();
  const [listens, setListens] = useState(0);
  const [showGloss, setShowGloss] = useState(false);
  const [selected, setSelected] = useState<LessonChunk | null>(null);

  const listen = () => {
    speak(verse.text);
    // 재생이 끝났을 때가 아니라 누를 때 센다. 소리가 나지 않는 기기에서도 넘어갈 수 있어야 한다.
    setListens((count) => count + 1);
  };

  return (
    <PageFrame
      footer={<Button label="다음" disabled={listens < page.minListens} onPress={onNext} />}
    >
      <BibleLabel translationId={verse.translationId} />
      <Text style={styles.reference}>{formatReference(verse.id)}</Text>
      <Text style={styles.verse}>
        {segmentVerse(verse).map(({ text, chunk }, index) =>
          chunk ? (
            <Text
              key={index}
              accessibilityRole="button"
              onPress={() => setSelected(chunk)}
              style={[styles.chunk, chunk === selected && styles.chunkSelected]}
            >
              {text}
            </Text>
          ) : (
            text
          ),
        )}
      </Text>
      <Button label={listens === 0 ? '구절 듣기' : '다시 듣기'} variant="secondary" onPress={listen} />
      <SpeechNotice failed={failed} />
      <Button
        label={showGloss ? '해석 숨기기' : '해석 보기'}
        variant="text"
        onPress={() => setShowGloss((shown) => !shown)}
      />
      {showGloss && <Text style={styles.gloss}>{verse.excerptKo}</Text>}
      {selected ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{selected.lemma}</Text>
          <Text style={styles.body}>{selected.koMeaning}</Text>
          {selected.noteKo && <Text style={styles.note}>{selected.noteKo}</Text>}
        </View>
      ) : (
        <Text style={styles.note}>밑줄 친 표현을 누르면 뜻을 볼 수 있어요.</Text>
      )}
    </PageFrame>
  );
}

/** 3단계: 단어 블록을 순서대로 놓아 구절을 만든다. */
export function WordBankPage({ page, onAnswer, onNext }: QuestionProps<'word_bank'>) {
  const { excerpt } = page;
  const [words] = useState(() => shuffle([...excerpt.tokens, ...page.distractors]));
  const [selected, setSelected] = useState<number[]>([]);
  const [result, setResult] = useState<GradeResult | null>(null);
  const [willReview, setWillReview] = useState(false);

  const check = () => {
    const graded = gradeTokens(excerpt.tokens, selected.map((index) => words[index]!));
    const coreChunks = excerpt.chunks.filter((chunk) => chunk.isCore);
    const wrongIds = new Set(findWrongLexemeIds(graded.wrongPositions, coreChunks));
    const lexemeIds = [...new Set(coreChunks.map((chunk) => chunk.lexemeId))];
    setResult(graded);
    setWillReview(wrongIds.size > 0);
    onAnswer(
      graded.isCorrect,
      lexemeIds.map((lexemeId) => ({ lexemeId, result: wrongIds.has(lexemeId) ? 'wrong' : 'correct' })),
    );
  };

  return (
    <PageFrame
      footer={
        result ? (
          <Button label="계속" onPress={onNext} />
        ) : (
          <Button label="확인" disabled={selected.length === 0} onPress={check} />
        )
      }
    >
      <Text style={styles.instruction}>단어를 순서대로 눌러 문장을 만드세요</Text>
      <Text style={styles.prompt}>{page.promptKo}</Text>
      <WordTiles words={words} selected={selected} disabled={result !== null} onChange={setSelected} />
      {result && <Feedback errorType={result.errorType} answer={excerpt.text} willReview={willReview} />}
    </PageFrame>
  );
}

/** 3단계: 빈칸에 들어갈 단어를 고른다. 고르면 바로 채점한다. */
export function ClozePage({ page, onAnswer, onNext }: QuestionProps<'cloze'>) {
  const answer = page.choices[page.answerIndex]!;
  const [choices] = useState(() => shuffle(page.choices));
  const [chosen, setChosen] = useState<string | null>(null);
  const result = chosen === null ? null : gradeTokens([answer], [chosen]);

  const choose = (choice: string) => {
    const { isCorrect } = gradeTokens([answer], [choice]);
    setChosen(choice);
    onAnswer(isCorrect, [{ lexemeId: page.lexemeId, result: isCorrect ? 'correct' : 'wrong' }]);
  };
  const stateOf = (choice: string) => {
    if (!result) return 'idle';
    if (choice === answer) return 'correct';
    return choice === chosen ? 'wrong' : 'idle';
  };

  return (
    <PageFrame footer={result && <Button label="계속" onPress={onNext} />}>
      <Text style={styles.instruction}>빈칸에 들어갈 단어를 고르세요</Text>
      <BibleLabel translationId={page.translationId} />
      <Text style={styles.verse}>{page.text}</Text>
      {choices.map((choice) => (
        <Choice
          key={choice}
          label={choice}
          state={stateOf(choice)}
          disabled={result !== null}
          onPress={() => choose(choice)}
        />
      ))}
      {result && <Feedback errorType={result.errorType} answer={answer} willReview={!result.isCorrect} />}
    </PageFrame>
  );
}

/** 4단계: 배운 표현이 쓰인 현대 예문을 본다. */
export function ExamplePage({ page, onNext }: PageProps<'example'>) {
  const { speak, failed } = useSpeech();
  return (
    <PageFrame footer={<Button label="문제 풀기" onPress={onNext} />}>
      <ModernLabel />
      <Text style={styles.lemma}>{page.lemma}</Text>
      <View style={styles.card}>
        <Text style={styles.verse}>{page.example.text}</Text>
      </View>
      <Text style={styles.gloss}>{page.example.koGloss}</Text>
      <Button label="듣기" variant="secondary" onPress={() => speak(page.example.text)} />
      <SpeechNotice failed={failed} />
    </PageFrame>
  );
}

/** 4단계: 배운 표현을 현대 문장의 빈칸에 넣는다. */
export function TransferCheckPage({ page, onAnswer, onNext }: QuestionProps<'transfer_check'>) {
  const [words] = useState(() => shuffle(page.answerTokens));
  const [selected, setSelected] = useState<number[]>([]);
  const [result, setResult] = useState<GradeResult | null>(null);

  const check = () => {
    const graded = gradeTokens(page.answerTokens, selected.map((index) => words[index]!));
    setResult(graded);
    onAnswer(graded.isCorrect, [
      { lexemeId: page.lexemeId, result: graded.isCorrect ? 'correct' : 'wrong' },
    ]);
  };

  return (
    <PageFrame
      footer={
        result ? (
          <Button label="계속" onPress={onNext} />
        ) : (
          <Button label="확인" disabled={selected.length === 0} onPress={check} />
        )
      }
    >
      <Text style={styles.instruction}>빈칸에 들어갈 표현을 만드세요</Text>
      <ModernLabel />
      <Text style={styles.verse}>{page.text}</Text>
      <WordTiles words={words} selected={selected} disabled={result !== null} onChange={setSelected} />
      {result && (
        <Feedback
          errorType={result.errorType}
          answer={page.answerTokens.join(' ')}
          willReview={!result.isCorrect}
        />
      )}
    </PageFrame>
  );
}

const styles = StyleSheet.create({
  instruction: { fontSize: 15, color: colors.muted },
  lemma: { fontSize: 24, fontWeight: '700', color: colors.text, textAlign: 'center' },
  reference: { fontSize: 16, fontWeight: '700', color: colors.text },
  verse: { fontSize: 20, lineHeight: 32, color: colors.text },
  // 표현이 연달아 나와도(created / the heavens) 밑줄이 끊겨서 구분된다.
  chunk: { color: colors.accent, fontWeight: '700', textDecorationLine: 'underline' },
  chunkSelected: { backgroundColor: colors.border },
  prompt: { fontSize: 18, lineHeight: 26, fontWeight: '600', color: colors.text },
  gloss: { fontSize: 16, lineHeight: 24, color: colors.text },
  card: { padding: 16, gap: 6, borderRadius: 10, backgroundColor: colors.surface },
  cardTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  body: { fontSize: 16, color: colors.text },
  note: { fontSize: 14, lineHeight: 21, color: colors.muted },
});
