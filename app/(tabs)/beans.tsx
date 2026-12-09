import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { ScreenScroll, Segmented, useCardStyle } from '@/components/form';
import { PhotoThumb } from '@/components/photo-strip';
import { ThemedText } from '@/components/themed-text';
import { getBeansWithStock, hasStockData, stockOf, type BeanWithStock } from '@/lib/db';
import { useTheme } from '@/hooks/use-theme';
import { formatNumber } from '@/lib/format';

export default function BeansScreen() {
  const cardStyle = useCardStyle();
  const theme = useTheme();
  const db = useSQLiteContext();
  const router = useRouter();
  const [view, setView] = useState<'active' | 'archived'>('active');
  const [beans, setBeans] = useState<BeanWithStock[]>([]);

  useFocusEffect(
    useCallback(() => {
      getBeansWithStock(db, view === 'archived').then(setBeans);
    }, [db, view]),
  );

  return (
    <ScreenScroll>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <ThemedText type="title">我的咖啡豆</ThemedText>
        <Pressable
          accessibilityLabel="新增豆子"
          onPress={() => router.push('/bean/new' as Href)}
          style={({ pressed }) => ({
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: theme.primary,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.75 : 1,
          })}
        >
          <ThemedText style={{ color: theme.onPrimary, fontSize: 24, lineHeight: 28 }}>＋</ThemedText>
        </Pressable>
      </View>
      <Segmented
        value={view}
        onChange={setView}
        options={[
          { label: '使用中', value: 'active' },
          { label: '已封存', value: 'archived' },
        ]}
      />

      {beans.length === 0 ? (
        <ThemedText>
          {view === 'active' ? '還沒有使用中的豆子。' : '沒有已封存的豆子。用完的豆子可以在詳情頁封存。'}
        </ThemedText>
      ) : null}

      {beans.map((bean) => {
        const stock = stockOf(bean);
        const repurchases = Math.max(bean.purchase_count - 1, 0);
        const chips = [bean.process, bean.roast_level].filter(Boolean) as string[];
        const ratio = bean.purchased_g > 0 ? Math.min(Math.max(stock / bean.purchased_g, 0), 1) : 0;
        const low = hasStockData(bean) && ratio < 0.15 && view === 'active';
        return (
          <Pressable
            key={bean.id}
            onPress={() => router.push(`/bean/${bean.id}` as Href)}
            style={({ pressed }) => [
              cardStyle,
              { flexDirection: 'row', alignItems: 'center', gap: 12 },
              pressed && { opacity: 0.7 },
            ]}
          >
            {bean.photo ? <PhotoThumb filename={bean.photo} size={64} /> : null}
            <View style={{ flex: 1, gap: 4 }}>
              <ThemedText type="subtitle">{bean.origin}</ThemedText>
              {bean.roaster ? <ThemedText type="caption">{bean.roaster}</ThemedText> : null}
              {chips.length > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                  {chips.map((t) => (
                    <View
                      key={t}
                      style={{
                        backgroundColor: theme.primarySoft,
                        borderRadius: 99,
                        paddingHorizontal: 9,
                        paddingVertical: 2,
                      }}
                    >
                      <ThemedText type="caption" style={{ color: theme.primary }}>
                        {t}
                      </ThemedText>
                    </View>
                  ))}
                </View>
              ) : null}
              {!hasStockData(bean) ? (
                <ThemedText type="caption" style={{ marginTop: 6 }}>尚未登錄購買</ThemedText>
              ) : (
                <View style={{ marginTop: 6, gap: 4 }}>
                  <View
                    style={{
                      height: 5,
                      borderRadius: 3,
                      backgroundColor: theme.primarySoft,
                      overflow: 'hidden',
                    }}
                  >
                    <View
                      style={{
                        height: '100%',
                        width: `${Math.round(ratio * 100)}%`,
                        backgroundColor: low ? theme.danger : theme.primary,
                      }}
                    />
                  </View>
                  <ThemedText type="caption" style={low ? { color: theme.danger } : undefined}>
                    庫存約 {formatNumber(stock)} g
                    {repurchases > 0 ? `　·　回購 ${repurchases} 次` : ''}
                    {bean.adjustment_count > 0 ? '　·　含手動校正' : ''}
                    {stock <= 0 && view === 'active' ? '　·　已用完，可封存' : low ? '　·　快用完了' : ''}
                  </ThemedText>
                </View>
              )}
            </View>
          </Pressable>
        );
      })}
    </ScreenScroll>
  );
}
