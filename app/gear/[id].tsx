import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import {
  ActionButton,
  Field,
  OptionPicker,
  ScreenScroll,
  SwitchRow,
} from '@/components/form';
import { PhotoStrip, type PhotoItem } from '@/components/photo-strip';
import { ThemedText } from '@/components/themed-text';
import {
  EQUIPMENT_CATEGORIES,
  addEquipment,
  addEquipmentPhoto,
  countBrewLogsForEquipment,
  deleteEquipment,
  deleteEquipmentPhoto,
  getEquipment,
  getEquipmentPhotos,
  setEquipmentArchived,
  updateEquipment,
  type Equipment,
  type EquipmentCategory,
  type EquipmentInput,
} from '@/lib/db';
import { isValidDateString, parseOptionalNumber } from '@/lib/format';
import { deletePhotoFile, pickPhoto, type PhotoSource } from '@/lib/photos';

export default function GearEditScreen() {
  const { id, category: presetCategory } = useLocalSearchParams<{ id: string; category?: string }>();
  const creating = id === 'new';
  const gearId = Number(id);
  const db = useSQLiteContext();
  const router = useRouter();

  const [loaded, setLoaded] = useState(creating);
  const [item, setItem] = useState<Equipment | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<EquipmentCategory>(
    EQUIPMENT_CATEGORIES.find((c) => c.value === presetCategory)?.value ?? 'dripper',
  );
  const [brand, setBrand] = useState('');
  const [price, setPrice] = useState('');
  const [purchasedAt, setPurchasedAt] = useState('');
  const [isConsumable, setIsConsumable] = useState(false);
  const [notes, setNotes] = useState('');

  // 照片：編輯模式時 key 是資料庫 id；新增模式還沒有 id，先暫存檔名，按「新增」時才寫進資料庫
  const [photos, setPhotos] = useState<(PhotoItem & { id: number | null })[]>([]);
  const photosRef = useRef(photos);
  photosRef.current = photos;
  const savedRef = useRef(false);

  const loadPhotos = useCallback(async () => {
    const rows = await getEquipmentPhotos(db, gearId);
    setPhotos(rows.map((r) => ({ id: r.id, key: String(r.id), filename: r.filename })));
  }, [db, gearId]);

  // 新增模式下，拍了照卻沒按「新增」就離開，要把暫存的照片檔清掉，不然會變成沒人用的垃圾檔
  useEffect(() => {
    return () => {
      if (creating && !savedRef.current) {
        photosRef.current.forEach((p) => deletePhotoFile(p.filename));
      }
    };
  }, [creating]);

  useEffect(() => {
    if (creating) return;
    loadPhotos();
    getEquipment(db, gearId).then((e) => {
      setItem(e ?? null);
      if (e) {
        setName(e.name);
        setCategory(e.category);
        setBrand(e.brand ?? '');
        setPrice(e.price !== null ? String(e.price) : '');
        setPurchasedAt(e.purchased_at ?? '');
        setIsConsumable(e.is_consumable === 1);
        setNotes(e.notes ?? '');
      }
      setLoaded(true);
    });
  }, [db, gearId, creating, loadPhotos]);

  async function handleAddPhoto(source: PhotoSource) {
    const picked = await pickPhoto(source);
    if (!picked) return;
    if (creating) {
      setPhotos((cur) => [...cur, { id: null, key: picked.filename, filename: picked.filename }]);
    } else {
      await addEquipmentPhoto(db, gearId, picked.filename);
      await loadPhotos();
    }
  }

  async function handleRemovePhoto(photo: PhotoItem & { id: number | null }) {
    if (photo.id !== null) await deleteEquipmentPhoto(db, photo.id);
    deletePhotoFile(photo.filename);
    if (creating) setPhotos((cur) => cur.filter((p) => p.key !== photo.key));
    else await loadPhotos();
  }

  async function handleSave() {
    if (name.trim() === '') {
      Alert.alert('名稱未填', '請輸入器具名稱');
      return;
    }
    const p = parseOptionalNumber(price);
    if (p !== null && (Number.isNaN(p) || p < 0)) {
      Alert.alert('價格不正確', '請輸入數字，或留空');
      return;
    }
    if (purchasedAt.trim() !== '' && !isValidDateString(purchasedAt.trim())) {
      Alert.alert('購買日期不正確', '請用 YYYY-MM-DD 格式，或留空');
      return;
    }
    const input: EquipmentInput = {
      name,
      category,
      brand,
      price: p,
      purchasedAt: purchasedAt.trim(),
      isConsumable,
      notes,
    };
    if (creating) {
      const newId = await addEquipment(db, input);
      for (const p of photos) await addEquipmentPhoto(db, newId, p.filename);
      savedRef.current = true;
    } else {
      await updateEquipment(db, gearId, input);
    }
    router.back();
  }

  async function handleArchive(archived: boolean) {
    await setEquipmentArchived(db, gearId, archived);
    router.back();
  }

  async function handleDelete() {
    const n = await countBrewLogsForEquipment(db, gearId);
    if (n > 0) {
      Alert.alert('無法刪除', `這項器具已被 ${n} 筆沖煮紀錄使用。要保留紀錄的話，請改用「封存」。`);
      return;
    }
    Alert.alert('刪除這項器具？', '無法復原。', [
      { text: '取消', style: 'cancel' },
      {
        text: '刪除',
        style: 'destructive',
        onPress: async () => {
          const filenames = photos.map((p) => p.filename);
          await deleteEquipment(db, gearId); // 照片資料列會跟著一起刪
          filenames.forEach(deletePhotoFile); // 再把照片檔也刪掉
          router.back();
        },
      },
    ]);
  }

  if (!loaded) {
    return (
      <ScreenScroll edges={[]}>
        <Stack.Screen options={{ title: '器具' }} />
      </ScreenScroll>
    );
  }
  if (!creating && item === null) {
    return (
      <ScreenScroll edges={[]}>
        <Stack.Screen options={{ title: '器具' }} />
        <ThemedText>找不到這項器具（可能已被刪除）。</ThemedText>
      </ScreenScroll>
    );
  }

  return (
    <ScreenScroll edges={[]}>
      <Stack.Screen options={{ title: creating ? '新增器具' : item?.name ?? '器具' }} />

      <Field label="名稱（必填）" value={name} onChangeText={setName} placeholder="例如 V60 02 樹脂濾杯" />
      <OptionPicker
        label="類別"
        value={category}
        onChange={(v) => setCategory(v ?? 'other')}
        options={EQUIPMENT_CATEGORIES.map((c) => ({ label: c.label, value: c.value }))}
      />
      <Field label="品牌" value={brand} onChangeText={setBrand} />
      <Field label="價格" value={price} onChangeText={setPrice} keyboardType="decimal-pad" />
      <Field
        label="購買日期（可留空）"
        value={purchasedAt}
        onChangeText={setPurchasedAt}
        placeholder="YYYY-MM-DD"
      />
      <SwitchRow label="這是耗材（濾紙等）" value={isConsumable} onChange={setIsConsumable} />
      <Field
        label="備註"
        value={notes}
        onChangeText={setNotes}
        multiline
        style={{ minHeight: 80, textAlignVertical: 'top' }}
      />

      <ThemedText type="subtitle">照片</ThemedText>
      <PhotoStrip
        photos={photos}
        onAdd={handleAddPhoto}
        onRemove={(p) => handleRemovePhoto(p as PhotoItem & { id: number | null })}
      />

      <ActionButton title={creating ? '新增這項器具' : '儲存修改'} onPress={handleSave} />

      {!creating ? (
        <>
          {item?.is_archived ? (
            <ActionButton title="取消封存（放回使用中）" variant="neutral" onPress={() => handleArchive(false)} />
          ) : (
            <ActionButton title="封存這項器具（不再使用）" variant="neutral" onPress={() => handleArchive(true)} />
          )}
          <ActionButton title="刪除這項器具" variant="danger" onPress={handleDelete} />
        </>
      ) : null}
    </ScreenScroll>
  );
}
