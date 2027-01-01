/** 책 코드(OSIS) → 한글 이름. 새 책의 레슨을 만들 때 추가한다. */
const BOOK_NAMES: Record<string, string> = { Gen: '창세기', Matt: '마태복음' };

export const bookName = (book: string): string => BOOK_NAMES[book] ?? book;

/** 'Gen.1.1' → '창세기 1:1' */
export function formatReference(verseId: string): string {
  const [book = '', chapter, verse] = verseId.split('.');
  return `${bookName(book)} ${chapter}:${verse}`;
}

/** 본문 옆에 표시할 번역본 이름 */
const TRANSLATION_NAMES: Record<string, string> = { engbsb: 'BSB', engwebp: 'WEB', korrv: '개역한글' };

export const translationName = (id: string): string => TRANSLATION_NAMES[id] ?? id;
