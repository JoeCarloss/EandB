/**
 * word_order: 단어는 모두 맞고 순서만 다름
 * inflection: 같은 단어의 다른 활용형을 씀 (create / created)
 * wrong_word: 그 밖의 경우. 단어가 빠지거나 더 들어간 것도 포함
 */
export type ErrorType = 'word_order' | 'inflection' | 'wrong_word';

export interface GradeResult {
  isCorrect: boolean;
  /** 틀린 토큰의 위치(정답 문장 기준, 0부터) */
  wrongPositions: number[];
  errorType: ErrorType | null;
}

export interface ChunkRange {
  lexemeId: number;
  tokenStart: number;
  /** 포함 범위 */
  tokenEnd: number;
}

/** 대소문자와 문장부호를 무시한다. */
function normalize(token: string): string {
  return token.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * 순서가 맞는 단어를 최대한 짝지은 뒤(최장 공통 부분 수열), 짝이 없는 정답 위치를 돌려준다.
 * 같은 자리끼리 비교하면 앞 단어 하나만 빠져도 뒤가 모두 틀린 것이 된다.
 */
export function findWrongPositions(expected: string[], answer: string[]): number[] {
  // lengths[i][j]: expected[i..]와 answer[j..]에서 짝지을 수 있는 최대 개수
  const lengths = Array.from({ length: expected.length + 1 }, () =>
    new Array<number>(answer.length + 1).fill(0),
  );
  for (let i = expected.length - 1; i >= 0; i--) {
    for (let j = answer.length - 1; j >= 0; j--) {
      lengths[i]![j] =
        expected[i] === answer[j]
          ? lengths[i + 1]![j + 1]! + 1
          : Math.max(lengths[i + 1]![j]!, lengths[i]![j + 1]!);
    }
  }

  const wrong: number[] = [];
  let i = 0;
  let j = 0;
  while (i < expected.length) {
    if (j < answer.length && expected[i] === answer[j]) {
      i++;
      j++;
    } else if (j < answer.length && lengths[i]![j + 1]! >= lengths[i + 1]![j]!) {
      j++;
    } else {
      wrong.push(i);
      i++;
    }
  }
  return wrong;
}

/** from에서 remove의 단어를 개수만큼 뺀 나머지 */
export function subtract(from: string[], remove: string[]): string[] {
  const rest = [...from];
  for (const word of remove) {
    const index = rest.indexOf(word);
    if (index >= 0) rest.splice(index, 1);
  }
  return rest;
}

/** 규칙 변화(-s, -ed, -ing)를 되돌렸을 때 나올 수 있는 원형들. 불규칙 변화는 다루지 않는다. */
function possibleBases(word: string): Set<string> {
  const bases = new Set([word]);
  const add = (base: string) => {
    // 모음이 없으면 원형이 아니다. thing을 th + ing으로 보지 않기 위함
    if (base.length >= 2 && /[aeiouy]/.test(base)) bases.add(base);
  };
  if (word.endsWith('ies') || word.endsWith('ied')) add(`${word.slice(0, -3)}y`);
  if (word.endsWith('s') && !word.endsWith('ss')) {
    add(word.slice(0, -1));
    if (word.endsWith('es')) add(word.slice(0, -2));
  }
  // need, seed처럼 eed로 끝나는 단어는 과거형이 아닌 경우가 많다
  const suffix = word.endsWith('ing') ? 'ing' : word.endsWith('ed') && !word.endsWith('eed') ? 'ed' : '';
  if (suffix) {
    const stem = word.slice(0, -suffix.length);
    add(stem);
    if (/[aeiouy]/.test(stem)) add(`${stem}e`);
    if (/([^aeiou])\1$/.test(stem)) add(stem.slice(0, -1));
  }
  return bases;
}

function isInflection(a: string, b: string): boolean {
  const bases = possibleBases(b);
  return [...possibleBases(a)].some((base) => bases.has(base));
}

function classifyError(expected: string[], answer: string[]): ErrorType {
  const missing = subtract(expected, answer);
  const extra = subtract(answer, expected);
  if (missing.length === 0 && extra.length === 0) return 'word_order';
  if (missing.length !== extra.length) return 'wrong_word';
  for (const word of missing) {
    const index = extra.findIndex((other) => isInflection(word, other));
    if (index < 0) return 'wrong_word';
    extra.splice(index, 1);
  }
  return 'inflection';
}

/**
 * 단어 배열과 빈칸 채우기를 채점한다. 빈칸은 빈칸에 들어갈 단어만 넘긴다.
 * 블록 ID가 아니라 텍스트로 비교하므로 같은 단어끼리 바뀌어도 정답이다.
 */
export function gradeTokens(expectedTokens: string[], answerTokens: string[]): GradeResult {
  const expected = expectedTokens.map(normalize);
  const answer = answerTokens.map(normalize);
  const isCorrect =
    expected.length === answer.length && expected.every((token, index) => token === answer[index]);
  if (isCorrect) return { isCorrect, wrongPositions: [], errorType: null };
  return {
    isCorrect,
    wrongPositions: findWrongPositions(expected, answer),
    errorType: classifyError(expected, answer),
  };
}

/** 주어진 위치를 포함하는 표현의 ID. 어느 청크에도 없는 단어("God" 등)는 결과에 나오지 않는다. */
export function findLexemeIdsAt(positions: number[], chunks: ChunkRange[]): number[] {
  const ids = chunks
    .filter((chunk) =>
      positions.some((position) => position >= chunk.tokenStart && position <= chunk.tokenEnd),
    )
    .map((chunk) => chunk.lexemeId);
  return [...new Set(ids)];
}

/** 구절 속에서 표현 찾기. 누른 단어가 그 표현의 일부이면 정답이다. */
export const isTokenOf = (lexemeId: number, position: number, chunks: ChunkRange[]): boolean =>
  findLexemeIdsAt([position], chunks).includes(lexemeId);
