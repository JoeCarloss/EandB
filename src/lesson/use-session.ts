import { useCallback, useEffect, useRef } from 'react';
import { Alert, BackHandler } from 'react-native';

/** 저장을 한 줄로 세운다. 연결 하나에서 트랜잭션이 겹치면 안 되기 때문이다. */
export function useWriteQueue(onError: (error: Error) => void) {
  const queue = useRef<Promise<void>>(Promise.resolve());
  return useCallback(
    (task: () => Promise<void>) => {
      queue.current = queue.current.then(task);
      queue.current.catch(onError);
    },
    [onError],
  );
}

/** 나가기 전에 확인한다. Android의 뒤로 가기도 같은 확인을 거친다. */
export function useExitConfirm({
  title,
  message,
  needsConfirm,
  onExit,
}: {
  title: string;
  message: string;
  needsConfirm: boolean;
  onExit: () => void;
}) {
  const requestExit = useCallback(() => {
    if (!needsConfirm) {
      onExit();
      return;
    }
    Alert.alert(
      title,
      message,
      [
        { text: '계속하기', style: 'cancel' },
        { text: '그만하기', style: 'destructive', onPress: onExit },
      ],
      { cancelable: true }, // Android에서 창 밖이나 뒤로 가기를 누르면 계속한다
    );
  }, [title, message, needsConfirm, onExit]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      requestExit();
      return true;
    });
    return () => subscription.remove();
  }, [requestExit]);

  return requestExit;
}
