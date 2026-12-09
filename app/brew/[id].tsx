import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { BrewForm } from '@/components/brew-form';
import { ActionButton, ScreenScroll } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { deleteBrewLog, getBrewLog, type BrewLogDetail } from '@/lib/db';
import { formatTime } from '@/lib/format';

export default function EditBrewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const router = useRouter();
  const [log, setLog] = useState<BrewLogDetail | null | undefined>(undefined); // undefined = 讀取中

  useEffect(() => {
    getBrewLog(db, Number(id)).then((row) => setLog(row ?? null));
  }, [db, id]);

  function confirmDelete() {
    Alert.alert('刪除這筆紀錄？', '刪除後無法復原。', [
      { text: '取消', style: 'cancel' },
      {
        text: '刪除',
        style: 'destructive',
        onPress: async () => {
          await deleteBrewLog(db, Number(id));
          router.back();
        },
      },
    ]);
  }

  return (
    <ScreenScroll edges={[]}>
      <Stack.Screen options={{ title: '沖煮紀錄' }} />
      {log === undefined ? null : log === null ? (
        <ThemedText>找不到這筆紀錄（可能已被刪除）。</ThemedText>
      ) : (
        <>
          <ThemedText style={{ opacity: 0.6 }}>記錄時間：{formatTime(log.created_at)}</ThemedText>
          <BrewForm initial={log} onSaved={() => router.back()} />
          <ActionButton title="刪除這筆紀錄" variant="danger" onPress={confirmDelete} />
        </>
      )}
    </ScreenScroll>
  );
}
