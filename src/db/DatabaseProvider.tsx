import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '../ui/Button';
import { getDatabase } from './database';
import type { Db } from './types';

const DatabaseContext = createContext<Db | null>(null);

/** DB가 준비된 뒤에만 화면을 그린다. 그래서 화면에서는 DB가 항상 있다고 봐도 된다. */
export function DatabaseProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<Db | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    getDatabase().then(setDb, setError);
  }, [attempt]);

  if (db) return <DatabaseContext.Provider value={db}>{children}</DatabaseContext.Provider>;
  if (!error) return null;

  const retry = () => {
    setError(null);
    setAttempt((count) => count + 1);
  };
  return (
    <View style={styles.error}>
      <Text>학습 데이터를 열지 못했어요.</Text>
      <Text>{error.message}</Text>
      <Button label="다시 시도" onPress={retry} />
    </View>
  );
}

export function useDatabase(): Db {
  const db = useContext(DatabaseContext);
  if (!db) throw new Error('DatabaseProvider 안에서만 쓸 수 있음');
  return db;
}

const styles = StyleSheet.create({
  error: { flex: 1, padding: 24, gap: 12, justifyContent: 'center' },
});
