import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import { Alert, View } from 'react-native';

import { ActionButton, Field, ScreenScroll, Section } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { clearApiKey, getApiKey, saveApiKey } from '@/lib/bean-scan';
import { exportBackup, pickBackupFile, restoreBackup } from '@/lib/backup';

export default function SettingsScreen() {
  const db = useSQLiteContext();
  const [busy, setBusy] = useState(false);
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [keyInput, setKeyInput] = useState('');
  const [editing, setEditing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      getApiKey().then((k) => {
        setApiKey(k);
        setLoaded(true);
      });
    }, []),
  );

  async function handleSave() {
    if (keyInput.trim() === '') return;
    await saveApiKey(keyInput);
    setApiKey(keyInput.trim());
    setKeyInput('');
    setEditing(false);
  }

  function handleClear() {
    Alert.alert('清除 API Key', '清除後就無法使用豆袋辨識，要再用時需重新貼上 Key。', [
      { text: '取消', style: 'cancel' },
      {
        text: '清除',
        style: 'destructive',
        onPress: async () => {
          await clearApiKey();
          setApiKey(null);
          setEditing(false);
        },
      },
    ]);
  }

  async function handleExport() {
    setBusy(true);
    try {
      await exportBackup(db);
    } catch (e) {
      Alert.alert('匯出失敗', e instanceof Error ? e.message : '發生未知錯誤');
    } finally {
      setBusy(false);
    }
  }

  async function handleImport() {
    setBusy(true);
    try {
      const data = await pickBackupFile();
      if (!data) return;
      const beans = data.tables.coffee_beans?.length ?? 0;
      const logs = data.tables.brew_logs?.length ?? 0;
      const photos = Object.keys(data.photos ?? {}).length;
      Alert.alert(
        '匯入備份',
        `備份內容：${beans} 支豆子、${logs} 筆沖煮紀錄、${photos} 張照片。\n\n匯入會「取代」這支手機上目前的所有資料，無法復原。要繼續嗎？`,
        [
          { text: '取消', style: 'cancel' },
          {
            text: '取代並匯入',
            style: 'destructive',
            onPress: async () => {
              setBusy(true);
              try {
                await restoreBackup(db, data);
                Alert.alert('匯入完成', '資料已經搬過來了。回到各分頁就能看到。');
              } catch (e) {
                Alert.alert('匯入失敗', e instanceof Error ? e.message : '發生未知錯誤');
              } finally {
                setBusy(false);
              }
            },
          },
        ],
      );
    } catch (e) {
      Alert.alert('讀取失敗', e instanceof Error ? e.message : '發生未知錯誤');
    } finally {
      setBusy(false);
    }
  }

  const showForm = loaded && (!apiKey || editing);

  return (
    <ScreenScroll edges={[]}>
      <Stack.Screen options={{ title: '設定' }} />

      <Section title="豆袋辨識">
        {!loaded ? null : apiKey && !editing ? (
          <>
            <ThemedText>Gemini API Key：已設定</ThemedText>
            <ActionButton title="更換 API Key" variant="soft" onPress={() => setEditing(true)} />
            <ActionButton title="清除 API Key" variant="danger" onPress={handleClear} />
          </>
        ) : null}

        {showForm ? (
          <View style={{ gap: 10 }}>
            <Field
              label="Gemini API Key"
              value={keyInput}
              onChangeText={setKeyInput}
              placeholder="AIza…"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
            />
            <ThemedText type="caption">
              到 aistudio.google.com 用 Google 帳號免費產生 Key，不用綁信用卡。
            </ThemedText>
            <ActionButton title="儲存 Key" onPress={handleSave} />
            {editing ? (
              <ActionButton title="取消" variant="neutral" onPress={() => setEditing(false)} />
            ) : null}
          </View>
        ) : null}
      </Section>

      <Section title="資料備份與搬移">
        <ThemedText type="caption">
          備份會把所有豆子、紀錄、器材和照片存成一個檔案，可以傳到雲端硬碟或通訊軟體，換手機或重裝後再匯入。不含 API Key。
        </ThemedText>
        <ActionButton title="匯出備份" variant="soft" disabled={busy} onPress={handleExport} />
        <ActionButton title="匯入備份（取代目前資料）" variant="neutral" disabled={busy} onPress={handleImport} />
      </Section>

      <Section title="隱私說明">
        <ThemedText type="caption">
          使用豆袋辨識時，照片會傳到 Google（Gemini）分析；免費層送出的內容可能被 Google 用來改進產品。API Key 只存在這支手機裡。沖煮紀錄、豆子和器材資料都只存在手機本機，不會上傳。
        </ThemedText>
      </Section>
    </ScreenScroll>
  );
}
