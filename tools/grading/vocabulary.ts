import { CEFR_ORDER, FIXED_LEVELS, KEEP_FORM, type Cefr } from './rules.ts';

/** 단어의 등급. 목록에 없으면 null */
export type LevelOf = (word: string) => Cefr | null;

const rank = (level: Cefr) => CEFR_ORDER.indexOf(level);
const easiest = (levels: Cefr[]): Cefr | null =>
  levels.reduce<Cefr | null>((best, level) => (best === null || rank(level) < rank(best) ? level : best), null);

/** CEFR-J의 CSV를 읽는다. 품사마다 줄이 따로 있으면 가장 쉬운 등급을 쓴다. */
export function parseCefrj(csv: string): Map<string, Cefr> {
  const [header, ...lines] = csv.split(/\r?\n/);
  if (!header?.startsWith('headword,pos,CEFR')) throw new Error('CEFR-J 파일의 첫 줄이 예상과 다름');
  const levels = new Map<string, Cefr>();
  for (const line of lines) {
    if (line === '') continue;
    const [, quoted, plain, level] = /^(?:"([^"]*)"|([^,]*)),[^,]*,([^,]*)/.exec(line) ?? [];
    if (!CEFR_ORDER.includes(level as Cefr)) throw new Error(`CEFR-J의 줄을 읽을 수 없음: ${line}`);
    // a.m./A.M./am/AM처럼 한 줄에 여러 형태가 있다.
    for (const form of (quoted ?? plain!).toLowerCase().split('/')) {
      const known = levels.get(form);
      levels.set(form, easiest(known ? [known, level as Cefr] : [level as Cefr])!);
    }
  }
  return levels;
}

/**
 * 적힌 형태와 원형 중 쉬운 쪽의 등급을 쓴다.
 * found(설립하다, B2)처럼 목록에 다른 뜻으로 실린 형태가 있기 때문이다.
 */
export function createLevelOf(levels: ReadonlyMap<string, Cefr>, baseForms: (word: string) => string[]): LevelOf {
  const findOne = (word: string): Cefr | null => {
    if (/n't$/.test(word)) return 'A1';
    const stem = word.replace(/'(s|m|re|ve|ll|d)?$/, '');
    const fixed = FIXED_LEVELS.get(stem);
    if (fixed) return fixed;
    const forms = KEEP_FORM.has(stem) ? [stem] : [stem, ...baseForms(stem)];
    return easiest(forms.flatMap((form) => levels.get(form) ?? []));
  };
  return (word) => {
    const normal = word.toLowerCase().replace(/’/g, "'");
    const whole = findOne(normal);
    if (whole || !normal.includes('-')) return whole;
    // 붙임표로 이은 단어는 가장 어려운 부분의 등급을 쓴다.
    const parts = normal.split('-').map(findOne);
    return parts.includes(null) ? null : (parts as Cefr[]).reduce((a, b) => (rank(a) > rank(b) ? a : b));
  };
}
