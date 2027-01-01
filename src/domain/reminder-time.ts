/** 알림 시간. 'HH:MM' 형식(24시간제) */
export type ReminderTime = string;

export const DEFAULT_REMINDER_TIME: ReminderTime = '07:00';

const MINUTES_PER_DAY = 24 * 60;

export function parseTime(time: ReminderTime): { hour: number; minute: number } {
  const [hour, minute] = time.split(':').map(Number) as [number, number];
  return { hour, minute };
}

/** 시간을 앞뒤로 옮긴다. 자정을 넘으면 하루 안에서 돈다. */
export function shiftTime(time: ReminderTime, minutes: number): ReminderTime {
  const { hour, minute } = parseTime(time);
  const total = (((hour * 60 + minute + minutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}
