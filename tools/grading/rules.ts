// 난이도 규칙의 숫자와 단어 목록은 모두 이 파일에만 둔다. 근거는 docs/SPEC.md 9절.

export type Cefr = 'A1' | 'A2' | 'B1' | 'B2';
/** 쉬운 것부터 */
export const CEFR_ORDER: readonly Cefr[] = ['A1', 'A2', 'B1', 'B2'];

export type Level = 1 | 2 | 3;

/** 글에서 세는 값. b2OrAbove에는 목록에 없는 단어도 들어간다. */
export interface Counts {
  words: number;
  aboveA2: number;
  b2OrAbove: number;
  unlisted: number;
  archaic: number;
  subordinators: number;
  properNouns: number;
}

export const MIN_WORDS = 4;
export const MAX_PROPER_NOUNS = 3;

/** 쉬운 등급부터 대조해 모든 상한을 지키는 첫 등급을 쓴다. 적지 않은 값은 제한이 없다. */
export const LEVEL_RULES: readonly { level: Level; max: Partial<Counts> }[] = [
  { level: 1, max: { words: 14, aboveA2: 1, b2OrAbove: 0, archaic: 0, subordinators: 2 } },
  { level: 2, max: { words: 22, b2OrAbove: 1, archaic: 1 } },
  { level: 3, max: { words: 32, unlisted: 2, b2OrAbove: 4 } },
];

export const ARCHAIC_WORDS: ReadonlySet<string> = new Set(
  'thou thee thy thine ye hath doth shalt behold unto lest whosoever thereof saith yea nay wherefore shall'.split(' '),
);

/** that, than, so는 접속사가 아닌 쓰임이 많아 형태만으로 셀 수 없으므로 뺐다. */
export const SUBORDINATORS: ReadonlySet<string> = new Set(
  'after although as because before if lest once since though till unless until when whenever where whereas wherever whether while'.split(' '),
);

/** CEFR-J 대신 쓰는 등급 */
export const FIXED_LEVELS: ReadonlyMap<string, Cefr> = new Map([
  ['god', 'A1'],
  ['lord', 'A1'],
  ['cannot', 'A1'], // can + not. 목록에는 can만 있다
  ['others', 'A1'], // other의 복수형. 라이브러리가 찾지 못한다
  ['according', 'B1'], // 목록에는 according to로 있다
  ['o', 'A1'], // 부르는 말
  ['oh', 'A1'],
]);

/** 원형을 찾으면 뜻이 다른 단어가 되므로 적힌 형태 그대로 찾는다. */
export const KEEP_FORM: ReadonlySet<string> = new Set([
  'willing', // will
  'outer', // out
  'dove', // dive
  'goods', // good
  'wound', // wind
  'stranger', // strange
  'media', // medium. 성경에서는 나라 이름
  'concerning', // concern
  'gifted', // gift
  'gardener', // garden
  'graven', // grave
  'tanner', // tan
  'diviner', // divine
  'flatter', // flat
  'stadia', // stadium. 성경에서는 거리 단위
  // 사람과 땅의 이름
  'bani', // ban
  'james', // jam
  'jared', // jar
  'heres', // here
  'meres', // mere
]);
