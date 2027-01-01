import { StyleSheet, Text, View } from 'react-native';

import { shiftTime, type ReminderTime } from '../domain/reminder-time';
import { Button } from './Button';
import { colors } from './theme';

/** 30분 단위로 시간을 고른다. 시간 선택 라이브러리를 추가하지 않기 위해 버튼으로 만들었다. */
export function TimeStepper({ time, onChange }: { time: ReminderTime; onChange: (time: ReminderTime) => void }) {
  return (
    <View style={styles.row}>
      <Button label="−30분" variant="secondary" onPress={() => onChange(shiftTime(time, -30))} />
      <Text style={styles.time}>{time}</Text>
      <Button label="+30분" variant="secondary" onPress={() => onChange(shiftTime(time, 30))} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 },
  time: { minWidth: 96, fontSize: 32, fontWeight: '700', color: colors.text, textAlign: 'center' },
});
