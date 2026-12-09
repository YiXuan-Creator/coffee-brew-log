import { Stack, useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import ReorderableList, {
  reorderItems,
  useReorderableDrag,
  type ReorderableListReorderEvent,
} from 'react-native-reorderable-list';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionButton, Segmented, useCardStyle } from '@/components/form';
import { PhotoThumb } from '@/components/photo-strip';
import { ThemedText } from '@/components/themed-text';
import {
  EQUIPMENT_CATEGORIES,
  GEAR_GROUPS,
  getEquipmentCoverPhotos,
  getEquipmentList,
  saveEquipmentOrder,
  type Equipment,
} from '@/lib/db';
import { formatNumber } from '@/lib/format';

const categoryLabel = (value: string) =>
  EQUIPMENT_CATEGORIES.find((c) => c.value === value)?.label ?? value;

// 清單裡的一張卡片：點一下進編輯，長按就開始拖曳
function GearCard({
  item,
  cover,
  showCategory,
  onPress,
}: {
  item: Equipment;
  cover: string | undefined;
  showCategory: boolean;
  onPress: () => void;
}) {
  const cardStyle = useCardStyle();
  const drag = useReorderableDrag();
  const subtitle = [
    showCategory ? categoryLabel(item.category) : null,
    item.is_consumable ? '耗材' : null,
    item.brand,
  ]
    .filter(Boolean)
    .join('・');

  return (
    <Pressable
      onPress={onPress}
      onLongPress={drag}
      delayLongPress={250}
      style={({ pressed }) => [
        cardStyle,
        { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
        pressed && { opacity: 0.7 },
      ]}
    >
      {cover ? <PhotoThumb filename={cover} size={64} /> : null}
      <View style={{ flex: 1, gap: 4 }}>
        <ThemedText type="defaultSemiBold">{item.name}</ThemedText>
        {subtitle !== '' ? <ThemedText>{subtitle}</ThemedText> : null}
        {item.price !== null ? (
          <ThemedText style={{ opacity: 0.7 }}>${formatNumber(item.price)}</ThemedText>
        ) : null}
      </View>
    </Pressable>
  );
}

export default function GearListScreen() {
  const { group: groupKey } = useLocalSearchParams<{ group: string }>();
  const group = GEAR_GROUPS.find((g) => g.key === groupKey);
  const db = useSQLiteContext();
  const router = useRouter();
  const [view, setView] = useState<'active' | 'archived'>('active');
  const [items, setItems] = useState<Equipment[]>([]);
  const [covers, setCovers] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    const all = await getEquipmentList(db, view === 'archived');
    const cats: readonly string[] = group?.categories ?? [];
    setItems(all.filter((e) => cats.includes(e.category)));
    setCovers(await getEquipmentCoverPhotos(db));
  }, [db, view, group]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // 放開手指後：先更新畫面，再把新順序存進資料庫
  async function handleReorder({ from, to }: ReorderableListReorderEvent) {
    const next = reorderItems(items, from, to);
    setItems(next);
    await saveEquipmentOrder(db, next.map((e) => e.id));
  }

  if (!group) {
    return (
      <SafeAreaView style={{ flex: 1, padding: 16 }} edges={['top']}>
        <Stack.Screen options={{ title: '器材' }} />
        <ThemedText>找不到這個分類。</ThemedText>
      </SafeAreaView>
    );
  }

  const showCategory = group.categories.length > 1;

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <Stack.Screen options={{ title: group.title }} />
      <ReorderableList
        data={items}
        keyExtractor={(e) => String(e.id)}
        onReorder={handleReorder}
        contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 12 }}>
            <ActionButton
              title={`新增${group.title}`}
              onPress={() => router.push(`/gear/new?category=${group.categories[0]}` as Href)}
            />
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { label: '使用中', value: 'active' },
                { label: '已封存', value: 'archived' },
              ]}
            />
            {items.length > 1 ? (
              <ThemedText style={{ opacity: 0.6 }}>長按卡片，拖曳就能調整順序。</ThemedText>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <ThemedText>{view === 'active' ? '這個分類還沒有器材。' : '沒有已封存的器材。'}</ThemedText>
        }
        renderItem={({ item }) => (
          <GearCard
            item={item}
            cover={covers[item.id]}
            showCategory={showCategory}
            onPress={() => router.push(`/gear/${item.id}` as Href)}
          />
        )}
      />
    </SafeAreaView>
  );
}
