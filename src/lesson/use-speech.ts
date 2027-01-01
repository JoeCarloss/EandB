import * as Speech from 'expo-speech';
import { useCallback, useEffect, useState } from 'react';

/** 기기 내장 TTS로 영어를 읽는다. 화면이 바뀌면 멈춘다. */
export function useSpeech() {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    return () => {
      void Speech.stop();
    };
  }, []);

  const speak = useCallback((text: string) => {
    void Speech.stop();
    Speech.speak(text, { language: 'en-US', onError: () => setFailed(true) });
  }, []);

  return { speak, failed };
}
