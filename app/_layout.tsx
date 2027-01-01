import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { UpdateBridge } from '../src/assets-update/UpdateBridge';
import { DatabaseProvider } from '../src/db/DatabaseProvider';
import { ReminderBridge } from '../src/notifications/ReminderBridge';

// 밀어서 뒤로 가면 확인 없이 학습이 끝나므로 막는다. ✕ 버튼으로 나간다.
const sessionOptions = { gestureEnabled: false };

// app/ 안의 모든 화면을 감싸는 공통 틀. 화면 이동은 Stack이 맡는다.
export default function RootLayout() {
  return (
    <DatabaseProvider>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="lesson/[id]" options={sessionOptions} />
        <Stack.Screen name="review" options={sessionOptions} />
      </Stack>
      <ReminderBridge />
      <UpdateBridge />
      <StatusBar style="auto" />
    </DatabaseProvider>
  );
}
