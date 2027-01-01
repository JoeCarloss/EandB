import type { ReminderTime } from '../domain/reminder-time';
import type { Db } from './types';

export type Level = 'beginner' | 'intermediate' | 'advanced';
export type Goal = 'read_bible' | 'devotion';

export const LEVELS: { value: Level; label: string }[] = [
  { value: 'beginner', label: '초급' },
  { value: 'intermediate', label: '중급' },
  { value: 'advanced', label: '고급' },
];

export const GOALS: { value: Goal; label: string }[] = [
  { value: 'read_bible', label: '성경을 영어로 읽고 싶어요' },
  { value: 'devotion', label: '묵상과 영어를 함께 하고 싶어요' },
];

/** 레벨과 목표는 저장만 한다. 레벨은 M6에서 예문 난이도를 정할 때 쓴다. */
export interface Profile {
  goal: Goal;
  level: Level;
  /** null이면 알림을 쓰지 않는다. */
  reminderTime: ReminderTime | null;
}

/** 온보딩을 마치기 전에는 null */
export function loadProfile(db: Db): Promise<Profile | null> {
  return db.getFirstAsync<Profile>(
    'SELECT goal, level, reminder_time AS reminderTime FROM user_profile WHERE id = 1',
    [],
  );
}

/** 처음이면 만들고, 있으면 바꾼다. 만든 날짜는 유지한다. */
export async function saveProfile(db: Db, profile: Profile, now: Date): Promise<void> {
  await db.runAsync(
    `INSERT INTO user_profile (id, goal, level, reminder_time, created_at) VALUES (1, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET
       goal = excluded.goal, level = excluded.level, reminder_time = excluded.reminder_time`,
    [profile.goal, profile.level, profile.reminderTime, now.toISOString()],
  );
}
