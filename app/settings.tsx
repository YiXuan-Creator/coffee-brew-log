import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';

import { ActionButton, Field, ScreenScroll, Section } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { clearApiKey, getApiKey, saveApiKey } from '@/lib/bean-scan';

export default function SettingsScreen() {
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

      <Section title="隱私說明">
        <ThemedText type="caption">
          使用豆袋辨識時，照片會傳到 Google（Gemini）分析；免費層送出的內容可能被 Google 用來改進產品。API Key 只存在這支手機裡。沖煮紀錄、豆子和器材資料都只存在手機本機，不會上傳。
        </ThemedText>
      </Section>
    </ScreenScroll>
  );
}
