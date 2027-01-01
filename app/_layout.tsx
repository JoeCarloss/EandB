import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

// app/ 안의 모든 화면을 감싸는 공통 틀. 화면 이동은 Stack이 맡는다.
export default function RootLayout() {
  return (
    <>
      <Stack screenOptions={{ headerShown: false }} />
      <StatusBar style="auto" />
    </>
  );
}
