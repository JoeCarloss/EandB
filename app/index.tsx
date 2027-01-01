import { useRouter } from 'expo-router';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../src/ui/Button';
import { colors } from '../src/ui/theme';

// S2 홈. 지금은 첫 레슨을 여는 버튼만 있고, 실제 내용은 M4에서 만든다.
export default function HomeScreen() {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>BibleLingo</Text>
      <Button label="레슨 시작" onPress={() => router.push('/lesson/gen-001-01')} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
    backgroundColor: colors.background,
  },
  title: {
    fontSize: 24,
    fontWeight: '600',
  },
});
