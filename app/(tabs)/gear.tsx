import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { ActionButton, Field, ScreenScroll, Segmented, cardStyle } from '@/components/form';
import { PhotoThumb } from '@/components/photo-strip';
import { ThemedText } from '@/components/themed-text';
import {
  EQUIPMENT_CATEGORIES,
  addMethod,
  countBrewLogsForMethod,
  deleteMethod,
  getEquipmentCoverPhotos,
  getEquipmentList,
  getMethods,
  type BrewMethod,
  type Equipment,
} from '@/lib/db';
import { formatNumber } from '@/lib/format';

const categoryLabel = (value: string) =>
  EQUIPMENT_CATEGORIES.find((c) => c.value === value)?.label ?? value;

export default function GearScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const [view, setView] = useState<'active' | 'archived'>('active');
  const [items, setItems] = useState<Equipment[]>([]);
  const [methods, setMethods] = useState<BrewMethod[]>([]);
  const [covers, setCovers] = useState<Record<number, string>>({});
  const [newMethod, setNewMethod] = useState('');

  const load = useCallback(async () => {
    setItems(await getEquipmentList(db, view === 'archived'));
    setMethods(await getMethods(db));
    setCovers(await getEquipmentCoverPhotos(db));
  }, [db, view]);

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
      <ThemedText type="title">我的器具</ThemedText>
      <ActionButton title="新增器具" onPress={() => router.push('/gear/new' as Href)} />
      <Segmented
        value={view}
        onChange={setView}
        options={[
          { label: '使用中', value: 'active' },
          { label: '已封存', value: 'archived' },
        ]}
      />

      {items.length === 0 ? (
        <ThemedText>{view === 'active' ? '還沒有器具。' : '沒有已封存的器具。'}</ThemedText>
      ) : null}

      {items.map((e) => (
        <Pressable
          key={e.id}
          onPress={() => router.push(`/gear/${e.id}` as Href)}
          style={({ pressed }) => [
            cardStyle,
            { flexDirection: 'row', alignItems: 'center', gap: 12 },
            pressed && { opacity: 0.7 },
          ]}
        >
          {covers[e.id] ? <PhotoThumb filename={covers[e.id]} size={64} /> : null}
          <View style={{ flex: 1, gap: 4 }}>
            <ThemedText type="subtitle">{e.name}</ThemedText>
            <ThemedText>
              {categoryLabel(e.category)}
              {e.is_consumable ? '・耗材' : ''}
              {e.brand ? `・${e.brand}` : ''}
            </ThemedText>
            {e.price !== null ? (
              <ThemedText style={{ opacity: 0.7 }}>${formatNumber(e.price)}</ThemedText>
            ) : null}
          </View>
        </Pressable>
      ))}

      <ThemedText type="title">沖煮方式</ThemedText>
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
