import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { DatabaseProvider } from '../src/db/DatabaseProvider';

// app/ 안의 모든 화면을 감싸는 공통 틀. 화면 이동은 Stack이 맡는다.
export default function RootLayout() {
  return (
    <DatabaseProvider>
      <Stack screenOptions={{ headerShown: false }}>
        {/* 밀어서 뒤로 가면 확인 없이 레슨이 끝나므로 막는다. ✕ 버튼으로 나간다. */}
        <Stack.Screen name="lesson/[id]" options={{ gestureEnabled: false }} />
      </Stack>
      <StatusBar style="auto" />
    </DatabaseProvider>
  );
}
