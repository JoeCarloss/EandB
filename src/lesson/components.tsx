import type { ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { ErrorType } from '../domain/grading';
import { Button } from '../ui/Button';
import { colors } from '../ui/theme';
import type { WordPiece } from './segment-verse';
import type { LessonExcerpt } from './types';
import { translationName } from './verse-reference';

/** 모든 페이지의 공통 틀. 내용은 스크롤되고 버튼은 아래에 고정된다. */
export function PageFrame({ children, footer }: { children: ReactNode; footer: ReactNode }) {
  return (
    <View style={styles.frame}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      <View style={styles.footer}>{footer}</View>
    </View>
  );
}

/** 성경 본문에 번역본 이름을 붙인다. 번역본을 모르면 이름을 빼고, 다른 이름을 붙이지 않는다. */
export function BibleLabel({ translationId, isPartial = false }: { translationId: string | null; isPartial?: boolean }) {
  const parts = ['성경 본문', translationId && translationName(translationId), isPartial && '일부'];
  return <Text style={styles.sourceLabel}>{parts.filter(Boolean).join(' · ')}</Text>;
}

/** 절 전체를 원문 그대로 보여주고, 토막이면 그 토막을 강조하고 나머지를 흐리게 한다. */
export function VerseText({ excerpt, children }: { excerpt: LessonExcerpt; children?: ReactNode }) {
  return (
    <Text style={styles.verse}>
      {excerpt.before !== '' && <Text style={styles.outside}>{excerpt.before}</Text>}
      <Text style={excerpt.isPartial && styles.excerpt}>{children ?? excerpt.text}</Text>
      {excerpt.after !== '' && <Text style={styles.outside}>{excerpt.after}</Text>}
    </Text>
  );
}

/** 성경 본문이 아님을 알리는 표시 */
export function ModernLabel() {
  return <Text style={[styles.sourceLabel, styles.modernLabel]}>현대 회화 예문</Text>;
}

/** 학습자가 만든 번역은 성경 본문이 아니다. */
export function MyTranslationLabel() {
  return <Text style={[styles.sourceLabel, styles.modernLabel]}>내가 완성한 번역 · 이해를 돕는 해석</Text>;
}

/** 아직 마치지 않은 레슨의 절에는 내 번역이 없어 준비한 해석을 보여준다. */
export function ModelTranslationLabel() {
  return <Text style={[styles.sourceLabel, styles.modernLabel]}>준비된 번역 · 이해를 돕는 해석</Text>;
}

/** iOS는 무음 모드에서 TTS 소리가 나지 않는다. */
export function SpeechNotice({ failed }: { failed: boolean }) {
  if (failed) return <Text style={styles.notice}>이 기기에서 영어 음성을 재생하지 못했어요.</Text>;
  if (Platform.OS !== 'ios') return null;
  return <Text style={styles.notice}>소리가 나지 않으면 무음 모드를 확인해 주세요.</Text>;
}

type ChoiceState = 'idle' | 'correct' | 'wrong';

export function Choice({
  label,
  state,
  disabled,
  onPress,
}: {
  label: string;
  state: ChoiceState;
  disabled: boolean;
  onPress: () => void;
}) {
  const mark = state === 'correct' ? '✓ ' : state === 'wrong' ? '✕ ' : '';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.choice, state === 'correct' && styles.correct, state === 'wrong' && styles.wrong]}
    >
      <Text style={[styles.choiceLabel, state !== 'idle' && styles.bold]}>{mark + label}</Text>
    </Pressable>
  );
}

/** hidden은 통째로 가린 단어, blank는 첫 글자만 보이는 빈칸 */
export type WordState = 'idle' | 'hidden' | 'blank' | 'correct' | 'wrong';

/** 구절을 단어마다 누를 수 있게 늘어놓는다. 가린 단어는 밑줄로 보여주고 문장부호는 그대로 둔다. */
export function VerseWords({
  words,
  stateOf,
  onPress,
}: {
  words: WordPiece[];
  stateOf: (position: number) => WordState;
  /** 누를 수 없는 단어이면 null */
  onPress: (position: number) => (() => void) | null;
}) {
  return (
    <View style={styles.words}>
      {words.map(({ before, word, after }, position) => {
        const state = stateOf(position);
        const isHidden = state === 'hidden';
        const press = onPress(position);
        const mark = state === 'correct' ? '✓' : state === 'wrong' ? '✕' : '';
        return (
          <Pressable
            key={position}
            accessibilityRole={press ? 'button' : 'text'}
            accessibilityLabel={isHidden ? `가린 단어 ${position + 1}` : mark + word}
            disabled={!press}
            onPress={press ?? undefined}
            style={[styles.word, state === 'correct' && styles.correct, state === 'wrong' && styles.wrong]}
          >
            <Text style={[styles.verse, (isHidden || state === 'blank') && styles.hidden]}>
              {mark + before + (isHidden ? '_'.repeat(Math.max(3, word.length)) : word) + after.trimEnd()}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const ERROR_MESSAGE: Record<ErrorType, string> = {
  word_order: '단어는 모두 맞았어요. 순서를 다시 확인해 보세요.',
  inflection: '단어의 형태가 달라요.',
  wrong_word: '빠졌거나 다른 단어가 있어요.',
};

export function Feedback({
  errorType,
  answer,
  willReview,
}: {
  /** null이면 정답 */
  errorType: ErrorType | null;
  answer: string;
  /** 틀린 표현이 내일 복습에 들어가는지 */
  willReview: boolean;
}) {
  if (!errorType) return <Text style={[styles.feedback, styles.feedbackCorrect]}>정답이에요!</Text>;
  return (
    <View accessibilityLiveRegion="polite">
      <Text style={styles.feedback}>{ERROR_MESSAGE[errorType]}</Text>
      <Text style={styles.feedback}>정답: {answer}</Text>
      {willReview && <Text style={styles.feedback}>내일 복습에서 다시 나와요.</Text>}
    </View>
  );
}

/** 블록을 놓는 문제의 아래 버튼. 채점하기 전에는 확인, 뒤에는 계속 */
export function CheckFooter({
  checked,
  canCheck,
  onCheck,
  onNext,
}: {
  checked: boolean;
  canCheck: boolean;
  onCheck: () => void;
  onNext: () => void;
}) {
  return checked ? (
    <Button label="계속" onPress={onNext} />
  ) : (
    <Button label="확인" disabled={!canCheck} onPress={onCheck} />
  );
}

/** 블록이 이보다 많으면 답이 세 줄이 된다. 놓는 동안 아래 블록이 밀리지 않도록 자리를 미리 잡는다. */
const MANY_TILES = 8;

/** 단어 블록. 고른 블록은 답안 칸으로 옮겨지고, 다시 누르면 돌아온다. */
export function WordTiles({
  words,
  selected,
  disabled,
  onChange,
}: {
  words: string[];
  /** 고른 순서대로의 words 위치. 같은 단어가 여러 개일 수 있어 위치로 구분한다. */
  selected: number[];
  disabled: boolean;
  onChange: (selected: number[]) => void;
}) {
  const tile = (index: number, onPress: () => void) => (
    <Pressable
      key={index}
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={styles.tile}
    >
      <Text style={styles.tileLabel}>{words[index]}</Text>
    </Pressable>
  );
  return (
    <>
      <View accessibilityLabel="답안" style={[styles.answerArea, words.length > MANY_TILES && styles.largeAnswerArea]}>
        {selected.map((index) => tile(index, () => onChange(selected.filter((other) => other !== index))))}
      </View>
      <View style={styles.tiles}>
        {words.map((_, index) =>
          selected.includes(index) ? null : tile(index, () => onChange([...selected, index])),
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1 },
  content: { padding: 20, gap: 16, flexGrow: 1 },
  footer: { paddingHorizontal: 20, paddingVertical: 12, gap: 8 },
  sourceLabel: { fontSize: 13, fontWeight: '700', color: colors.muted },
  modernLabel: { color: colors.highlight },
  verse: { fontSize: 20, lineHeight: 32, color: colors.text },
  outside: { color: colors.muted },
  excerpt: { backgroundColor: colors.surface },
  notice: { fontSize: 13, color: colors.muted, textAlign: 'center' },
  choice: { minHeight: 52, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: colors.border, justifyContent: 'center' },
  correct: { borderColor: colors.accent, borderWidth: 2, backgroundColor: colors.surface },
  wrong: { borderColor: colors.error, borderWidth: 2 },
  choiceLabel: { fontSize: 16, color: colors.text, textAlign: 'center' },
  words: { flexDirection: 'row', flexWrap: 'wrap', gap: 2 },
  word: { minHeight: 44, minWidth: 32, paddingHorizontal: 5, borderRadius: 8, borderWidth: 1, borderColor: 'transparent', justifyContent: 'center' },
  hidden: { color: colors.highlight },
  bold: { fontWeight: '700' },
  feedback: { fontSize: 15, lineHeight: 22, color: colors.error },
  feedbackCorrect: { color: colors.accent, fontWeight: '700' },
  answerArea: { minHeight: 120, padding: 10, gap: 8, borderRadius: 10, backgroundColor: colors.surface, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start' },
  largeAnswerArea: { minHeight: 170 },
  tiles: { gap: 8, padding: 10, flexDirection: 'row', flexWrap: 'wrap' },
  tile: { minHeight: 44, paddingHorizontal: 14, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, justifyContent: 'center' },
  tileLabel: { fontSize: 16, color: colors.text },
});
