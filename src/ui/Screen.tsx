import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from './theme';

/** 화면의 바탕. title을 주면 뒤로 가기가 있는 제목 줄이 붙는다. */
export function Screen({
  title,
  onBack,
  children,
}: {
  title?: string;
  onBack?: () => void;
  children: ReactNode;
}) {
  return (
    <SafeAreaView style={styles.container}>
      {title && (
        <View style={styles.header}>
          {onBack && (
            <Pressable accessibilityRole="button" accessibilityLabel="뒤로" hitSlop={12} onPress={onBack}>
              <Text style={styles.back}>‹</Text>
            </Pressable>
          )}
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        </View>
      )}
      {children}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 10 },
  back: { fontSize: 30, lineHeight: 32, color: colors.muted },
  title: { fontSize: 20, fontWeight: '700', color: colors.text },
});
