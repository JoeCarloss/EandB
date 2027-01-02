import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { useDatabase } from '../src/db/DatabaseProvider';
import { LEVELS, loadProfile, saveProfile, type Profile } from '../src/db/profile';
import { resetLearning } from '../src/db/reset';
import { DEFAULT_REMINDER_TIME, type ReminderTime } from '../src/domain/reminder-time';
import { disableReminder, enableReminder, isReminderAllowed } from '../src/notifications/reminder';
import { Button } from '../src/ui/Button';
import { ErrorView } from '../src/ui/ErrorView';
import { OptionList } from '../src/ui/OptionList';
import { Screen } from '../src/ui/Screen';
import { colors } from '../src/ui/theme';
import { TimeStepper } from '../src/ui/TimeStepper';
import { useScreenData } from '../src/ui/use-screen-data';

/** S7 설정. 바꾸면 바로 저장한다. */
export default function SettingsScreen() {
  const db = useDatabase();
  const router = useRouter();
  const load = useCallback(
    async () => ({ profile: await loadProfile(db), allowed: await isReminderAllowed() }),
    [db],
  );
  const { data, error, reload } = useScreenData(load);
  const [wasDenied, setWasDenied] = useState(false);
  const [saveError, setSaveError] = useState<Error | null>(null);

  const shownError = error ?? saveError;
  if (shownError) {
    const retry = () => {
      setSaveError(null);
      reload();
    };
    return (
      <Screen title="설정" onBack={router.back}>
        <ErrorView title="설정을 처리하지 못했어요." error={shownError} actionLabel="다시 시도" onAction={retry} />
      </Screen>
    );
  }
  if (!data?.profile) return <Screen title="설정" onBack={router.back}>{null}</Screen>;

  const { profile, allowed } = data;
  const save = async (changes: Partial<Profile>) => {
    await saveProfile(db, { ...profile, ...changes }, new Date());
    reload();
  };
  const setReminder = async (time: ReminderTime | null) => {
    if (time === null) {
      await disableReminder();
      setWasDenied(false);
      await save({ reminderTime: null });
      return;
    }
    const granted = await enableReminder(time);
    setWasDenied(!granted);
    if (granted) await save({ reminderTime: time });
  };
  const run = (task: Promise<void>) => void task.catch(setSaveError);

  const confirmReset = () =>
    Alert.alert(
      '학습 기록을 지울까요?',
      '배운 단어, 마친 레슨, 말씀과 함께한 날, 나의 말씀 모음이 모두 지워지고 되돌릴 수 없어요. 레벨과 알림은 그대로 남아요.',
      [
        { text: '취소', style: 'cancel' },
        { text: '지우기', style: 'destructive', onPress: () => run(resetLearning(db).then(() => Alert.alert('학습 기록을 지웠어요.'))) },
      ],
      { cancelable: true },
    );

  // 켜 두었더라도 기기 설정에서 알림을 막으면 오지 않으므로 알려준다.
  const isBlocked = !allowed && (wasDenied || profile.reminderTime !== null);
  return (
    <Screen title="설정" onBack={router.back}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.row}>
          <Text style={styles.heading}>알림</Text>
          <Switch
            accessibilityLabel="알림"
            value={profile.reminderTime !== null}
            onValueChange={(on) => run(setReminder(on ? DEFAULT_REMINDER_TIME : null))}
            trackColor={{ true: colors.accent }}
          />
        </View>
        {profile.reminderTime && (
          <TimeStepper time={profile.reminderTime} onChange={(time) => run(setReminder(time))} />
        )}
        {isBlocked && (
          <View>
            <Text style={styles.warning}>기기 설정에서 알림이 꺼져 있어요.</Text>
            <Button label="기기 설정 열기" variant="text" onPress={() => void Linking.openSettings()} />
          </View>
        )}
        <View style={styles.row}>
          <Text style={styles.heading}>소리 없이 학습</Text>
          <Switch
            accessibilityLabel="소리 없이 학습"
            value={profile.silentMode}
            onValueChange={(silentMode) => run(save({ silentMode }))}
            trackColor={{ true: colors.accent }}
          />
        </View>
        <Text style={styles.description}>소리를 듣지 않아도 풀 수 있게 영어 철자를 먼저 보여줘요.</Text>
        <Text style={styles.heading}>레벨</Text>
        <OptionList options={LEVELS} selected={profile.level} onSelect={(level) => run(save({ level }))} />
        <Text style={styles.heading}>학습 단어</Text>
        <Button label="학습 단어 목록" variant="secondary" onPress={() => router.push('/words')} />
        <Text style={styles.heading}>앱 정보</Text>
        <Button label="출처와 이용 조건" variant="secondary" onPress={() => router.push('/sources')} />
        <Button label="학습 기록 초기화" variant="text" onPress={confirmReset} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heading: { fontSize: 17, fontWeight: '700', color: colors.text, marginTop: 8 },
  description: { fontSize: 14, color: colors.muted },
  warning: { fontSize: 14, color: colors.error, textAlign: 'center' },
});
