import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { ActionButton, ScreenScroll, Segmented, cardStyle } from '@/components/form';
import { PhotoThumb } from '@/components/photo-strip';
import { ThemedText } from '@/components/themed-text';
import { getBeansWithStock, hasStockData, stockOf, type BeanWithStock } from '@/lib/db';
import { formatNumber } from '@/lib/format';

export default function BeansScreen() {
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
      <ThemedText type="title">我的咖啡豆</ThemedText>
      <ActionButton title="新增豆子" onPress={() => router.push('/bean/new' as Href)} />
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
            {bean.roaster ? <ThemedText>{bean.roaster}</ThemedText> : null}
            <ThemedText style={{ opacity: 0.7 }}>
              {[bean.process, bean.roast_level].filter(Boolean).join('・')}
            </ThemedText>
            {!hasStockData(bean) ? (
              <ThemedText style={{ opacity: 0.7 }}>尚未登錄購買</ThemedText>
            ) : (
              <ThemedText>
                庫存約 {formatNumber(stock)} g
                {bean.purchase_count > 0 || bean.adjustment_count > 0
                  ? `（${[
                      bean.purchase_count > 0 ? `累計購買 ${formatNumber(bean.purchased_g)} g` : '',
                      repurchases > 0 ? `回購 ${repurchases} 次` : '',
                      bean.adjustment_count > 0 ? '含手動校正' : '',
                    ]
                      .filter(Boolean)
                      .join('，')}）`
                  : ''}
                {stock <= 0 && view === 'active' ? '　已用完，可封存' : ''}
              </ThemedText>
            )}
            </View>
          </Pressable>
        );
      })}
    </ScreenScroll>
  );
}
