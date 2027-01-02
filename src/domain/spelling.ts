/** 철자가 한 글자라도 다르면 오답이다. 대소문자와 앞뒤 공백, 아포스트로피의 모양만 무시한다. */
export const isSameSpelling = (expected: string, answer: string): boolean => normalize(expected) === normalize(answer);

const normalize = (word: string) => word.trim().toLowerCase().replaceAll('’', "'");

/** 첫 글자만 보이는 빈칸. 'shepherd' → 's_______' */
export const maskWord = (word: string): string => word.slice(0, 1) + '_'.repeat(Math.max(0, word.length - 1));
