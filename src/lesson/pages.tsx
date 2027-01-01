import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { LexemeAnswer } from '../db/progress';
import { findWrongLexemeIds, gradeTokens, type ChunkRange, type GradeResult } from '../domain/grading';
import { composeTranslation, gradeKorean } from '../domain/korean-grading';
import { shuffle } from '../domain/shuffle';
import { Button } from '../ui/Button';
import { colors } from '../ui/theme';
import {
  BibleLabel,
  CheckFooter,
  Choice,
  Feedback,
  ModernLabel,
  MyTranslationLabel,
  PageFrame,
  SpeechNotice,
  VerseText,
  WordTiles,
} from './components';
import { segmentVerse } from './segment-verse';
import type { LessonChunk, LessonPage, Register } from './types';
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
  /** 다시 푸는 문제. 틀려도 복습에 넣지 않으므로 복습 안내를 하지 않는다. */
  isRetry?: boolean;
}

interface SilentProps {
  /** 소리 없이 학습 */
  silentMode: boolean;
}

/** 일상에서 쓰지 않는 표현은 답한 뒤에 알려준다. 보기에 적으면 정답을 짐작하게 된다. */
const REGISTER_NOTE: Record<Register, string | null> = {
  everyday: null,
  literary: '주로 글에서 쓰는 표현이에요.',
  biblical: '주로 성경에서 쓰는 표현이에요.',
};

/** 1단계: 소리를 듣고 뜻을 고른다. */
export function WarmupPage({ page, silentMode, onAnswer, onNext }: QuestionProps<'warmup'> & SilentProps) {
  const { speak, failed } = useSpeech();
  const [order] = useState(() => shuffle(page.choices.map((_, index) => index)));
  const [chosen, setChosen] = useState<number | null>(null);
  const answered = chosen !== null;
  const showSpelling = silentMode || failed;
  const registerNote = REGISTER_NOTE[page.register];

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
      <Text style={styles.instruction}>{showSpelling ? '뜻을 고르세요' : '소리를 듣고 뜻을 고르세요'}</Text>
      <Button label="듣기" variant="secondary" onPress={() => speak(page.speechText)} />
      <SpeechNotice failed={failed} />
      {/* 철자는 답한 뒤에 보여준다. 소리를 낼 수 없으면 풀 수 있도록 미리 보여준다. */}
      <Text style={styles.lemma}>{answered || showSpelling ? page.lemma : ' '}</Text>
      {order.map((index) => (
        <Choice
          key={index}
          label={page.choices[index]!}
          state={stateOf(index)}
          disabled={answered}
          onPress={() => choose(index)}
        />
      ))}
      {answered && registerNote && <Text style={styles.note}>{registerNote}</Text>}
    </PageFrame>
  );
}

/** 2단계: 구간을 듣고, 표현을 눌러 뜻을 본다. 해석은 학습자가 다음 단계에서 직접 만든다. */
export function DecodePage({ page, silentMode, onNext }: PageProps<'decode'> & SilentProps) {
  const { excerpt } = page;
  const { speak, failed } = useSpeech();
  const [listens, setListens] = useState(0);
  const [selected, setSelected] = useState<LessonChunk | null>(null);

  const listen = (text: string) => {
    speak(text);
    // 재생이 끝났을 때가 아니라 누를 때 센다. 소리가 나지 않는 기기에서도 넘어갈 수 있어야 한다.
    setListens((count) => count + 1);
  };

  return (
    <PageFrame
      footer={<Button label="다음" disabled={!silentMode && listens < page.minListens} onPress={onNext} />}
    >
      <BibleLabel translationId={page.translationId} />
      <Text style={styles.reference}>{formatReference(page.verseId)}</Text>
      <VerseText excerpt={excerpt}>
        {segmentVerse(excerpt).map(({ text, chunk }, index) =>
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
      </VerseText>
      {excerpt.isPartial && <Text style={styles.note}>이 레슨에서는 절의 일부(진한 부분)를 배워요.</Text>}
      <Button
        label={listens === 0 ? '구절 듣기' : '다시 듣기'}
        variant="secondary"
        onPress={() => listen(excerpt.text)}
      />
      {excerpt.isPartial && (
        <Button
          label="절 전체 듣기"
          variant="text"
          onPress={() => listen(excerpt.before + excerpt.text + excerpt.after)}
        />
      )}
      <SpeechNotice failed={failed} />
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

/** 구절에 나온 표현마다 맞혔는지 기록한다. */
function toAnswers(chunks: ChunkRange[], wrongPositions: number[]): LexemeAnswer[] {
  const wrongIds = findWrongLexemeIds(wrongPositions, chunks);
  return [...new Set(chunks.map((chunk) => chunk.lexemeId))].map((lexemeId) => ({
    lexemeId,
    result: wrongIds.includes(lexemeId) ? 'wrong' : 'correct',
  }));
}

const hasWrong = (answers: LexemeAnswer[]) => answers.some(({ result }) => result === 'wrong');

/** 3단계: 영어 구절을 보고 한국어 블록을 놓아 스스로 번역한다. */
export function TranslatePage({
  page,
  isRetry,
  onAnswer,
  onNext,
  onTranslated,
}: QuestionProps<'translate_ko'> & { onTranslated: (translation: string) => void }) {
  const [words] = useState(() => shuffle([...page.blocks, ...page.distractors]));
  const [selected, setSelected] = useState<number[]>([]);
  const [result, setResult] = useState<GradeResult | null>(null);
  const answers = result ? toAnswers(page.koChunks, result.wrongPositions) : [];

  const check = () => {
    const blocks = selected.map((index) => words[index]!);
    const graded = gradeKorean(page.blocks, page.acceptedOrders, blocks);
    setResult(graded);
    onAnswer(graded.isCorrect, toAnswers(page.koChunks, graded.wrongPositions));
    if (graded.isCorrect) onTranslated(composeTranslation(blocks, page.excerptKo));
  };

  return (
    <PageFrame
      footer={<CheckFooter checked={result !== null} canCheck={selected.length > 0} onCheck={check} onNext={onNext} />}
    >
      <Text style={styles.instruction}>한국어 블록을 순서대로 눌러 번역하세요</Text>
      <BibleLabel translationId={page.translationId} isPartial={page.excerpt.isPartial} />
      <Text style={styles.verse}>{page.excerpt.text}</Text>
      <WordTiles words={words} selected={selected} disabled={result !== null} onChange={setSelected} />
      {result && (
        <Feedback errorType={result.errorType} answer={page.excerptKo} willReview={!isRetry && hasWrong(answers)} />
      )}
    </PageFrame>
  );
}

/** 3단계: 내가 완성한 번역을 보고 영어 구절을 만든다. */
export function WordBankPage({
  page,
  isRetry,
  myTranslation,
  onAnswer,
  onNext,
}: QuestionProps<'word_bank'> & { myTranslation: string | undefined }) {
  const { excerpt } = page;
  const coreChunks = excerpt.chunks.filter((chunk) => chunk.isCore);
  const [words] = useState(() => shuffle([...excerpt.tokens, ...page.distractors]));
  const [selected, setSelected] = useState<number[]>([]);
  const [result, setResult] = useState<GradeResult | null>(null);
  const answers = result ? toAnswers(coreChunks, result.wrongPositions) : [];

  const check = () => {
    const graded = gradeTokens(excerpt.tokens, selected.map((index) => words[index]!));
    setResult(graded);
    onAnswer(graded.isCorrect, toAnswers(coreChunks, graded.wrongPositions));
  };

  return (
    <PageFrame
      footer={<CheckFooter checked={result !== null} canCheck={selected.length > 0} onCheck={check} onNext={onNext} />}
    >
      <Text style={styles.instruction}>단어를 순서대로 눌러 성경 본문 그대로 만드세요</Text>
      {myTranslation && <MyTranslationLabel />}
      <Text style={styles.prompt}>{myTranslation ?? page.promptKo}</Text>
      <WordTiles words={words} selected={selected} disabled={result !== null} onChange={setSelected} />
      {result && (
        <Feedback errorType={result.errorType} answer={excerpt.text} willReview={!isRetry && hasWrong(answers)} />
      )}
    </PageFrame>
  );
}

/** 3단계: 빈칸에 들어갈 단어를 고른다. 고르면 바로 채점한다. */
export function ClozePage({ page, isRetry, onAnswer, onNext }: QuestionProps<'cloze'>) {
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
      <Text style={styles.instruction}>성경 본문의 빈칸에 들어갈 단어를 고르세요</Text>
      <BibleLabel translationId={page.translationId} isPartial={page.isPartial} />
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
      {result && <Feedback errorType={result.errorType} answer={answer} willReview={!isRetry && !result.isCorrect} />}
    </PageFrame>
  );
}

/** 4단계: 배운 표현이 쓰인 현대 예문을 본다. 관용구이면 뜻을 먼저 보여준다. */
export function ExamplePage({ page, onNext }: PageProps<'example'>) {
  const { speak, failed } = useSpeech();
  return (
    <PageFrame footer={<Button label="문제 풀기" onPress={onNext} />}>
      <Text style={styles.lemma}>{page.lemma}</Text>
      {page.idiomMeaning && <Text style={styles.idiomMeaning}>{page.idiomMeaning}</Text>}
      <ModernLabel />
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
export function TransferCheckPage({ page, isRetry, onAnswer, onNext }: QuestionProps<'transfer_check'>) {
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
      footer={<CheckFooter checked={result !== null} canCheck={selected.length > 0} onCheck={check} onNext={onNext} />}
    >
      <Text style={styles.instruction}>빈칸에 들어갈 표현을 만드세요</Text>
      <ModernLabel />
      <Text style={styles.verse}>{page.text}</Text>
      <WordTiles words={words} selected={selected} disabled={result !== null} onChange={setSelected} />
      {result && (
        <Feedback
          errorType={result.errorType}
          answer={page.answerTokens.join(' ')}
          willReview={!isRetry && !result.isCorrect}
        />
      )}
    </PageFrame>
  );
}

/** 마지막 화면: 오늘의 말씀. 문제와 점수 없이 말씀만 보여주고, 개역한글은 여기서 처음 나온다. */
export function TodayVersePage({
  page,
  translations,
  onNext,
}: PageProps<'today_verse'> & { translations: Record<string, string> }) {
  return (
    <PageFrame footer={<Button label="마치기" onPress={onNext} />}>
      <Text style={styles.title}>오늘의 말씀</Text>
      {page.verses.map((verse) => (
        <View key={verse.id} style={styles.todayVerse}>
          <Text style={styles.reference}>{formatReference(verse.id)}</Text>
          <BibleLabel translationId={verse.translationId} />
          <VerseText excerpt={verse.excerpt} />
          <View style={styles.card}>
            <MyTranslationLabel />
            <Text style={styles.gloss}>{translations[verse.id] ?? verse.excerptKo}</Text>
          </View>
          <BibleLabel translationId="korrv" />
          <Text style={styles.verse}>{verse.koreanText}</Text>
          {verse.koNote && <Text style={styles.note}>{verse.koNote}</Text>}
        </View>
      ))}
    </PageFrame>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 24, fontWeight: '700', color: colors.primary, textAlign: 'center' },
  todayVerse: { gap: 14 },
  idiomMeaning: { fontSize: 18, color: colors.text, textAlign: 'center' },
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
