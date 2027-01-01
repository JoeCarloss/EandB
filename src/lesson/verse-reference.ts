/** 책 코드(OSIS) → 한글 이름. 새 책의 레슨을 만들 때 추가한다. */
const BOOK_NAMES: Record<string, string> = { Gen: '창세기' };

/** 'Gen.1.1' → '창세기 1:1' */
export function formatReference(verseId: string): string {
  const [book = '', chapter, verse] = verseId.split('.');
  return `${BOOK_NAMES[book] ?? book} ${chapter}:${verse}`;
}
