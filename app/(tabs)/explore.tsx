import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useCardStyle } from '@/components/form';
import { useTheme } from '@/hooks/use-theme';
import { ThemedText } from '@/components/themed-text';
import { FLAVOR_FIELDS, getBrewLogs, type BrewLogDetail } from '@/lib/db';
import { formatNumber, formatStars, formatTime } from '@/lib/format';

export default function HistoryScreen() {
  const cardStyle = useCardStyle();
  const theme = useTheme();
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
        ListEmptyComponent={<ThemedText type="caption">還沒有紀錄，到「記錄」分頁沖第一杯吧。</ThemedText>}
        renderItem={({ item }) => {
          const flavors = FLAVOR_FIELDS.filter((f) => item[f.key] !== null)
            .map((f) => `${f.label} ${item[f.key]}`)
            .join('　');
          const gear = [item.method_name, item.equipment_name, item.grinder_name]
            .filter(Boolean)
            .join('・');
          const chips = [
            `粉 ${formatNumber(item.dose_weight)} g`,
            `水 ${formatNumber(item.water_weight)} g`,
            `1:${formatNumber(item.ratio)}`,
            item.water_temp !== null ? `${item.water_temp}°C` : '',
            item.grind_setting ? `研磨 ${item.grind_setting}` : '',
          ].filter(Boolean);
          return (
            <Pressable
              onPress={() => router.push(`/brew/${item.id}` as Href)}
              style={({ pressed }) => [cardStyle, { gap: 6 }, pressed && { opacity: 0.7 }]}
            >
              <View style={styles.titleRow}>
                <ThemedText type="subtitle" style={{ flex: 1 }} numberOfLines={1}>
                  {item.bean_origin}
                </ThemedText>
                {item.rating !== null ? (
                  <ThemedText style={{ color: theme.primary, letterSpacing: 1 }}>
                    {formatStars(item.rating)}
                  </ThemedText>
                ) : null}
              </View>
              {item.bean_roaster || gear ? (
                <ThemedText type="caption" numberOfLines={2}>
                  {[item.bean_roaster, gear].filter(Boolean).join('　·　')}
                </ThemedText>
              ) : null}
              <View style={styles.chips}>
                {chips.map((t) => (
                  <View key={t} style={[styles.chip, { backgroundColor: theme.primarySoft }]}>
                    <ThemedText type="caption" style={{ color: theme.primary }}>
                      {t}
                    </ThemedText>
                  </View>
                ))}
              </View>
              {flavors ? <ThemedText type="caption">{flavors}</ThemedText> : null}
              <ThemedText type="caption" style={styles.time}>
                {formatTime(item.created_at)}
              </ThemedText>
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: { padding: 16, paddingBottom: 32, gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  chip: { borderRadius: 99, paddingHorizontal: 9, paddingVertical: 2 },
  time: { alignSelf: 'flex-end', opacity: 0.8 },
});
