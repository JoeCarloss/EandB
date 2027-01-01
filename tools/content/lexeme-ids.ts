import type { LexemeIdEntry } from './types.ts';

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
        `ID 대장: "${entry.lemma}"(ID ${entry.id})가 레슨에 없음. 의도한 삭제라면 대장에 "deprecated": true를 표시`,
    );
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
