/** 사용자 기기의 현지 날짜. 'YYYY-MM-DD' 형식이라 문자열 비교로 앞뒤를 알 수 있다. */
export type LocalDate = string;

/** 기기 시간대 기준의 날짜. toISOString()은 UTC라서 한국의 오전에는 어제가 나온다. */
export function toLocalDate(date: Date): LocalDate {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** 날짜만 계산하므로 하루가 항상 24시간인 UTC로 다룬다. 서머타임의 영향을 받지 않는다. */
export function addDays(date: LocalDate, days: number): LocalDate {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}
