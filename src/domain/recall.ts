import type { ChunkRange } from './grading';

const MAX_ROUNDS = 3;
/** 이보다 긴 절은 한꺼번에 떠올리기 어려워 전부 가리지 않는다. */
const MAX_TOKENS_TO_HIDE_ALL = 14;

/** 점점 가리며 떠올리기의 횟수 */
export const recallRounds = (tokenCount: number): number =>
  tokenCount > MAX_TOKENS_TO_HIDE_ALL ? MAX_ROUNDS - 1 : MAX_ROUNDS;

/**
 * round번째(1부터)에 가릴 토큰의 위치. 앞에서 가린 단어는 계속 가린다.
 * 1: 핵심 표현마다 가장 긴 단어 하나, 2: 남은 단어의 절반 더, 3: 전부
 * 표현을 통째로 가리면 짧은 구절은 처음부터 거의 다 가려지므로 한 단어만 고른다.
 */
export function hiddenPositions(tokens: string[], chunks: ChunkRange[], round: number): Set<number> {
  const all = tokens.map((_, position) => position);
  if (round >= MAX_ROUNDS) return new Set(all);
  const keys = new Set(
    chunks.map(({ tokenStart, tokenEnd }) =>
      all.slice(tokenStart, tokenEnd + 1).reduce((a, b) => (tokens[b]!.length > tokens[a]!.length ? b : a)),
    ),
  );
  if (round === 1) return keys;
  // 이어진 단어가 한꺼번에 사라지지 않도록 하나씩 걸러 가린다.
  const more = all.filter((position) => !keys.has(position)).filter((_, index) => index % 2 === 0);
  return new Set([...keys, ...more]);
}
