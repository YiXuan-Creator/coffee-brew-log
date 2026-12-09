import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';

import { ActionButton, Field, OptionPicker, ScreenScroll, cardStyle } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { clearApiKey, getApiKey, saveApiKey, scanBeanBag } from '@/lib/bean-scan';
import {
  addBean,
  addPurchase,
  countBrewLogsForBean,
  deleteAdjustment,
  deleteBean,
  deletePurchase,
  getAdjustments,
  getBean,
  getPurchases,
  setBeanArchived,
  setRemainingStock,
  stockOf,
  updateBean,
  type BeanPurchase,
  type BeanWithStock,
  type StockAdjustment,
  type PurchaseInput,
} from '@/lib/db';
import {
  ROAST_LEVELS,
  formatNumber,
  formatTime,
  isValidDateString,
  parseOptionalNumber,
  todayString,
} from '@/lib/format';
import { deletePhotoFile, photoUri, pickPhoto, type PhotoSource } from '@/lib/photos';

// 驗證購買欄位。有問題就跳提醒並回傳 null，沒問題回傳可以直接存的資料。
function readPurchase(f: {
  date: string;
  weight: string;
  price: string;
  shop: string;
  roastDate: string;
}): PurchaseInput | null {
  const weight = Number(f.weight);
  if (!(weight > 0)) {
    Alert.alert('重量不正確', '請輸入大於 0 的購買重量 (g)');
    return null;
  }
  if (!isValidDateString(f.date)) {
    Alert.alert('購買日期不正確', '請用 YYYY-MM-DD 格式，例如 2026-12-08');
    return null;
  }
  const roastDate = f.roastDate.trim();
  if (roastDate !== '' && !isValidDateString(roastDate)) {
    Alert.alert('烘焙日期不正確', '請用 YYYY-MM-DD 格式，或留空');
    return null;
  }
  const price = parseOptionalNumber(f.price);
  if (price !== null && (Number.isNaN(price) || price < 0)) {
    Alert.alert('價格不正確', '請輸入數字，或留空');
    return null;
  }
  return { purchasedAt: f.date, weightG: weight, price, shop: f.shop, roastDate };
}

// 新增購買的欄位群組（「新增豆子時的首次購買」和「回購」共用）
function PurchaseFields({
  value,
  onChange,
}: {
  value: { date: string; weight: string; price: string; shop: string; roastDate: string };
  onChange: (v: {
    date: string;
    weight: string;
    price: string;
    shop: string;
    roastDate: string;
  }) => void;
}) {
  return (
    <View style={{ gap: 12 }}>
      <Field
        label="重量 (g)"
        value={value.weight}
        onChangeText={(t) => onChange({ ...value, weight: t })}
        placeholder="例如 200"
        keyboardType="decimal-pad"
      />
      <Field
        label="購買日期"
        value={value.date}
        onChangeText={(t) => onChange({ ...value, date: t })}
        placeholder="YYYY-MM-DD"
      />
      <Field
        label="價格（可留空）"
        value={value.price}
        onChangeText={(t) => onChange({ ...value, price: t })}
        keyboardType="decimal-pad"
      />
      <Field
        label="購買店家（可留空）"
        value={value.shop}
        onChangeText={(t) => onChange({ ...value, shop: t })}
      />
      <Field
        label="烘焙日期（可留空）"
        value={value.roastDate}
        onChangeText={(t) => onChange({ ...value, roastDate: t })}
        placeholder="YYYY-MM-DD"
      />
    </View>
  );
}

const emptyPurchase = () => ({ date: todayString(), weight: '', price: '', shop: '', roastDate: '' });

export default function BeanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const creating = id === 'new';
  const beanId = Number(id);
  const db = useSQLiteContext();
  const router = useRouter();

  const [loaded, setLoaded] = useState(creating);
  const [bean, setBean] = useState<BeanWithStock | null>(null);
  const [purchases, setPurchases] = useState<BeanPurchase[]>([]);
  const [adjustments, setAdjustments] = useState<StockAdjustment[]>([]);

  // 校正庫存表單
  const [showAdjust, setShowAdjust] = useState(false);
  const [remainingInput, setRemainingInput] = useState('');
  const [adjustNote, setAdjustNote] = useState('');
  // 新增豆子時，已開封的豆子可以直接填「目前剩多少」
  const [firstRemaining, setFirstRemaining] = useState('');

  const [origin, setOrigin] = useState('');
  const [roaster, setRoaster] = useState('');
  const [process, setProcess] = useState('');
  const [roastLevel, setRoastLevel] = useState<string | null>(null);
  const [notes, setNotes] = useState('');

  // 豆袋照片（檔名）。originalPhoto 是「資料庫裡原本那張」，用來判斷這次有沒有換照片。
  const [photo, setPhoto] = useState<string | null>(null);
  const originalPhoto = useRef<string | null>(null);
  const photoRef = useRef<string | null>(null);
  photoRef.current = photo;
  const savedRef = useRef(false);

  // 拍照辨識
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [keyInput, setKeyInput] = useState('');
  const [editingKey, setEditingKey] = useState(false);
  const [scanning, setScanning] = useState(false);

  useEffect(() => {
    getApiKey().then(setApiKey);
  }, []);

  // 拍了照卻沒儲存就離開：把這次新拍、還沒被資料庫採用的照片檔清掉
  useEffect(() => {
    return () => {
      const p = photoRef.current;
      if (!savedRef.current && p && p !== originalPhoto.current) deletePhotoFile(p);
    };
  }, []);

  // 「新增豆子時的首次購買」和「回購」各自一份欄位
  const [firstPurchase, setFirstPurchase] = useState(emptyPurchase);
  const [showRepurchase, setShowRepurchase] = useState(false);
  const [repurchase, setRepurchase] = useState(emptyPurchase);

  // 讀取豆子本身和購買紀錄。fillForm 只在第一次載入時為 true，
  // 之後（例如新增購買後）重新整理不能把使用者正在編輯的欄位蓋掉。
  const load = useCallback(
    async (fillForm: boolean) => {
      const b = await getBean(db, beanId);
      setBean(b ?? null);
      if (b && fillForm) {
        setOrigin(b.origin);
        setRoaster(b.roaster ?? '');
        setProcess(b.process ?? '');
        setRoastLevel(b.roast_level);
        setNotes(b.notes ?? '');
        setPhoto(b.photo);
        originalPhoto.current = b.photo;
      }
      setPurchases(await getPurchases(db, beanId));
      setAdjustments(await getAdjustments(db, beanId));
      setLoaded(true);
    },
    [db, beanId],
  );

  useEffect(() => {
    if (!creating) load(true);
  }, [creating, load]);

  const beanInput = () => ({
    origin,
    roaster,
    process,
    roastLevel: roastLevel ?? '',
    notes,
    photo,
  });

  // 換掉或移除照片時，如果被換掉的是「這次剛拍、還沒存」的照片，直接刪檔；
  // 如果是資料庫裡原本那張，要等按下儲存才刪（沒按儲存就離開的話，原本那張要保住）。
  function discardCurrentPhotoIfUnsaved() {
    if (photo && photo !== originalPhoto.current) deletePhotoFile(photo);
  }

  async function handlePickPhoto(source: PhotoSource) {
    const picked = await pickPhoto(source);
    if (!picked) return;
    discardCurrentPhotoIfUnsaved();
    setPhoto(picked.filename);
  }

  async function handleScan(source: PhotoSource) {
    if (!apiKey) {
      setEditingKey(true);
      Alert.alert('需要 API Key', '第一次使用請先在下方貼上 Gemini API Key（可免費申請）。');
      return;
    }
    const picked = await pickPhoto(source, { forAnalysis: true });
    if (!picked) return;
    discardCurrentPhotoIfUnsaved();
    setPhoto(picked.filename); // 照片不管辨識成不成功都先留著，當作這支豆子的照片
    if (!picked.analysisBase64) {
      Alert.alert('辨識失敗', '讀不到照片內容，請再試一次');
      return;
    }

    setScanning(true);
    try {
      const r = await scanBeanBag(picked.analysisBase64, apiKey);
      // 只覆蓋「有讀到」的欄位，沒讀到的保留你原本填的
      const filled: string[] = [];
      if (r.origin) { setOrigin(r.origin); filled.push('產地'); }
      if (r.roaster) { setRoaster(r.roaster); filled.push('烘焙商'); }
      if (r.process) { setProcess(r.process); filled.push('處理法'); }
      if (r.roastLevel) { setRoastLevel(r.roastLevel); filled.push('烘焙度'); }
      if (r.notes) { setNotes(r.notes); filled.push('風味備註'); }
      if (creating && (r.weightG || r.roastDate)) {
        setFirstPurchase((cur) => ({
          ...cur,
          weight: r.weightG ? String(r.weightG) : cur.weight,
          roastDate: r.roastDate ?? cur.roastDate,
        }));
        if (r.weightG) filled.push('重量');
        if (r.roastDate) filled.push('烘焙日期');
      }
      Alert.alert(
        filled.length > 0 ? '辨識完成' : '沒有讀到資訊',
        filled.length > 0
          ? `已帶入：${filled.join('、')}。請確認內容正確後再儲存，辨識可能會讀錯。`
          : '照片已保留，但袋上的文字沒有讀出來。可以換個角度、光線再拍一次，或手動輸入。',
      );
    } catch (e) {
      Alert.alert('辨識失敗', e instanceof Error ? e.message : '發生未知錯誤');
    } finally {
      setScanning(false);
    }
  }

  function handleRemovePhoto() {
    discardCurrentPhotoIfUnsaved();
    setPhoto(null);
  }

  async function handleSaveKey() {
    if (keyInput.trim() === '') return;
    await saveApiKey(keyInput);
    setApiKey(keyInput.trim());
    setKeyInput('');
    setEditingKey(false);
  }

  async function handleClearKey() {
    await clearApiKey();
    setApiKey(null);
    setEditingKey(false);
  }

  async function handleSave() {
    if (origin.trim() === '') {
      Alert.alert('產地未填', '請輸入豆子的產地或豆名');
      return;
    }
    if (creating) {
      // 首次購買是選填：重量有填才會一起記錄
      let purchase: PurchaseInput | null = null;
      if (firstPurchase.weight.trim() !== '') {
        purchase = readPurchase(firstPurchase);
        if (purchase === null) return;
      }
      const remaining = parseOptionalNumber(firstRemaining);
      if (remaining !== null && (Number.isNaN(remaining) || remaining < 0)) {
        Alert.alert('目前剩餘不正確', '請輸入 0 或以上的數字 (g)，或留空');
        return;
      }
      const newId = await addBean(db, beanInput());
      if (purchase) await addPurchase(db, newId, purchase);
      // 已開封的豆子：購買重量是袋上標示的淨重，實際剩餘用校正補上差額
      if (remaining !== null) await setRemainingStock(db, newId, remaining, '新增豆子時填寫目前剩餘');
      savedRef.current = true;
      router.back();
      return;
    }
    await updateBean(db, beanId, beanInput());
    // 換了照片或移除了照片：資料庫已經改好，舊的那張檔案可以刪了
    if (originalPhoto.current && originalPhoto.current !== photo) deletePhotoFile(originalPhoto.current);
    savedRef.current = true;
    router.back();
  }

  async function handleAddPurchase() {
    const purchase = readPurchase(repurchase);
    if (purchase === null) return;
    await addPurchase(db, beanId, purchase);
    setRepurchase(emptyPurchase());
    setShowRepurchase(false);
    await load(false);
  }

  function confirmDeletePurchase(p: BeanPurchase) {
    Alert.alert('刪除這筆購買紀錄？', `${p.purchased_at}　${formatNumber(p.weight_g)} g`, [
      { text: '取消', style: 'cancel' },
      {
        text: '刪除',
        style: 'destructive',
        onPress: async () => {
          await deletePurchase(db, p.id);
          await load(false);
        },
      },
    ]);
  }

  async function handleAdjust() {
    const actual = parseOptionalNumber(remainingInput);
    if (actual === null || Number.isNaN(actual) || actual < 0) {
      Alert.alert('重量不正確', '請輸入現在實際剩餘的重量（0 或以上的數字，單位克）');
      return;
    }
    const delta = await setRemainingStock(db, beanId, actual, adjustNote);
    setRemainingInput('');
    setAdjustNote('');
    setShowAdjust(false);
    await load(false);
    Alert.alert(
      delta === 0 ? '不需要校正' : '已校正',
      delta === 0
        ? `目前算出來就是 ${formatNumber(actual)} g，和你輸入的一樣。`
        : `庫存已校正為 ${formatNumber(actual)} g（記了一筆 ${delta > 0 ? '+' : ''}${formatNumber(delta)} g）。`,
    );
  }

  function confirmDeleteAdjustment(a: StockAdjustment) {
    Alert.alert(
      '撤銷這筆校正？',
      `${a.delta_g > 0 ? '+' : ''}${formatNumber(a.delta_g)} g。撤銷後庫存會回到沒有這筆校正的數字。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '撤銷',
          style: 'destructive',
          onPress: async () => {
            await deleteAdjustment(db, a.id);
            await load(false);
          },
        },
      ],
    );
  }

  async function handleArchive(archived: boolean) {
    await setBeanArchived(db, beanId, archived);
    router.back();
  }

  async function handleDelete() {
    const n = await countBrewLogsForBean(db, beanId);
    if (n > 0) {
      Alert.alert('無法刪除', `這支豆子已有 ${n} 筆沖煮紀錄。要保留紀錄的話，請改用「封存」。`);
      return;
    }
    Alert.alert('刪除這支豆子？', '它的購買紀錄也會一併刪除，無法復原。', [
      { text: '取消', style: 'cancel' },
      {
        text: '刪除',
        style: 'destructive',
        onPress: async () => {
          await deleteBean(db, beanId);
          deletePhotoFile(bean?.photo);
          savedRef.current = true;
          router.back();
        },
      },
    ]);
  }

  if (!loaded) {
    return (
      <ScreenScroll edges={[]}>
        <Stack.Screen options={{ title: '豆子' }} />
      </ScreenScroll>
    );
  }
  if (!creating && bean === null) {
    return (
      <ScreenScroll edges={[]}>
        <Stack.Screen options={{ title: '豆子' }} />
        <ThemedText>找不到這支豆子（可能已被刪除）。</ThemedText>
      </ScreenScroll>
    );
  }

  const stock = bean ? stockOf(bean) : 0;
  const hasStock = !!bean && (bean.purchase_count > 0 || bean.adjustment_count > 0);
  // 填到一半先預告：會記多少差額
  const typedRemaining = parseOptionalNumber(remainingInput);
  const previewDelta =
    typedRemaining !== null && !Number.isNaN(typedRemaining) && typedRemaining >= 0
      ? Math.round((typedRemaining - stock) * 10) / 10
      : null;

  return (
    <ScreenScroll edges={[]}>
      <Stack.Screen options={{ title: creating ? '新增豆子' : bean?.origin ?? '豆子' }} />

      {bean && !creating ? (
        <View style={cardStyle}>
          <ThemedText type="subtitle">庫存約 {hasStock ? `${formatNumber(stock)} g` : '—'}</ThemedText>
          <ThemedText style={{ opacity: 0.7 }}>
            累計購買 {formatNumber(bean.purchased_g)} g
            {bean.adjustment_count > 0
              ? `　手動校正 ${bean.adjusted_g > 0 ? '+' : ''}${formatNumber(bean.adjusted_g)} g`
              : ''}
            　已沖煮用掉 {formatNumber(bean.used_g)} g
          </ThemedText>
          {bean.is_archived ? <ThemedText>已封存（{bean.archived_at} UTC）</ThemedText> : null}

          {showAdjust ? (
            <View style={{ gap: 12, marginTop: 8 }}>
              <Field
                label="現在實際剩餘 (g)"
                value={remainingInput}
                onChangeText={setRemainingInput}
                placeholder="用電子秤秤一下，不含袋子"
                keyboardType="decimal-pad"
              />
              {previewDelta !== null ? (
                <ThemedText style={{ opacity: 0.7 }}>
                  {previewDelta === 0
                    ? '和目前庫存一樣，不需要校正'
                    : `目前算出約 ${formatNumber(stock)} g，會記一筆 ${previewDelta > 0 ? '+' : ''}${formatNumber(previewDelta)} g 的校正`}
                </ThemedText>
              ) : null}
              <Field
                label="備註（可留空）"
                value={adjustNote}
                onChangeText={setAdjustNote}
                placeholder="例如 已開封、送人一些"
              />
              <ActionButton title="套用校正" onPress={handleAdjust} />
              <ActionButton title="取消" variant="neutral" onPress={() => setShowAdjust(false)} />
            </View>
          ) : (
            <ActionButton title="校正庫存（秤重後更新）" variant="neutral" onPress={() => setShowAdjust(true)} />
          )}
        </View>
      ) : null}

      <View style={[cardStyle, { gap: 12 }]}>
        <ThemedText type="subtitle">豆袋照片</ThemedText>
        {photo ? (
          <Image
            source={{ uri: photoUri(photo) }}
            style={{ width: '100%', height: 220, borderRadius: 8 }}
            contentFit="contain"
          />
        ) : (
          <ThemedText style={{ opacity: 0.7 }}>
            拍下豆袋正面，可以自動讀出產地、烘焙商、處理法等資訊，帶入下方欄位。
          </ThemedText>
        )}

        {scanning ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <ActivityIndicator />
            <ThemedText>辨識中，請稍候…</ThemedText>
          </View>
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <ActionButton title="拍照辨識" onPress={() => handleScan('camera')} />
              </View>
              <View style={{ flex: 1 }}>
                <ActionButton title="選圖辨識" onPress={() => handleScan('library')} />
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <ActionButton title="只存照片（拍照）" variant="neutral" onPress={() => handlePickPhoto('camera')} />
              </View>
              <View style={{ flex: 1 }}>
                <ActionButton title="只存照片（相簿）" variant="neutral" onPress={() => handlePickPhoto('library')} />
              </View>
            </View>
            {photo ? <ActionButton title="移除照片" variant="neutral" onPress={handleRemovePhoto} /> : null}
          </>
        )}

        {apiKey && !editingKey ? (
          <View style={{ gap: 8 }}>
            <ThemedText style={{ opacity: 0.7 }}>
              已設定 API Key。辨識時照片會傳到 Google（Gemini）分析；Key 只存在這支手機裡。
            </ThemedText>
            <ActionButton title="更換／清除 API Key" variant="neutral" onPress={() => setEditingKey(true)} />
          </View>
        ) : (
          <View style={{ gap: 8 }}>
            <Field
              label="Gemini API Key（辨識功能需要）"
              value={keyInput}
              onChangeText={setKeyInput}
              placeholder="AIza…"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
            />
            <ThemedText style={{ opacity: 0.7 }}>
              到 aistudio.google.com 用 Google 帳號免費產生 Key，不用綁信用卡。辨識時照片會傳到 Google 分析；免費層送出的內容可能被 Google 用來改進產品。Key 只存在這支手機裡。
            </ThemedText>
            <ActionButton title="儲存 Key" onPress={handleSaveKey} />
            {apiKey ? (
              <>
                <ActionButton title="清除已存的 Key" variant="danger" onPress={handleClearKey} />
                <ActionButton title="取消" variant="neutral" onPress={() => setEditingKey(false)} />
              </>
            ) : null}
          </View>
        )}
      </View>

      <Field label="產地／豆名（必填）" value={origin} onChangeText={setOrigin} />
      <Field label="烘焙商" value={roaster} onChangeText={setRoaster} />
      <Field label="處理法" value={process} onChangeText={setProcess} placeholder="水洗、日曬、蜜處理…" />
      <OptionPicker
        label="烘焙度"
        value={roastLevel}
        onChange={setRoastLevel}
        noneLabel="（不選）"
        options={ROAST_LEVELS.map((r) => ({ label: r, value: r }))}
      />
      <Field
        label="備註"
        value={notes}
        onChangeText={setNotes}
        multiline
        style={{ minHeight: 80, textAlignVertical: 'top' }}
      />

      {creating ? (
        <>
          <ThemedText type="subtitle">首次購買（可略過）</ThemedText>
          <ThemedText style={{ opacity: 0.7 }}>
            填了重量才會記錄，之後才算得出庫存。也可以晚點再到豆子詳情頁補。
          </ThemedText>
          <PurchaseFields value={firstPurchase} onChange={setFirstPurchase} />
          <Field
            label="目前實際剩餘 (g)（已開封的豆子才填，可留空）"
            value={firstRemaining}
            onChangeText={setFirstRemaining}
            placeholder="例如 袋上寫 200 g，實際只剩 120"
            keyboardType="decimal-pad"
          />
        </>
      ) : null}

      <ActionButton title={creating ? '新增這支豆子' : '儲存修改'} onPress={handleSave} />

      {!creating ? (
        <>
          <ThemedText type="subtitle">購買紀錄</ThemedText>
          {purchases.length === 0 ? <ThemedText>還沒有購買紀錄。</ThemedText> : null}
          {purchases.map((p) => (
            <View key={p.id} style={cardStyle}>
              <ThemedText type="defaultSemiBold">
                {p.purchased_at}　{formatNumber(p.weight_g)} g
                {p.price !== null ? `　$${formatNumber(p.price)}` : ''}
              </ThemedText>
              {p.shop ? <ThemedText>店家：{p.shop}</ThemedText> : null}
              {p.roast_date ? <ThemedText>烘焙日期：{p.roast_date}</ThemedText> : null}
              <ActionButton title="刪除" variant="neutral" onPress={() => confirmDeletePurchase(p)} />
            </View>
          ))}

          {adjustments.length > 0 ? (
            <>
              <ThemedText type="subtitle">庫存校正紀錄</ThemedText>
              {adjustments.map((a) => (
                <View key={a.id} style={cardStyle}>
                  <ThemedText type="defaultSemiBold">
                    {a.delta_g > 0 ? '+' : ''}
                    {formatNumber(a.delta_g)} g
                  </ThemedText>
                  {a.note ? <ThemedText>{a.note}</ThemedText> : null}
                  <ThemedText style={{ opacity: 0.6, fontSize: 13 }}>{formatTime(a.created_at)}</ThemedText>
                  <ActionButton title="撤銷" variant="neutral" onPress={() => confirmDeleteAdjustment(a)} />
                </View>
              ))}
            </>
          ) : null}

          {showRepurchase ? (
            <View style={{ gap: 12 }}>
              <ThemedText type="subtitle">回購／新增購買</ThemedText>
              <PurchaseFields value={repurchase} onChange={setRepurchase} />
              <ActionButton title="記錄這次購買" onPress={handleAddPurchase} />
              <ActionButton title="取消" variant="neutral" onPress={() => setShowRepurchase(false)} />
            </View>
          ) : (
            <ActionButton
              title="回購／新增購買"
              variant="neutral"
              onPress={() => setShowRepurchase(true)}
            />
          )}

          {bean?.is_archived ? (
            <ActionButton title="取消封存（放回使用中）" variant="neutral" onPress={() => handleArchive(false)} />
          ) : (
            <ActionButton title="封存這支豆子（用完了）" variant="neutral" onPress={() => handleArchive(true)} />
          )}
          <ActionButton title="刪除這支豆子" variant="danger" onPress={handleDelete} />
        </>
      ) : null}
    </ScreenScroll>
  );
}
