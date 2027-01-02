/** 책 코드(OSIS) → 한글 이름. 새 책의 레슨을 만들 때 추가한다. */
const BOOK_NAMES: Record<string, string> = { Gen: '창세기', Ps: '시편', Matt: '마태복음' };

/** 'Gen.1.1' → '창세기 1:1' */
export function formatReference(verseId: string): string {
  const [book = '', chapter, verse] = verseId.split('.');
  return `${BOOK_NAMES[book] ?? book} ${chapter}:${verse}`;
}

/** 목록에 적을 레슨의 구절 위치. 장 전체를 다시 보는 완독 레슨은 구절이 없어 장 이름을 적는다. */
export const describeLesson = ({ verseId, isPartial, pathTitle }: { verseId: string | null; isPartial: boolean; pathTitle: string }) =>
  verseId === null ? `${pathTitle} 전체` : formatReference(verseId) + (isPartial ? ' 일부' : '');

/** 본문 옆에 표시할 번역본 이름 */
const TRANSLATION_NAMES: Record<string, string> = { engbsb: 'BSB', engwebp: 'WEB', korrv: '개역한글' };

export const translationName = (id: string): string => TRANSLATION_NAMES[id] ?? id;
