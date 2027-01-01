import * as Notifications from 'expo-notifications';

import { parseTime, type ReminderTime } from '../domain/reminder-time';

const REMINDER_ID = 'daily-reminder';
const CHANNEL_ID = 'reminder';

/** 매일 같은 시간에 기기가 스스로 띄우는 알림. 같은 ID로 예약하면 앞의 예약을 대신한다. */
async function schedule(time: ReminderTime): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    identifier: REMINDER_ID,
    content: { title: '오늘의 영어 한 구절', body: '3~5분이면 레슨 하나를 마칠 수 있어요.' },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      channelId: CHANNEL_ID,
      ...parseTime(time),
    },
  });
}

/** 권한을 묻고 알림을 켠다. 사용자가 거부하면 false를 돌려준다. */
export async function enableReminder(time: ReminderTime): Promise<boolean> {
  // Android 13부터는 채널이 있어야 권한 창이 뜬다. iOS에서는 아무 일도 하지 않는다.
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: '학습 알림',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  const { granted } = await Notifications.requestPermissionsAsync();
  if (granted) await schedule(time);
  return granted;
}

export async function disableReminder(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(REMINDER_ID);
}

/** 기기 설정에서 알림을 꺼 두었는지 확인할 때 쓴다. 권한 창은 띄우지 않는다. */
export async function isReminderAllowed(): Promise<boolean> {
  return (await Notifications.getPermissionsAsync()).granted;
}

/** 앱을 켤 때마다 다시 예약한다. Android는 앱을 강제 종료하면 예약을 지운다. */
export async function restoreReminder(time: ReminderTime | null): Promise<void> {
  if (time && (await isReminderAllowed())) await schedule(time);
}

/** 알림을 눌렀을 때 부를 함수를 등록한다. */
export function onReminderPress(listener: () => void): () => void {
  const subscription = Notifications.addNotificationResponseReceivedListener(listener);
  return () => subscription.remove();
}
