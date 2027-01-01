import { parseTime, shiftTime } from '../reminder-time';

test.each([
  ['07:00', 30, '07:30'],
  ['07:00', -30, '06:30'],
  ['23:30', 30, '00:00'],
  ['00:00', -30, '23:30'],
])('%s에서 %i분 옮기면 %s', (time, minutes, expected) => {
  expect(shiftTime(time, minutes)).toBe(expected);
});

test('시와 분으로 나눈다', () => {
  expect(parseTime('07:30')).toEqual({ hour: 7, minute: 30 });
});
