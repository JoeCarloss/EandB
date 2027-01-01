import { StyleSheet, Text, View } from 'react-native';

import { Button } from './Button';
import { colors } from './theme';

interface Props {
  title: string;
  error: Error;
  actionLabel: string;
  onAction: () => void;
}

export function ErrorView({ title, error, actionLabel, onAction }: Props) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.detail}>{error.message}</Text>
      <Button label={actionLabel} onPress={onAction} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, gap: 12, justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
  detail: { fontSize: 14, color: colors.muted },
});
