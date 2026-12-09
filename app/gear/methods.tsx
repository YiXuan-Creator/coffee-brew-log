import { Stack, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';

import { ActionButton, Field, ScreenScroll } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import {
  addMethod,
  countBrewLogsForMethod,
  deleteMethod,
  getMethods,
  type BrewMethod,
} from '@/lib/db';

export default function MethodsScreen() {
  const db = useSQLiteContext();
  const [methods, setMethods] = useState<BrewMethod[]>([]);
  const [newMethod, setNewMethod] = useState('');

  const load = useCallback(async () => {
    setMethods(await getMethods(db));
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function handleAddMethod() {
    if (newMethod.trim() === '') return;
    await addMethod(db, newMethod);
    setNewMethod('');
    await load();
  }

  async function handleDeleteMethod(m: BrewMethod) {
    const n = await countBrewLogsForMethod(db, m.id);
    if (n > 0) {
      Alert.alert('無法刪除', `「${m.name}」已被 ${n} 筆沖煮紀錄使用。`);
      return;
    }
    Alert.alert(`刪除沖煮方式「${m.name}」？`, undefined, [
      { text: '取消', style: 'cancel' },
      {
        text: '刪除',
        style: 'destructive',
        onPress: async () => {
          await deleteMethod(db, m.id);
          await load();
        },
      },
    ]);
  }

  return (
    <ScreenScroll>
      <Stack.Screen options={{ title: '沖煮方式' }} />
      <ThemedText style={{ opacity: 0.7 }}>這份清單就是「記錄」頁的沖煮方式下拉選單。</ThemedText>
      {methods.map((m) => (
        <View
          key={m.id}
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <ThemedText>{m.name}</ThemedText>
          <ActionButton title="刪除" variant="neutral" onPress={() => handleDeleteMethod(m)} />
        </View>
      ))}
      <Field placeholder="新增沖煮方式，例如 愛樂壓" value={newMethod} onChangeText={setNewMethod} />
      <ActionButton title="加入" onPress={handleAddMethod} />
    </ScreenScroll>
  );
}
