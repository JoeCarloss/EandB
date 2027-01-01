import type { Lexeme, LessonSource } from './types.ts';

const SAME_MEANING = ['synonym', 'everyday_equivalent'];

/** 모든 레슨의 표현과 관계. 표현은 다른 레슨에 정의된 것도 참조할 수 있다. */
export interface LexemeGraph {
  lexemes: Map<string, Lexeme>;
  /** 뜻이 같다고 등록된 표현. 방향은 구별하지 않는다. */
  synonymsOf: (lemma: string) => string[];
}

export function buildGraph(sources: LessonSource[]): LexemeGraph {
  const lexemes = new Map(sources.flatMap((s) => s.lexemes).map((lexeme) => [lexeme.lemma, lexeme]));
  const pairs = sources.flatMap((s) => s.relations).filter((relation) => SAME_MEANING.includes(relation.type));
  return {
    lexemes,
    synonymsOf: (lemma) =>
      pairs.flatMap(({ from, to }) => (from === lemma ? [to] : to === lemma ? [from] : [])),
  };
}

/** '땅, 지구' → ['땅', '지구'] */
export const senses = (meaning: string): string[] => meaning.split(',').map((sense) => sense.trim());

/** 듣고 단어 고르기의 오답 3개. 뜻이 겹치는 표현은 빼고, 같은 종류(단어·청크)를 먼저 고른다. */
export function pickWrongWords(lemma: string, { lexemes, synonymsOf }: LexemeGraph): string[] {
  const target = lexemes.get(lemma);
  if (!target) return [];
  const excluded = new Set([lemma, ...synonymsOf(lemma)]);
  const meanings = new Set(senses(target.ko_meaning));
  const candidates = [...lexemes.values()].filter(
    (item) => !excluded.has(item.lemma) && !senses(item.ko_meaning).some((sense) => meanings.has(sense)),
  );
  return [
    ...candidates.filter((item) => item.kind === target.kind),
    ...candidates.filter((item) => item.kind !== target.kind),
  ]
    .slice(0, 3)
    .map((item) => item.lemma);
}
