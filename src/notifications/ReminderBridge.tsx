import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { useDatabase } from '../db/DatabaseProvider';
import { loadProfile } from '../db/profile';
import { onReminderPress, restoreReminder } from './reminder';

/** 화면은 없다. 앱이 켜질 때 알림을 다시 예약하고, 알림을 누르면 홈으로 보낸다. */
export function ReminderBridge() {
  const db = useDatabase();
  const router = useRouter();

  useEffect(() => {
    loadProfile(db)
      .then((profile) => restoreReminder(profile?.reminderTime ?? null))
      // 알림이 안 되더라도 학습은 할 수 있어야 하므로 앱을 막지 않는다.
      .catch((error: unknown) => console.warn('알림을 다시 예약하지 못함', error));
  }, [db]);

  useEffect(() => onReminderPress(() => router.dismissTo('/')), [router]);

  return null;
}
