import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { useDatabase } from '../src/db/DatabaseProvider';
import { GOALS, LEVELS, saveProfile, type Goal, type Level } from '../src/db/profile';
import { DEFAULT_REMINDER_TIME, type ReminderTime } from '../src/domain/reminder-time';
import { PageFrame } from '../src/lesson/components';
import { enableReminder } from '../src/notifications/reminder';
import { Button } from '../src/ui/Button';
import { ErrorView } from '../src/ui/ErrorView';
import { OptionList } from '../src/ui/OptionList';
import { Screen } from '../src/ui/Screen';
import { colors } from '../src/ui/theme';
import { TimeStepper } from '../src/ui/TimeStepper';

/** S1 온보딩. 목표, 레벨, 알림 시간을 고르면 바로 시작한다. */
export default function OnboardingScreen() {
  const db = useDatabase();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [goal, setGoal] = useState<Goal | null>(null);
  const [level, setLevel] = useState<Level | null>(null);
  const [time, setTime] = useState(DEFAULT_REMINDER_TIME);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const finish = async (requested: ReminderTime | null) => {
    if (!goal || !level) return;
    setSaving(true);
    try {
      // 권한을 거부해도 시작할 수 있다. 알림은 꺼진 상태로 저장하고 설정에서 다시 켤 수 있다.
      const allowed = requested !== null && (await enableReminder(requested));
      await saveProfile(db, { goal, level, reminderTime: allowed ? requested : null, silentMode: false }, new Date());
      router.replace('/');
    } catch (cause) {
      setError(cause as Error);
      setSaving(false);
    }
  };

  if (error) {
    return (
      <Screen>
        <ErrorView title="저장하지 못했어요." error={error} actionLabel="돌아가기" onAction={() => setError(null)} />
      </Screen>
    );
  }

  const next = () => setStep(step + 1);
  const back = step > 0 ? () => setStep(step - 1) : undefined;
  return (
    <Screen title={`${step + 1} / 3`} onBack={back}>
      {step === 0 && (
        <PageFrame footer={<Button label="다음" disabled={!goal} onPress={next} />}>
          <Text style={styles.question}>{'왜 영어 성경을\n공부하나요?'}</Text>
          <OptionList options={GOALS} selected={goal} onSelect={setGoal} />
        </PageFrame>
      )}
      {step === 1 && (
        <PageFrame footer={<Button label="다음" disabled={!level} onPress={next} />}>
          <Text style={styles.question}>내 영어 수준은?</Text>
          <OptionList options={LEVELS} selected={level} onSelect={setLevel} />
        </PageFrame>
      )}
      {step === 2 && (
        <PageFrame
          footer={
            <>
              <Button label="시작하기" disabled={saving} onPress={() => void finish(time)} />
              <Button label="나중에 할게요" variant="text" disabled={saving} onPress={() => void finish(null)} />
            </>
          }
        >
          <Text style={styles.question}>언제 알려 드릴까요?</Text>
          <TimeStepper time={time} onChange={setTime} />
        </PageFrame>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  question: { fontSize: 24, lineHeight: 34, fontWeight: '700', color: colors.text, marginBottom: 8 },
});
