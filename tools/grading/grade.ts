import {
  ARCHAIC_WORDS,
  LEVEL_RULES,
  MAX_PROPER_NOUNS,
  MIN_WORDS,
  SUBORDINATORS,
  type Counts,
  type Level,
} from './rules.ts';
import type { LevelOf } from './vocabulary.ts';

export interface Grade {
  /** 범위 밖이면 null */
  level: Level | null;
  counts: Counts;
  /** 마침표, 물음표, 느낌표로 끝나는가 */
  isComplete: boolean;
  /** B2 이상이거나 목록에 없는 단어. 사람이 등급을 조정할 때 본다 */
  hardWords: string[];
}

interface Token {
  word: string;
  startsSentence: boolean;
}

const SENTENCE_END = /[.?!][”’"')\]]*$/;

/** 단어를 나누는 기준은 레슨의 tokens와 같다(tools/content/validate.ts의 tokenize). */
function readTokens(text: string): Token[] {
  const tokens: Token[] = [];
  let startsSentence = true;
  for (const piece of text.split(/[\s—–]+/)) {
    const word = piece.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    // 인용문의 첫 단어도 문장의 첫 단어다.
    if (/^[“‘"(\[]/.test(piece)) startsSentence = true;
    if (word !== '') {
      tokens.push({ word, startsSentence });
      startsSentence = false;
    }
    if (SENTENCE_END.test(piece)) startsSentence = true;
  }
  return tokens;
}

export function levelFor(counts: Counts): Level | null {
  if (counts.words < MIN_WORDS || counts.properNouns > MAX_PROPER_NOUNS) return null;
  const fits = (max: Partial<Counts>) =>
    (Object.keys(max) as (keyof Counts)[]).every((key) => counts[key] <= max[key]!);
  return LEVEL_RULES.find((rule) => fits(rule.max))?.level ?? null;
}

const nameKey = (word: string) => word.toLowerCase().replace(/[’'](s)?$/, '');
const isCapitalized = (word: string) => /^\p{Lu}/u.test(word);

/**
 * 문장 중간에 대문자로 나오고 소문자로는 나오지 않는 단어를 모은다.
 * 문장의 첫 단어는 늘 대문자라, Jesus와 Behold를 구별하려면 다른 곳의 쓰임을 봐야 한다.
 */
export function collectNames(texts: Iterable<string>): Set<string> {
  const names = new Set<string>();
  const others = new Set<string>();
  for (const text of texts) {
    for (const { word, startsSentence } of readTokens(text)) {
      if (!isCapitalized(word)) others.add(nameKey(word));
      else if (!startsSentence) names.add(nameKey(word));
    }
  }
  return names.difference(others);
}

/** 글 하나의 등급을 계산한다. 레슨은 구간만, 분석은 절 전체를 넘긴다. */
export function gradeText(text: string, levelOf: LevelOf, names: ReadonlySet<string>): Grade {
  const tokens = readTokens(text);
  const counts: Counts = {
    words: tokens.length,
    aboveA2: 0,
    b2OrAbove: 0,
    unlisted: 0,
    archaic: 0,
    subordinators: 0,
    properNouns: 0,
  };
  const hardWords: string[] = [];
  for (const { word, startsSentence } of tokens) {
    const lower = word.toLowerCase();
    if (ARCHAIC_WORDS.has(lower)) counts.archaic += 1;
    if (SUBORDINATORS.has(lower)) counts.subordinators += 1;
    // 숫자는 길이에만 넣는다.
    if (/^\p{N}/u.test(word)) continue;

    const level = levelOf(word);
    if (level === null && isCapitalized(word) && (!startsSentence || names.has(nameKey(word)))) {
      counts.properNouns += 1;
      continue;
    }
    if (level === 'A1' || level === 'A2') continue;
    counts.aboveA2 += 1;
    if (level === 'B1') continue;
    counts.b2OrAbove += 1;
    hardWords.push(word);
    if (level === null) counts.unlisted += 1;
  }
  return { level: levelFor(counts), counts, isComplete: SENTENCE_END.test(text.trim()), hardWords };
}
