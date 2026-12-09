import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useCardStyle } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { FLAVOR_FIELDS, getBrewLogs, type BrewLogDetail } from '@/lib/db';
import { formatNumber, formatStars, formatTime } from '@/lib/format';

export default function HistoryScreen() {
  const cardStyle = useCardStyle();
  const db = useSQLiteContext();
  const router = useRouter();
  const [logs, setLogs] = useState<BrewLogDetail[]>([]);

  // 每次「切到這個分頁」都重新讀資料。
  // 用 useEffect 的話只會在第一次載入時讀一次，
  // 在別的分頁新增或修改後切過來就看不到更新。
  useFocusEffect(
    useCallback(() => {
      getBrewLogs(db).then(setLogs);
    }, [db]),
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <FlatList
        data={logs}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.container}
        ListHeaderComponent={<ThemedText type="title">沖煮紀錄</ThemedText>}
        ListEmptyComponent={<ThemedText>還沒有紀錄，到「記錄」分頁沖第一杯吧。</ThemedText>}
        renderItem={({ item }) => {
          const flavors = FLAVOR_FIELDS.filter((f) => item[f.key] !== null)
            .map((f) => `${f.label}${item[f.key]}`)
            .join('　');
          const gear = [item.method_name, item.equipment_name, item.grinder_name]
            .filter(Boolean)
            .join('・');
          return (
            <Pressable
              onPress={() => router.push(`/brew/${item.id}` as Href)}
              style={({ pressed }) => [cardStyle, pressed && { opacity: 0.7 }]}
            >
              <ThemedText type="subtitle">
                {item.bean_origin}
                {item.bean_roaster ? `・${item.bean_roaster}` : ''}
              </ThemedText>
              {gear ? <ThemedText>{gear}</ThemedText> : null}
              <ThemedText>
                粉 {formatNumber(item.dose_weight)} g ／ 水 {formatNumber(item.water_weight)} g（1:
                {formatNumber(item.ratio)}）
              </ThemedText>
              <ThemedText>
                {item.water_temp !== null ? `水溫 ${item.water_temp}°C　` : ''}
                {item.grind_setting ? `研磨 ${item.grind_setting}　` : ''}
                {item.rating !== null ? `總評 ${formatStars(item.rating)}` : ''}
              </ThemedText>
              {flavors ? <ThemedText>{flavors}</ThemedText> : null}
              <ThemedText style={styles.time}>{formatTime(item.created_at)}</ThemedText>
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: { padding: 16, gap: 12 },
  time: { opacity: 0.6, fontSize: 13 },
});
