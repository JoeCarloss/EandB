import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';

import type { LexemeAnswer } from '../db/progress';
import { findLexemeIdsAt, gradeTokens, isTokenOf, type ChunkRange, type GradeResult } from '../domain/grading';
import { composeTranslation, gradeKorean } from '../domain/korean-grading';
import { hiddenPositions, recallRounds } from '../domain/recall';
import { shuffle } from '../domain/shuffle';
import { isSameSpelling, maskWord } from '../domain/spelling';
import { Button } from '../ui/Button';
import { colors } from '../ui/theme';
import {
  BibleLabel,
  CheckFooter,
  Choice,
  Feedback,
  ModelTranslationLabel,
  ModernLabel,
  MyTranslationLabel,
  PageFrame,
  SpeechNotice,
  VerseText,
  VerseWords,
  WordTiles,
} from './components';
import { segmentVerse, splitWords, type VerseSegment } from './segment-verse';
import type { LessonExcerpt, LessonPage, Register, VersePart } from './types';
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
  /** lexemeId가 없으면 점수에만 넣고 표현의 기록은 남기지 않는다. */
  page: { lexemeId?: number; choices: string[]; answerIndex: number; canSkip?: boolean };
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
    const { lexemeId } = page;
    onAnswer(isCorrect, lexemeId === undefined ? [] : [{ lexemeId, result: isCorrect ? 'correct' : 'wrong' }]);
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
  page: { lexemeId?: number; canSkip?: boolean };
  isAnswered: boolean;
}) {
  const skip = () => {
    if (page.lexemeId !== undefined) onAnswer(null, [{ lexemeId: page.lexemeId, result: 'skipped_known' }]);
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

/** 단어를 누르면 뜻을 알려주는 본문 */
function TappableVerse({
  excerpt,
  selected,
  onSelect,
}: {
  excerpt: LessonExcerpt;
  selected: VerseSegment | null;
  onSelect: (segment: VerseSegment) => void;
}) {
  const [segments] = useState(() => segmentVerse(excerpt));
  return (
    <VerseText excerpt={excerpt}>
      {segments.map((segment, index) =>
        segment.chunk || segment.gloss ? (
          <Text
            key={index}
            accessibilityRole="button"
            onPress={() => onSelect(segment)}
            style={[segment.chunk && styles.chunk, segment === selected && styles.chunkSelected]}
          >
            {segment.text}
          </Text>
        ) : (
          segment.text
        ),
      )}
    </VerseText>
  );
}

/** 누른 단어의 뜻 */
function MeaningCard({ segment }: { segment: VerseSegment }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{segment.chunk?.lemma ?? segment.text}</Text>
      <Text style={styles.body}>{(segment.chunk ?? segment.gloss)!.koMeaning}</Text>
      {segment.chunk?.noteKo && <Text style={styles.note}>{segment.chunk.noteKo}</Text>}
    </View>
  );
}

/** 여러 절을 이어 보여주고, 누른 단어의 뜻을 그 절 아래에 둔다. 절이 많아도 보이게 하기 위해서다. */
function ReadableVerses({ verses }: { verses: VersePart[] }) {
  const [selected, setSelected] = useState<{ verseId: string; segment: VerseSegment } | null>(null);
  return (
    <>
      {verses.map(({ verseId, excerpt }) => (
        <View key={verseId} style={styles.readVerse}>
          <Text style={styles.reference}>{formatReference(verseId) + (excerpt.isPartial ? ' 일부' : '')}</Text>
          <TappableVerse
            excerpt={excerpt}
            selected={selected?.segment ?? null}
            onSelect={(segment) => setSelected({ verseId, segment })}
          />
          {selected?.verseId === verseId && <MeaningCard segment={selected.segment} />}
        </View>
      ))}
      <Text style={styles.note}>막히는 단어를 누르면 뜻을 볼 수 있어요.</Text>
    </>
  );
}

/** 이어 읽기: 장의 첫 절부터 지난 레슨까지 배운 곳을 다시 듣고 읽는다. 채점하지 않는다. */
export function RereadPage({ page, onNext }: PageProps<'reread'>) {
  const { verses } = page;
  const { speak, failed } = useSpeech();
  return (
    <PageFrame footer={<Button label="오늘의 절로" onPress={onNext} />}>
      <Text style={styles.instruction}>지난번까지 읽은 곳이에요. 처음부터 이어서 읽어 보세요</Text>
      <BibleLabel translationId={verses[0]!.translationId} />
      <Button
        label="이어서 듣기"
        variant="secondary"
        onPress={() => speak(verses.map(({ excerpt }) => excerpt.text).join(' '))}
      />
      <SpeechNotice failed={failed} />
      <ReadableVerses verses={verses} />
    </PageFrame>
  );
}

/** 완독 1: 장 전체를 소리와 번역 없이 읽는다. */
export function ReadChapterPage({ page, onNext }: PageProps<'read_chapter'>) {
  return (
    <PageFrame footer={<Button label="다 읽었어요" onPress={onNext} />}>
      <Text style={styles.instruction}>배운 절을 모두 모았어요. 처음부터 끝까지 스스로 읽어 보세요</Text>
      <BibleLabel translationId={page.verses[0]!.translationId} />
      <ReadableVerses verses={page.verses} />
    </PageFrame>
  );
}

/** 완독 3: 뜻을 먼저 말해 본 뒤 내 번역을 펼쳐 비교한다. 채점하지 않고 다시 볼지만 고른다. */
export function ComparePage({
  page,
  isRetry,
  onChoose,
}: Pick<PageProps<'compare'>, 'page'> & {
  /** 다시 보는 절이면 더 고르지 않고 넘어간다. */
  isRetry: boolean;
  onChoose: (again: boolean) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const footer = () => {
    if (!isOpen) return <Button label="번역 펼치기" onPress={() => setIsOpen(true)} />;
    if (isRetry) return <Button label="계속" onPress={() => onChoose(false)} />;
    return (
      <>
        <Button label="잘 됐어요" onPress={() => onChoose(false)} />
        <Button label="다시 볼래요" variant="secondary" onPress={() => onChoose(true)} />
      </>
    );
  };
  return (
    <PageFrame footer={footer()}>
      <Text style={styles.instruction}>
        {isOpen ? '내가 말한 뜻과 비교해 보세요' : '이 절의 뜻을 소리 내어 또는 마음속으로 말해 보세요'}
      </Text>
      <BibleLabel translationId={page.translationId} />
      <ReadableVerses verses={[page]} />
      {isOpen && (
        <View accessibilityLiveRegion="polite" style={styles.card}>
          {page.isModel ? <ModelTranslationLabel /> : <MyTranslationLabel />}
          <Text style={styles.gloss}>{page.translation}</Text>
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
      <BibleLabel translationId={page.translationId} isPartial={excerpt.isPartial} />
      <Text style={styles.reference}>{formatReference(page.verseId)}</Text>
      <TappableVerse excerpt={excerpt} selected={selected} onSelect={setSelected} />
      <Button
        label={listens === 0 ? '구절 듣기' : '다시 듣기'}
        variant="secondary"
        onPress={listen}
      />
      <SpeechNotice failed={failed} />
      {selected ? (
        <MeaningCard segment={selected} />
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
      <BibleLabel translationId={page.translationId} isPartial={excerpt.isPartial} />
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

/** 문법: 오늘의 절에서 쓰인 문법 하나를 설명한다. */
export function GrammarNotePage({ page, onNext }: PageProps<'grammar_note'>) {
  return (
    <PageFrame footer={<Button label="문제 풀기" onPress={onNext} />}>
      <Text style={styles.instruction}>오늘의 문법</Text>
      <Text style={styles.lemma}>{page.pattern}</Text>
      <BibleLabel translationId={page.translationId} />
      <VerseText excerpt={page.excerpt} />
      <View style={styles.card}>
        <Text style={styles.gloss}>{page.explanationKo}</Text>
      </View>
      {page.pointsKo.length > 0 && <Text style={styles.reference}>함께 알아 두기</Text>}
      {page.pointsKo.map((point) => (
        <Text key={point} style={styles.gloss}>{point}</Text>
      ))}
    </PageFrame>
  );
}

/** 문법: 현대 문장으로 확인한다. 점수에만 넣고 복습에는 넣지 않는다. */
export function GrammarPage({ page, onAnswer, onNext }: QuestionProps<'grammar'>) {
  return (
    <ChoiceQuestion {...{ page, onAnswer, onNext }} note={page.noteKo}>
      {() => (
        <>
          <Text style={styles.instruction}>{page.promptKo}</Text>
          <ModernLabel />
          <Text style={styles.verse}>{page.question}</Text>
        </>
      )}
    </ChoiceQuestion>
  );
}

/** 쓰기: 첫 글자를 보고 본문의 빈칸을 직접 쓴다. 어려우면 단어를 골라 채운다. */
export function WritePage({
  page,
  myTranslation,
  isRetry,
  onAnswer,
  onNext,
}: QuestionProps<'write'> & { myTranslation: string | undefined }) {
  const { excerpt, blanks, distractors } = page;
  const answers = blanks.map(({ position }) => excerpt.tokens[position]!);
  const inputs = useRef<(ComponentRef<typeof TextInput> | null)[]>([]);
  const [isChoosing, setIsChoosing] = useState(false);
  const [typed, setTyped] = useState(() => answers.map((answer) => answer.slice(0, 1)));
  const [tiles] = useState(() => shuffle([...answers, ...distractors]));
  const [selected, setSelected] = useState<number[]>([]);
  /** 빈칸마다 맞혔는지. 채점하기 전에는 null */
  const [results, setResults] = useState<boolean[] | null>(null);
  const given = isChoosing ? selected.map((index) => tiles[index]!) : typed;
  const canCheck = isChoosing ? selected.length === blanks.length : typed.every((word) => word.trim().length > 1);

  const check = () => {
    const graded = answers.map((answer, index) => isSameSpelling(answer, given[index] ?? ''));
    setResults(graded);
    onAnswer(
      graded.every(Boolean),
      blanks.flatMap(({ lexemeId }, index) =>
        lexemeId === null ? [] : [{ lexemeId, result: graded[index] ? 'correct' as const : 'wrong' as const }],
      ),
    );
  };
  const blankAt = (position: number) => blanks.findIndex((blank) => blank.position === position);
  const stateOf = (position: number) => {
    const index = blankAt(position);
    if (index < 0) return 'idle';
    if (!results) return 'blank';
    return results[index] ? 'correct' : 'wrong';
  };
  const words = splitWords(excerpt).map((piece, position) =>
    !results && blankAt(position) >= 0 ? { ...piece, word: maskWord(piece.word) } : piece,
  );
  const wrong = blanks.flatMap(({ lexemeId }, index) =>
    results && !results[index] ? [{ answer: answers[index]!, given: given[index]!, lexemeId }] : [],
  );

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.fill}>
      <PageFrame
        footer={
          <>
            <CheckFooter checked={results !== null} canCheck={canCheck} onCheck={check} onNext={onNext} />
            {!results && (
              <Button
                label={isChoosing ? '직접 쓰기로 바꾸기' : '어려우면 고르기로 바꾸기'}
                variant="text"
                onPress={() => setIsChoosing(!isChoosing)}
              />
            )}
          </>
        }
      >
        <Text style={styles.instruction}>
          {isChoosing ? '빈칸에 들어갈 단어를 차례로 누르세요' : '첫 글자를 보고 빈칸의 단어를 쓰세요'}
        </Text>
        {/* 첫 글자가 같은 다른 단어(fear와 feel)도 들어갈 수 있으므로 뜻을 함께 보여 준다. */}
        <Text style={styles.prompt}>{myTranslation ?? page.excerptKo}</Text>
        <BibleLabel translationId={page.translationId} isPartial={excerpt.isPartial} />
        <VerseWords words={words} stateOf={stateOf} onPress={() => null} />
        {results ? (
          <View accessibilityLiveRegion="polite" style={styles.card}>
            <Text style={styles.cardTitle}>{isChoosing
                ? wrong.length === 0 ? '알맞게 골랐어요!' : '들어갈 단어를 확인해 보세요'
                : wrong.length === 0 ? '정확하게 썼어요!' : '철자를 확인해 보세요'}</Text>
            {wrong.map(({ answer, given: mine }) => (
              <Text key={answer} style={styles.body}>{`${answer} (내가 ${isChoosing ? '고른' : '쓴'} 말: ${mine.trim()})`}</Text>
            ))}
            {!isRetry && wrong.some(({ lexemeId }) => lexemeId !== null) && (
              <Text style={styles.note}>틀린 표현은 내일 복습에서 다시 나와요.</Text>
            )}
          </View>
        ) : isChoosing ? (
          <WordTiles words={tiles} selected={selected} disabled={false} onChange={setSelected} />
        ) : (
          typed.map((word, index) => (
            <TextInput
              key={index}
              accessibilityLabel={`${index + 1}번째 빈칸`}
              value={word}
              onChangeText={(text) => setTyped(typed.map((other, at) => (at === index ? text : other)))}
              ref={(input) => {
                inputs.current[index] = input;
              }}
              // 키보드가 단어를 추천하거나 고치면 철자를 익힐 수 없다. Android는 autoCorrect를 꺼도 추천한다.
              keyboardType={Platform.OS === 'android' ? 'visible-password' : 'ascii-capable'}
              submitBehavior={index < typed.length - 1 ? 'submit' : 'blurAndSubmit'}
              returnKeyType={index < typed.length - 1 ? 'next' : 'done'}
              onSubmitEditing={() => inputs.current[index + 1]?.focus()}
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect={false}
              spellCheck={false}
              style={styles.input}
            />
          ))
        )}
      </PageFrame>
    </KeyboardAvoidingView>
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
      <Text style={styles.title}>{page.chapterTitle ?? '오늘의 말씀'}</Text>
      {page.verses.map((verse) => (
        <View key={verse.id} style={styles.todayVerse}>
          <Text style={styles.reference}>{formatReference(verse.id)}</Text>
          <BibleLabel translationId={verse.translationId} isPartial={verse.excerpt.isPartial} />
          <VerseText excerpt={verse.excerpt} />
          <View style={styles.card}>
            {verse.isModel ? <ModelTranslationLabel /> : <MyTranslationLabel />}
            <Text style={styles.gloss}>
              {[verse.earlierKo, translations[verse.id] ?? verse.excerptKo].filter(Boolean).join(' ')}
            </Text>
          </View>
          {verse.koreanText === null ? (
            <Text style={styles.note}>
              이 절의 나머지는 다음 레슨에서 배워요. 개역한글은 그때 절 전체를 보여 드릴게요.
            </Text>
          ) : (
            <>
              <BibleLabel translationId="korrv" />
              <Text style={styles.verse}>{verse.koreanText}</Text>
            </>
          )}
          {verse.koNote && <Text style={styles.note}>{verse.koNote}</Text>}
        </View>
      ))}
    </PageFrame>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 24, fontWeight: '700', color: colors.primary, textAlign: 'center' },
  fill: { flex: 1 },
  todayVerse: { gap: 14 },
  readVerse: { gap: 6 },
  input: { minHeight: 52, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: colors.border, fontSize: 20, color: colors.text },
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
