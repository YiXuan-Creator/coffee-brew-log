import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import { Alert, View } from 'react-native';

import { ActionButton, Field, ScreenScroll, Section, Segmented } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import {
  clearApiKey,
  getApiKey,
  getLmStudio,
  getProvider,
  saveApiKey,
  saveLmStudio,
  setProvider as saveProvider,
  testLmStudio,
  type ScanProvider,
} from '@/lib/bean-scan';
import { exportBackup, pickBackupFile, restoreBackup } from '@/lib/backup';

export default function SettingsScreen() {
  const db = useSQLiteContext();
  const [busy, setBusy] = useState(false);
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [keyInput, setKeyInput] = useState('');
  const [editing, setEditing] = useState(false);
  const [provider, setProvider] = useState<ScanProvider>('gemini');
  const [lmUrl, setLmUrl] = useState('');
  const [lmModel, setLmModel] = useState('');

  useFocusEffect(
    useCallback(() => {
      Promise.all([getApiKey(), getProvider(), getLmStudio()]).then(([k, p, lm]) => {
        setApiKey(k);
        setProvider(p);
        setLmUrl(lm.url);
        setLmModel(lm.model);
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

  async function handleProvider(p: ScanProvider) {
    setProvider(p);
    await saveProvider(p);
  }

  async function handleSaveLm() {
    if (lmUrl.trim() === '') {
      Alert.alert('網址未填', '請輸入 LM Studio 的網址，例如 http://192.168.1.10:1234');
      return;
    }
    await saveLmStudio(lmUrl, lmModel);
    const lm = await getLmStudio();
    setLmUrl(lm.url);
    setLmModel(lm.model);
    Alert.alert('已儲存', '可以按「測試連線」確認連得到。');
  }

  async function handleTestLm() {
    setBusy(true);
    try {
      const models = await testLmStudio(lmUrl);
      Alert.alert(
        '連線成功',
        models.length > 0
          ? `LM Studio 上的模型：\n${models.join('\n')}\n\n辨識需要支援圖片的模型（名稱常帶 VL 或 vision）。`
          : '連得到，但還沒有載入任何模型。',
      );
    } catch (e) {
      Alert.alert('連線失敗', e instanceof Error ? e.message : '發生未知錯誤');
    } finally {
      setBusy(false);
    }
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
        <Segmented
          value={provider}
          onChange={handleProvider}
          options={[
            { label: 'Gemini（雲端）', value: 'gemini' },
            { label: 'LM Studio（本機）', value: 'lmstudio' },
          ]}
        />

        {loaded && provider === 'gemini' ? (
          <>
            {apiKey && !editing ? (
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
          </>
        ) : null}

        {loaded && provider === 'lmstudio' ? (
          <View style={{ gap: 10 }}>
            <Field
              label="LM Studio 網址"
              value={lmUrl}
              onChangeText={setLmUrl}
              placeholder="http://192.168.1.10:1234"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />
            <Field
              label="模型名稱（可留空，用目前載入的模型）"
              value={lmModel}
              onChangeText={setLmModel}
              placeholder="例如 qwen2.5-vl-7b-instruct"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <ThemedText type="caption">
              在電腦的 LM Studio 的 Model Server 頁面啟動伺服器，並打開 Server Settings 裡的「Serve on Local Network」。網址填電腦在 Wi-Fi 上的 IP，電腦和手機要在同一個 Wi-Fi。模型必須支援圖片。
            </ThemedText>
            <ActionButton title="儲存" onPress={handleSaveLm} />
            <ActionButton title="測試連線" variant="soft" disabled={busy} onPress={handleTestLm} />
          </View>
        ) : null}
      </Section>

      <Section title="資料備份與搬移">
        <ThemedText type="caption">
          備份會把所有豆子、紀錄、器材和照片存成一個檔案，可以傳到雲端硬碟或通訊軟體，換手機或重裝後再匯入。不含 API Key 和辨識設定。
        </ThemedText>
        <ActionButton title="匯出備份" variant="soft" disabled={busy} onPress={handleExport} />
        <ActionButton title="匯入備份（取代目前資料）" variant="neutral" disabled={busy} onPress={handleImport} />
      </Section>

      <Section title="隱私說明">
        <ThemedText type="caption">
          使用 Gemini 辨識時，照片會傳到 Google 分析；免費層送出的內容可能被 Google 用來改進產品，API Key 只存在這支手機裡。使用 LM Studio 時，照片只會傳到你自己的電腦，不會離開你的 Wi-Fi。沖煮紀錄、豆子和器材資料都只存在手機本機，不會上傳。
        </ThemedText>
      </Section>
    </ScreenScroll>
  );
}
