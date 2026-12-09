import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { ActionButton, ScreenScroll, useCardStyle } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { GEAR_GROUPS, getEquipmentCounts } from '@/lib/db';

export default function GearScreen() {
  const cardStyle = useCardStyle();
  const db = useSQLiteContext();
  const router = useRouter();
  const [counts, setCounts] = useState<Record<string, { active: number; total: number }>>({});

  useFocusEffect(
    useCallback(() => {
      getEquipmentCounts(db).then(setCounts);
    }, [db]),
  );

  // 每個大分類的件數（使用中）。「其他」只有真的有資料時才出現，平常畫面就是三顆按鈕
  const groups = GEAR_GROUPS.map((g) => {
    const cats: readonly string[] = g.categories;
    const active = cats.reduce((sum, c) => sum + (counts[c]?.active ?? 0), 0);
    const total = cats.reduce((sum, c) => sum + (counts[c]?.total ?? 0), 0);
    return { ...g, active, total };
  }).filter((g) => g.key !== 'other' || g.total > 0);

  return (
    <ScreenScroll>
      <ThemedText type="title">我的器材</ThemedText>

      {groups.map((g) => (
        <Pressable
          key={g.key}
          onPress={() => router.push(`/gear/list/${g.key}` as Href)}
          style={({ pressed }) => [
            cardStyle,
            { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 22 },
            pressed && { opacity: 0.7 },
          ]}
        >
          <ThemedText type="subtitle">{g.title}</ThemedText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <ThemedText style={{ opacity: 0.7 }}>{g.active} 件</ThemedText>
            <ThemedText style={{ opacity: 0.5 }}>›</ThemedText>
          </View>
        </Pressable>
      ))}

      <ActionButton title="新增器材" onPress={() => router.push('/gear/new' as Href)} />
      <ActionButton
        title="沖煮方式管理"
        variant="neutral"
        onPress={() => router.push('/gear/methods' as Href)}
      />
    </ScreenScroll>
  );
}
