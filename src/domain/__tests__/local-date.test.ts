import { addDays, toLocalDate } from '../local-date';

test('자정을 기준으로 현지 날짜가 바뀐다', () => {
  expect(toLocalDate(new Date(2027, 0, 1, 23, 59, 59))).toBe('2027-01-01');
  expect(toLocalDate(new Date(2027, 0, 2, 0, 0, 0))).toBe('2027-01-02');
});

test.each([
  ['2027-01-31', 1, '2027-02-01'],
  ['2027-12-31', 1, '2028-01-01'],
  ['2028-02-28', 1, '2028-02-29'],
  ['2027-02-28', 1, '2027-03-01'],
  ['2027-01-01', -1, '2026-12-31'],
  ['2027-03-13', 16, '2027-03-29'],
])('%s에서 %i일 뒤는 %s', (date, days, expected) => {
  expect(addDays(date, days)).toBe(expected);
});
