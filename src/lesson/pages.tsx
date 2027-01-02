import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { LexemeAnswer } from '../db/progress';
import { findLexemeIdsAt, gradeTokens, isTokenOf, type ChunkRange, type GradeResult } from '../domain/grading';
import { composeTranslation, gradeKorean } from '../domain/korean-grading';
import { hiddenPositions, recallRounds } from '../domain/recall';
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
  VerseWords,
  WordTiles,
} from './components';
import { segmentVerse, splitWords, type VerseSegment } from './segment-verse';
import type { LessonPage, Register } from './types';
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

interface ChoiceQuestionProps extends Omit<QuestionProps<'warmup'>, 'page'> {
  page: { lexemeId: number; choices: string[]; answerIndex: number; canSkip?: boolean };
  /** 답한 뒤에 보여줄 설명 */
  note?: string | null;
  /** 보기 위의 내용. 답하기 전과 뒤가 다를 수 있다. */
  children: (isAnswered: boolean) => ReactNode;
}

/** 보기에서 고르는 문제의 공통 부분. 하나를 고르면 바로 채점한다. */
function ChoiceQuestion({ page, note, onAnswer, onNext, children }: ChoiceQuestionProps) {
  const [order] = useState(() => shuffle(page.choices.map((_, index) => index)));
  const [chosen, setChosen] = useState<number | null>(null);
  const isAnswered = chosen !== null;

  const choose = (index: number) => {
    const isCorrect = index === page.answerIndex;
    setChosen(index);
    onAnswer(isCorrect, [{ lexemeId: page.lexemeId, result: isCorrect ? 'correct' : 'wrong' }]);
  };
  const stateOf = (index: number) => {
    if (!isAnswered) return 'idle';
    if (index === page.answerIndex) return 'correct';
    return index === chosen ? 'wrong' : 'idle';
  };

  return (
    <PageFrame footer={<AnswerFooter page={page} isAnswered={isAnswered} onAnswer={onAnswer} onNext={onNext} />}>
      {children(isAnswered)}
      {order.map((index) => (
        <Choice
          key={index}
          label={page.choices[index]!}
          state={stateOf(index)}
          disabled={isAnswered}
          onPress={() => choose(index)}
        />
      ))}
      {isAnswered && note && <Text style={styles.note}>{note}</Text>}
    </PageFrame>
  );
}

/** 고르면 바로 채점하는 문제의 아래 버튼 */
function AnswerFooter({
  page,
  isAnswered,
  onAnswer,
  onNext,
}: Pick<ChoiceQuestionProps, 'onAnswer' | 'onNext'> & {
  page: { lexemeId: number; canSkip?: boolean };
  isAnswered: boolean;
}) {
  const skip = () => {
    onAnswer(null, [{ lexemeId: page.lexemeId, result: 'skipped_known' }]);
    onNext();
  };
  if (isAnswered) return <Button label="계속" onPress={onNext} />;
  return page.canSkip ? <Button label="이미 알아요" variant="text" onPress={skip} /> : null;
}

/** 알아가기: 소리를 듣고 뜻을 고른다. */
export function WarmupPage({ page, silentMode, onAnswer, onNext }: QuestionProps<'warmup'> & SilentProps) {
  const { speak, failed } = useSpeech();
  const showSpelling = silentMode || failed;
  return (
    <ChoiceQuestion {...{ page, onAnswer, onNext }} note={REGISTER_NOTE[page.register]}>
      {(isAnswered) => (
        <>
          <Text style={styles.instruction}>{showSpelling ? '뜻을 고르세요' : '소리를 듣고 뜻을 고르세요'}</Text>
          <Button label="듣기" variant="secondary" onPress={() => speak(page.speechText)} />
          <SpeechNotice failed={failed} />
          {/* 철자는 답한 뒤에 보여준다. 소리를 낼 수 없으면 풀 수 있도록 미리 보여준다. */}
          <Text style={styles.lemma}>{isAnswered || showSpelling ? page.lemma : ' '}</Text>
        </>
      )}
    </ChoiceQuestion>
  );
}

/** 알아가기: 소리를 듣고 영어 표현을 고른다. 소리를 낼 수 없으면 뜻을 보고 고른다. */
export function WarmupWordPage({ page, silentMode, onAnswer, onNext }: QuestionProps<'warmup_word'> & SilentProps) {
  const { speak, failed } = useSpeech();
  const showMeaning = silentMode || failed;
  return (
    <ChoiceQuestion {...{ page, onAnswer, onNext }} note={REGISTER_NOTE[page.register]}>
      {(isAnswered) => (
        <>
          <Text style={styles.instruction}>
            {showMeaning ? '뜻에 맞는 영어를 고르세요' : '소리를 듣고 영어를 고르세요'}
          </Text>
          {!silentMode && <Button label="듣기" variant="secondary" onPress={() => speak(page.speechText)} />}
          <SpeechNotice failed={failed} />
          <Text style={styles.lemma}>{isAnswered || showMeaning ? page.koMeaning : ' '}</Text>
        </>
      )}
    </ChoiceQuestion>
  );
}

/** 알아가기: 한국어 뜻을 보고 구절에서 그 표현을 누른다. */
export function FindInVersePage({ page, onAnswer, onNext }: QuestionProps<'find_in_verse'>) {
  const { excerpt, lexemeId } = page;
  const [pressed, setPressed] = useState<number | null>(null);
  const isAnswered = pressed !== null;
  const isAnswer = (position: number) => isTokenOf(lexemeId, position, excerpt.chunks);
  const isCorrect = isAnswered && isAnswer(pressed);

  const press = (position: number) => {
    setPressed(position);
    onAnswer(isAnswer(position), [{ lexemeId, result: isAnswer(position) ? 'correct' : 'wrong' }]);
  };
  const stateOf = (position: number) => {
    if (!isAnswered) return 'idle';
    if (isAnswer(position)) return 'correct';
    return position === pressed ? 'wrong' : 'idle';
  };

  return (
    <PageFrame footer={<AnswerFooter page={page} isAnswered={isAnswered} onAnswer={onAnswer} onNext={onNext} />}>
      <Text style={styles.instruction}>이 뜻의 표현을 구절에서 찾아 누르세요</Text>
      <Text style={styles.lemma}>{page.koMeaning}</Text>
      <BibleLabel translationId={page.translationId} isPartial={excerpt.isPartial} />
      <VerseWords
        words={splitWords(excerpt)}
        stateOf={stateOf}
        onPress={(position) => (isAnswered ? null : () => press(position))}
      />
      {isAnswered && (
        <View style={styles.card}>
          <Text style={styles.body}>{isCorrect ? '찾았어요!' : '여기에 있어요.'}</Text>
          <Text style={styles.cardTitle}>{page.lemma}</Text>
          {REGISTER_NOTE[page.register] && <Text style={styles.note}>{REGISTER_NOTE[page.register]}</Text>}
        </View>
      )}
    </PageFrame>
  );
}

/** 만나기: 절 전체를 듣고, 단어를 눌러 뜻을 본다. 해석은 학습자가 뒤에서 직접 만든다. */
export function DecodePage({ page, silentMode, onNext }: PageProps<'decode'> & SilentProps) {
  const { excerpt } = page;
  const { speak, failed } = useSpeech();
  const [listens, setListens] = useState(0);
  const [segments] = useState(() => segmentVerse(excerpt));
  const [selected, setSelected] = useState<VerseSegment | null>(null);

  const listen = () => {
    speak(excerpt.text);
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
        {segments.map((segment, index) =>
          segment.chunk || segment.gloss ? (
            <Text
              key={index}
              accessibilityRole="button"
              onPress={() => setSelected(segment)}
              style={[segment.chunk && styles.chunk, segment === selected && styles.chunkSelected]}
            >
              {segment.text}
            </Text>
          ) : (
            segment.text
          ),
        )}
      </VerseText>
      <Button
        label={listens === 0 ? '구절 듣기' : '다시 듣기'}
        variant="secondary"
        onPress={listen}
      />
      <SpeechNotice failed={failed} />
      {selected ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{selected.chunk?.lemma ?? selected.text}</Text>
          <Text style={styles.body}>{(selected.chunk ?? selected.gloss)!.koMeaning}</Text>
          {selected.chunk?.noteKo && <Text style={styles.note}>{selected.chunk.noteKo}</Text>}
        </View>
      ) : (
        <Text style={styles.note}>{'단어를 누르면 뜻을 볼 수 있어요.\n밑줄 친 표현은 이 레슨에서 배워요.'}</Text>
      )}
    </PageFrame>
  );
}

/** 만나기: 뜻 단위의 덩어리를 하나씩 듣고 읽은 뒤, 절 전체를 이어서 듣는다. */
export function PhrasesPage({ page, silentMode, onNext }: PageProps<'phrases'> & SilentProps) {
  const { phrases, excerpt } = page;
  const { speak, failed } = useSpeech();
  /** phrases.length이면 모두 읽은 것이다. */
  const [current, setCurrent] = useState(0);
  const isDone = current === phrases.length;
  const textAt = (index: number) => phrases[index] ?? excerpt.text;

  const advance = () => {
    setCurrent(current + 1);
    if (!silentMode) speak(textAt(current + 1));
  };

  return (
    <PageFrame footer={<Button label={isDone ? '다음' : '다음 덩어리'} onPress={isDone ? onNext : advance} />}>
      <Text style={styles.instruction}>
        {isDone ? '이제 한 번에 이어서 읽어 보세요' : '뜻 단위로 끊어서 읽어 보세요'}
      </Text>
      <BibleLabel translationId={page.translationId} />
      <Text style={styles.reference}>{formatReference(page.verseId)}</Text>
      {/* 덩어리가 많아도 화면에 보이도록 목록 위에 둔다. */}
      <Button
        label={isDone ? '이어서 듣기' : '이 덩어리 듣기'}
        variant="secondary"
        onPress={() => speak(textAt(current))}
      />
      <SpeechNotice failed={failed} />
      {phrases.map((phrase, index) => (
        <View
          key={index}
          accessibilityState={{ selected: index === current }}
          style={[styles.phrase, (isDone || index === current) && styles.phraseCurrent]}
        >
          <Text style={[styles.verse, index > current && styles.phraseLater]}>{phrase.trim()}</Text>
        </View>
      ))}
    </PageFrame>
  );
}

/** 구절에 나온 표현마다 맞혔는지 기록한다. */
function toAnswers(chunks: ChunkRange[], wrongPositions: number[]): LexemeAnswer[] {
  const wrongIds = findLexemeIdsAt(wrongPositions, chunks);
  return [...new Set(chunks.map((chunk) => chunk.lexemeId))].map((lexemeId) => ({
    lexemeId,
    result: wrongIds.includes(lexemeId) ? 'wrong' : 'correct',
  }));
}

const hasWrong = (answers: LexemeAnswer[]) => answers.some(({ result }) => result === 'wrong');

/** 옮기기: 영어 토막을 보고 한국어 블록을 놓아 스스로 번역한다. */
export function TranslatePage({
  page,
  isRetry,
  onAnswer,
  onNext,
}: PageProps<'translate_ko'> & {
  isRetry: boolean;
  /** 맞히면 내가 완성한 번역, 틀리면 null */
  onAnswer: (translation: string | null, answers: LexemeAnswer[]) => void;
}) {
  const [words] = useState(() => shuffle([...page.blocks, ...page.distractors]));
  const [selected, setSelected] = useState<number[]>([]);
  const [result, setResult] = useState<GradeResult | null>(null);
  const answers = result ? toAnswers(page.koChunks, result.wrongPositions) : [];

  const check = () => {
    const blocks = selected.map((index) => words[index]!);
    const graded = gradeKorean(page.blocks, page.acceptedOrders, blocks);
    setResult(graded);
    onAnswer(
      graded.isCorrect ? composeTranslation(blocks, page.excerptKo) : null,
      toAnswers(page.koChunks, graded.wrongPositions),
    );
  };

  return (
    <PageFrame
      footer={<CheckFooter checked={result !== null} canCheck={selected.length > 0} onCheck={check} onNext={onNext} />}
    >
      <Text style={styles.instruction}>
        {page.excerpt.isPartial
          ? '진한 부분을 한국어 블록으로 번역하세요'
          : '한국어 블록을 순서대로 눌러 번역하세요'}
      </Text>
      <BibleLabel translationId={page.translationId} />
      <VerseText excerpt={page.excerpt} />
      <WordTiles words={words} selected={selected} disabled={result !== null} onChange={setSelected} />
      {result && (
        <Feedback errorType={result.errorType} answer={page.excerptKo} willReview={!isRetry && hasWrong(answers)} />
      )}
    </PageFrame>
  );
}

/** 새기기: 번역을 보며 가린 단어를 떠올린다. 두세 번에 걸쳐 더 가리고, 채점하지 않는다. */
export function RecallPage({
  page,
  myTranslation,
  onNext,
}: PageProps<'recall'> & {
  /** 내가 완성한 번역. 맞힌 토막이 없으면 undefined */
  myTranslation: string | undefined;
}) {
  const rounds = recallRounds(page.excerpt.tokens.length);
  return (
    <RecallVerse
      page={page}
      rounds={rounds}
      instruction={(round) => `가린 말을 떠올려 보세요 (${round}/${rounds})`}
      onNext={onNext}
    >
      {myTranslation && <MyTranslationLabel />}
      <Text style={styles.prompt}>{myTranslation ?? page.excerptKo}</Text>
    </RecallVerse>
  );
}

/** 레슨을 시작할 때 지난 구절 하나를 떠올린다. 한 번만 가리고, 건너뛸 수 있다. */
export function PastVersePage({ page, onNext }: PageProps<'past_verse'>) {
  return (
    <RecallVerse
      page={page}
      rounds={1}
      instruction={() => '지난번에 만난 구절이에요. 가린 말을 떠올려 보세요'}
      onSkip={onNext}
      onNext={onNext}
    >
      <Text style={styles.reference}>{formatReference(page.verseId)}</Text>
      <MyTranslationLabel />
      <Text style={styles.prompt}>{page.myTranslation}</Text>
    </RecallVerse>
  );
}

/** 절의 단어를 rounds번에 걸쳐 가린 뒤 전체를 보여준다. 가린 단어는 눌러서 볼 수 있다. */
function RecallVerse({
  page,
  rounds,
  instruction,
  onSkip,
  onNext,
  children,
}: {
  page: Pick<PageOf<'recall'>, 'excerpt' | 'translationId'>;
  rounds: number;
  instruction: (round: number) => string;
  /** 건너뛸 수 없으면 생략 */
  onSkip?: () => void;
  onNext: () => void;
  /** 떠올릴 실마리 */
  children: ReactNode;
}) {
  const { excerpt } = page;
  const [round, setRound] = useState(1);
  /** 눌러서 확인한 단어 */
  const [shown, setShown] = useState<number[]>([]);
  const isDone = round > rounds;
  const coreChunks = excerpt.chunks.filter((chunk) => chunk.isCore);
  const hidden = isDone ? new Set<number>() : hiddenPositions(excerpt.tokens, coreChunks, round);
  const isHidden = (position: number) => hidden.has(position) && !shown.includes(position);

  const advance = () => {
    setRound(round + 1);
    setShown([]);
  };

  return (
    <PageFrame
      footer={
        isDone ? (
          <Button label="다음" onPress={onNext} />
        ) : (
          <>
            <Button label={round === rounds ? '구절 전체 보기' : '더 가리기'} onPress={advance} />
            {onSkip && <Button label="건너뛰기" variant="text" onPress={onSkip} />}
          </>
        )
      }
    >
      <Text style={styles.instruction}>
        {isDone ? '구절을 한 번 더 읽어 보세요' : instruction(round)}
      </Text>
      {children}
      <BibleLabel translationId={page.translationId} />
      <VerseWords
        words={splitWords(excerpt)}
        stateOf={(position) => (isHidden(position) ? 'hidden' : 'idle')}
        onPress={(position) => (isHidden(position) ? () => setShown([...shown, position]) : null)}
      />
      {!isDone && <Text style={styles.note}>떠오르지 않으면 가린 곳을 눌러 보세요.</Text>}
    </PageFrame>
  );
}

/** 써 보기: 배운 표현이 쓰인 현대 예문을 본다. 관용구이면 뜻을 먼저 보여준다. */
export function ExamplePage({ page, onNext }: PageProps<'example'>) {
  const { speak, failed } = useSpeech();
  return (
    <PageFrame footer={<Button label="써 보기" onPress={onNext} />}>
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

/** 써 보기: 표현을 쓰기에 알맞은 상황을 고른다. */
export function SituationPage({ page, onAnswer, onNext }: QuestionProps<'situation'>) {
  return (
    <ChoiceQuestion {...{ page, onAnswer, onNext }}>
      {() => (
        <>
          <Text style={styles.instruction}>언제 쓰면 알맞을까요?</Text>
          <Text style={styles.lemma}>{page.lemma}</Text>
        </>
      )}
    </ChoiceQuestion>
  );
}

/** 써 보기: 표현을 자연스럽게 쓴 문장을 고른다. 답하면 나머지가 어색한 이유를 보여준다. */
export function UsagePage({ page, onAnswer, onNext }: QuestionProps<'usage'>) {
  return (
    <ChoiceQuestion {...{ page, onAnswer, onNext }} note={page.noteKo}>
      {() => (
        <>
          <Text style={styles.instruction}>이 표현을 자연스럽게 쓴 문장을 고르세요</Text>
          <Text style={styles.lemma}>{page.lemma}</Text>
          <ModernLabel />
        </>
      )}
    </ChoiceQuestion>
  );
}

/** 써 보기: 배운 표현을 현대 문장의 빈칸에 넣는다. */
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

/** 써 보기: 예문을 듣고 따라 말한다. 스스로 비교하며 녹음하거나 채점하지 않는다. */
export function SpeakPage({ page, onNext }: PageProps<'speak'>) {
  const { speak, failed } = useSpeech();
  return (
    <PageFrame footer={<Button label="말해 봤어요" onPress={onNext} />}>
      <Text style={styles.instruction}>듣고 소리 내어 따라 말해 보세요</Text>
      <ModernLabel />
      <View style={styles.card}>
        <Text style={styles.verse}>{page.text}</Text>
      </View>
      <Button label="예문 듣기" variant="secondary" onPress={() => speak(page.text)} />
      <SpeechNotice failed={failed} />
      <Text style={styles.note}>말한 뒤 다시 들으며 비교해 보세요. 녹음하거나 점수를 매기지 않아요.</Text>
    </PageFrame>
  );
}

/** 마지막 화면: 오늘의 말씀. 문제와 점수 없이 말씀만 보여주고, 개역한글은 여기서 처음 나온다. */
export function TodayVersePage({
  page,
  translations,
  actionLabel = '마치기',
  onNext,
}: PageProps<'today_verse'> & { translations: Record<string, string>; actionLabel?: string }) {
  return (
    <PageFrame footer={<Button label={actionLabel} onPress={onNext} />}>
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
  phrase: { padding: 14, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  phraseCurrent: { borderColor: colors.accent, borderWidth: 2, backgroundColor: colors.surface },
  phraseLater: { color: colors.muted },
  prompt: { fontSize: 18, lineHeight: 26, fontWeight: '600', color: colors.text },
  gloss: { fontSize: 16, lineHeight: 24, color: colors.text },
  card: { padding: 16, gap: 6, borderRadius: 10, backgroundColor: colors.surface },
  cardTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  body: { fontSize: 16, color: colors.text },
  note: { fontSize: 14, lineHeight: 21, color: colors.muted },
});
