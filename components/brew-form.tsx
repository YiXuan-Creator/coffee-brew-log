import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';

import { ActionButton, Field, OptionPicker, RatingInput, Section, useFormColors } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import {
  FLAVOR_FIELDS,
  addBrewLog,
  getActiveBeans,
  getBean,
  getEquipment,
  getEquipmentList,
  getMethods,
  hasStockData,
  updateBrewLog,
  type BeanWithStock,
  type BrewInput,
  type BrewLogDetail,
  type BrewMethod,
  type Equipment,
  stockOf,
  type FlavorKey,
} from '@/lib/db';
import { formatNumber, parseOptionalNumber } from '@/lib/format';

type FlavorState = Record<FlavorKey, number | null>;
const EMPTY_FLAVOR: FlavorState = {
  acidity: null,
  sweetness: null,
  bitterness: null,
  body: null,
  aftertaste: null,
};

// 沖煮記錄表單。「新增」和「編輯」共用：有傳 initial 就是編輯，沒傳就是新增。
export function BrewForm({
  initial,
  onSaved,
}: {
  initial?: BrewLogDetail;
  onSaved?: () => void;
}) {
  const db = useSQLiteContext();
  const router = useRouter();
  const c = useFormColors();
  const editing = initial !== undefined;

  // ---- 下拉選單的資料 ----
  const [beans, setBeans] = useState<BeanWithStock[]>([]);
  const [methods, setMethods] = useState<BrewMethod[]>([]);
  const [drippers, setDrippers] = useState<Equipment[]>([]);
  const [grinders, setGrinders] = useState<Equipment[]>([]);

  // ---- 表單欄位 ----
  const [beanId, setBeanId] = useState<number | null>(initial?.bean_id ?? null);
  const [methodId, setMethodId] = useState<number | null>(initial?.method_id ?? null);
  const [equipmentId, setEquipmentId] = useState<number | null>(initial?.equipment_id ?? null);
  const [grinderId, setGrinderId] = useState<number | null>(initial?.grinder_id ?? null);
  const [doseWeight, setDoseWeight] = useState(initial ? String(initial.dose_weight) : '');
  const [ratio, setRatio] = useState<number>(initial?.ratio ?? 15);
  const [waterTemp, setWaterTemp] = useState(
    initial?.water_temp != null ? String(initial.water_temp) : '',
  );
  const [grindSetting, setGrindSetting] = useState(initial?.grind_setting ?? '');
  const [rating, setRating] = useState<number | null>(initial?.rating ?? null);
  const [flavor, setFlavor] = useState<FlavorState>(
    initial
      ? {
          acidity: initial.acidity,
          sweetness: initial.sweetness,
          bitterness: initial.bitterness,
          body: initial.body,
          aftertaste: initial.aftertaste,
        }
      : EMPTY_FLAVOR,
  );
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [ready, setReady] = useState(false); // 選項第一次讀完前先不畫畫面，避免閃一下「沒有豆子」

  // 每次畫面「被切回來」都重新讀選項（可能剛在別的分頁新增了豆子或器具）。
  const loadOptions = useCallback(async () => {
    const [b, m, equipment] = await Promise.all([
      getActiveBeans(db),
      getMethods(db),
      getEquipmentList(db, false),
    ]);
    // 編輯舊紀錄時，那支豆子／器具可能已經封存，但下拉選單裡還是要看得到它
    let beanList = b;
    if (initial && !b.some((x) => x.id === initial.bean_id)) {
      const archived = await getBean(db, initial.bean_id);
      beanList = archived ? [archived, ...b] : b;
    }
    const equipmentList = [...equipment];
    for (const id of [initial?.equipment_id, initial?.grinder_id]) {
      if (id != null && !equipmentList.some((e) => e.id === id)) {
        const e = await getEquipment(db, id);
        if (e) equipmentList.push(e);
      }
    }
    setBeans(beanList);
    setMethods(m);
    setDrippers(equipmentList.filter((e) => e.category === 'dripper' || e.id === initial?.equipment_id));
    setGrinders(equipmentList.filter((e) => e.category === 'grinder' || e.id === initial?.grinder_id));
    // 目前選的豆子不在清單裡（例如剛被封存）就退回第一支
    setBeanId((cur) => (cur !== null && beanList.some((x) => x.id === cur) ? cur : beanList[0]?.id ?? null));
    setReady(true);
  }, [db, initial]);

  useFocusEffect(
    useCallback(() => {
      loadOptions();
    }, [loadOptions]),
  );

  const selectedBean = beans.find((b) => b.id === beanId);
  const stock = selectedBean ? stockOf(selectedBean) : null;

  const doseNumber = Number(doseWeight);
  const waterWeight = doseNumber > 0 ? Math.round(doseNumber * ratio * 10) / 10 : 0;

  // 粉水比選項：1:10 ~ 1:20，另外確保編輯舊紀錄時它原本的比例（例如 15.5）也在清單裡
  const ratioValues = Array.from({ length: 11 }, (_, i) => 10 + i);
  if (!ratioValues.includes(ratio)) ratioValues.push(ratio);
  ratioValues.sort((a, b) => a - b);

  async function handleSubmit() {
    if (beanId === null) {
      Alert.alert('還沒有豆子', '請先到「豆子」分頁新增一支豆子');
      return;
    }
    if (!(doseNumber > 0)) {
      Alert.alert('粉重未填', '請輸入大於 0 的粉重');
      return;
    }
    const temp = parseOptionalNumber(waterTemp);
    if (temp !== null && (Number.isNaN(temp) || temp < 0 || temp > 100)) {
      Alert.alert('水溫不正確', '水溫請輸入 0～100 之間的數字，或留空');
      return;
    }

    const input: BrewInput = {
      beanId,
      methodId,
      equipmentId,
      grinderId,
      doseWeight: doseNumber,
      ratio,
      waterWeight,
      waterTemp: temp,
      grindSetting,
      rating,
      flavor,
      notes,
    };

    if (editing) {
      await updateBrewLog(db, initial.id, input);
      onSaved?.();
      return;
    }

    await addBrewLog(db, input);
    // 連續沖煮時，豆子／器具／比例通常不變，所以只清掉「這一杯專屬」的欄位
    setDoseWeight('');
    setRating(null);
    setFlavor(EMPTY_FLAVOR);
    setNotes('');
    await loadOptions(); // 重新讀豆子，庫存數字才會更新
    Alert.alert('已儲存', '這杯沖煮紀錄已存進手機，可以到「歷史」查看');
    onSaved?.();
  }

  if (!ready) return null;

  if (beans.length === 0) {
    return (
      <View style={{ gap: 12 }}>
        <ThemedText>還沒有可用的豆子。先新增一支豆子，才能記錄沖煮。</ThemedText>
        <ActionButton title="去新增豆子" onPress={() => router.push('/bean/new' as Href)} />
      </View>
    );
  }

  return (
    <View style={{ gap: 14 }}>
      <Section title="這杯咖啡">
        <OptionPicker
          label="豆子"
          value={beanId}
          onChange={setBeanId}
          options={beans.map((b) => ({
            label: b.roaster ? `${b.origin}（${b.roaster}）` : b.origin,
            value: b.id,
          }))}
        />
        {selectedBean ? (
          <ThemedText type="caption">
            {!hasStockData(selectedBean)
              ? '這支豆子還沒有登錄購買或校正，沒有庫存資料'
              : `庫存約 ${formatNumber(stock ?? 0)} g${
                  stock !== null && doseNumber > stock && !editing ? '（這杯的粉重超過庫存）' : ''
                }`}
          </ThemedText>
        ) : null}
      </Section>

      <Section title="沖煮設定">
        <OptionPicker
          label="沖煮方式"
          value={methodId}
          onChange={setMethodId}
          noneLabel="（不選）"
          options={methods.map((m) => ({ label: m.name, value: m.id }))}
        />
        <OptionPicker
          label="濾杯／沖煮器具"
          value={equipmentId}
          onChange={setEquipmentId}
          noneLabel="（不選）"
          options={drippers.map((e) => ({ label: e.name, value: e.id }))}
        />
        <OptionPicker
          label="磨豆機"
          value={grinderId}
          onChange={setGrinderId}
          noneLabel="（不選）"
          options={grinders.map((e) => ({ label: e.name, value: e.id }))}
        />
        {drippers.length === 0 && grinders.length === 0 ? (
          <ThemedText type="caption">想選器具的話，先到「器具」分頁新增濾杯或磨豆機。</ThemedText>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Field
              label="水溫 (°C)"
              value={waterTemp}
              onChangeText={setWaterTemp}
              placeholder="例如 92"
              keyboardType="decimal-pad"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Field
              label="研磨設定"
              value={grindSetting}
              onChangeText={setGrindSetting}
              placeholder="例如 24 格"
            />
          </View>
        </View>
      </Section>

      <Section title="粉與水">
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Field
              label="粉重 (g)"
              value={doseWeight}
              onChangeText={setDoseWeight}
              placeholder="例如 15"
              keyboardType="decimal-pad"
            />
          </View>
          <View style={{ flex: 1 }}>
            <OptionPicker
              label="粉水比"
              value={ratio}
              onChange={(v) => setRatio(v ?? 15)}
              options={ratioValues.map((r) => ({ label: `1:${r}`, value: r }))}
            />
          </View>
        </View>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            backgroundColor: c.soft,
            borderRadius: 10,
            paddingHorizontal: 12,
            paddingVertical: 10,
          }}
        >
          <ThemedText type="caption">水重</ThemedText>
          <ThemedText style={{ fontSize: 24, lineHeight: 32, fontWeight: '700', color: c.tint }}>
            {formatNumber(waterWeight)} g
          </ThemedText>
        </View>
      </Section>

      <Section title="風味評分">
        <RatingInput label="總評" value={rating} onChange={setRating} />
        {FLAVOR_FIELDS.map((f) => (
          <RatingInput
            key={f.key}
            label={f.label}
            value={flavor[f.key]}
            onChange={(v) => setFlavor((cur) => ({ ...cur, [f.key]: v }))}
          />
        ))}
      </Section>

      <Section title="備註">
        <Field
          value={notes}
          onChangeText={setNotes}
          placeholder="味道、手法、心得…（可留空）"
          multiline
          style={{ minHeight: 80, textAlignVertical: 'top' }}
        />
      </Section>

      <ActionButton title={editing ? '儲存修改' : '送出沖煮紀錄'} onPress={handleSubmit} />
    </View>
  );
}
