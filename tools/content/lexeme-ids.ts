import type { Lexeme, LexemeIdEntry } from './types.ts';

/** 대장 자체가 손상됐는지 검사한다. 문제가 없으면 빈 배열. */
export function validateLedger(ledger: LexemeIdEntry[]): string[] {
  const errors: string[] = [];
  const ids = new Set<number>();
  const lemmas = new Set<string>();
  for (const { id, lemma } of ledger) {
    if (!Number.isInteger(id) || id < 1) errors.push(`ID 대장: 잘못된 ID ${id} ("${lemma}")`);
    if (ids.has(id)) errors.push(`ID 대장: ID ${id}가 중복됨`);
    if (lemmas.has(lemma)) errors.push(`ID 대장: "${lemma}"가 중복됨`);
    ids.add(id);
    lemmas.add(lemma);
  }
  return errors;
}

/**
 * 대장에는 있지만 레슨에서 사라진 표현을 찾는다.
 * 철자를 고치면 새 ID가 발급되어 사용자 학습 기록과 끊어지므로 빌드를 막아야 한다.
 */
export function findMissingLemmas(ledger: LexemeIdEntry[], lemmas: Iterable<string>): string[] {
  const current = new Set(lemmas);
  return ledger
    .filter((entry) => !entry.deprecated && !current.has(entry.lemma))
    .map(
      (entry) =>
        `ID 대장: "${entry.lemma}"(ID ${entry.id})가 레슨에 없음. 의도한 삭제라면 대장에 "deprecated": true를 표시하고 정의를 retired-lexemes.json으로 옮김`,
    );
}

/**
 * 폐기한 표현은 정의를 보관해 content.db에 계속 넣는다.
 * 빠지면 그 표현을 배운 사용자의 앱이 새 콘텐츠를 거부한다(스모크 테스트).
 */
export function validateRetired(ledger: LexemeIdEntry[], retired: Lexeme[], lemmas: Iterable<string>): string[] {
  const current = new Set(lemmas);
  const defined = new Set(retired.map((lexeme) => lexeme.lemma));
  const deprecated = new Set(ledger.filter((entry) => entry.deprecated).map((entry) => entry.lemma));
  return [
    ...[...deprecated]
      .filter((lemma) => !defined.has(lemma))
      .map((lemma) => `폐기한 표현 "${lemma}"의 정의가 retired-lexemes.json에 없음`),
    ...[...defined]
      .filter((lemma) => !deprecated.has(lemma))
      .map((lemma) => `retired-lexemes.json의 "${lemma}"가 ID 대장에 deprecated로 표시되지 않음`),
    ...[...current]
      .filter((lemma) => deprecated.has(lemma) || defined.has(lemma))
      .map((lemma) => `폐기한 표현 "${lemma}"를 레슨에서 쓰고 있음`),
  ];
}

/** 대장에 없는 lemma에만 새 ID(최댓값 + 1)를 발급한다. 기존 항목은 그대로 둔다. */
export function assignLexemeIds(
  ledger: LexemeIdEntry[],
  lemmas: Iterable<string>,
): LexemeIdEntry[] {
  const result = [...ledger];
  const known = new Set(ledger.map((entry) => entry.lemma));
  let nextId = ledger.reduce((max, entry) => Math.max(max, entry.id), 0) + 1;
  for (const lemma of lemmas) {
    if (known.has(lemma)) continue;
    known.add(lemma);
    result.push({ id: nextId++, lemma });
  }
  return result;
}
