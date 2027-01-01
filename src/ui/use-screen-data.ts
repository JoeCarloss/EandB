import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

/**
 * 화면에 들어올 때와 앱이 다시 앞으로 나올 때 데이터를 읽는다.
 * 앱을 켜 둔 채 날짜가 바뀌면 복습 개수와 스트릭이 달라지기 때문이다.
 * load는 useCallback으로 고정해서 넘긴다.
 */
export function useScreenData<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<Error | null>(null);

  const reload = useCallback(() => {
    load().then((loaded) => {
      setData(loaded);
      setError(null);
    }, setError);
  }, [load]);

  useFocusEffect(reload);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') reload();
    });
    return () => subscription.remove();
  }, [reload]);

  return { data, error, reload };
}
