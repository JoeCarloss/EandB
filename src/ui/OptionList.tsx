import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from './theme';

interface Props<T extends string> {
  options: { value: T; label: string }[];
  selected: T | null;
  onSelect: (value: T) => void;
}

/** 여러 개 중 하나를 고르는 목록 */
export function OptionList<T extends string>({ options, selected, onSelect }: Props<T>) {
  return (
    <View accessibilityRole="radiogroup" style={styles.list}>
      {options.map(({ value, label }) => {
        const isSelected = value === selected;
        return (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected }}
            onPress={() => onSelect(value)}
            style={[styles.option, isSelected && styles.optionSelected]}
          >
            <Text style={[styles.label, isSelected && styles.labelSelected]}>
              {isSelected ? `✓ ${label}` : label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  option: { minHeight: 52, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: colors.border, justifyContent: 'center' },
  optionSelected: { borderWidth: 2, borderColor: colors.accent, backgroundColor: colors.surface },
  label: { fontSize: 16, color: colors.text },
  labelSelected: { fontWeight: '700' },
});
