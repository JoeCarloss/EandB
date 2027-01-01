import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../ui/theme';

/** 레슨과 복습의 위쪽 줄: 그만하기 버튼과 진행 바 */
export function SessionHeader({
  label,
  current,
  total,
  onExit,
}: {
  label?: string;
  current: number;
  total: number;
  onExit: () => void;
}) {
  return (
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="그만하기" hitSlop={12} onPress={onExit}>
        <Text style={styles.close}>✕</Text>
      </Pressable>
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: total, now: current }}
        style={styles.track}
      >
        <View style={[styles.bar, { width: `${(current / total) * 100}%` }]} />
      </View>
      {label && <Text style={styles.label}>{label}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 10 },
  close: { fontSize: 20, color: colors.muted },
  track: { flex: 1, height: 10, borderRadius: 5, backgroundColor: colors.surface, overflow: 'hidden' },
  bar: { height: '100%', borderRadius: 5, backgroundColor: colors.accent },
  label: { fontSize: 14, fontWeight: '600', color: colors.muted },
});
