import { Image } from 'expo-image';
import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ActionButton } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { photoUri, type PhotoSource } from '@/lib/photos';

export type PhotoItem = { key: string; filename: string };

// 縮圖小方塊（列表卡片用）
export function PhotoThumb({ filename, size = 56 }: { filename: string; size?: number }) {
  return (
    <Image
      source={{ uri: photoUri(filename) }}
      style={{ width: size, height: size, borderRadius: 8 }}
      contentFit="cover"
    />
  );
}

// 一排照片 + 「拍照／從相簿選」按鈕。點縮圖可以放大，放大畫面裡可以刪除。
export function PhotoStrip({
  photos,
  onAdd,
  onRemove,
}: {
  photos: PhotoItem[];
  onAdd: (source: PhotoSource) => void;
  onRemove: (photo: PhotoItem) => void;
}) {
  const [viewing, setViewing] = useState<PhotoItem | null>(null);

  function confirmRemove(photo: PhotoItem) {
    Alert.alert('刪除這張照片？', '無法復原。', [
      { text: '取消', style: 'cancel' },
      {
        text: '刪除',
        style: 'destructive',
        onPress: () => {
          setViewing(null);
          onRemove(photo);
        },
      },
    ]);
  }

  return (
    <View style={{ gap: 12 }}>
      {photos.length === 0 ? (
        <ThemedText style={{ opacity: 0.7 }}>還沒有照片。</ThemedText>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
          {photos.map((p) => (
            <Pressable key={p.key} onPress={() => setViewing(p)}>
              <Image source={{ uri: photoUri(p.filename) }} style={styles.thumb} contentFit="cover" />
            </Pressable>
          ))}
        </ScrollView>
      )}

      <View style={styles.buttons}>
        <View style={styles.flex}>
          <ActionButton title="拍照" variant="neutral" onPress={() => onAdd('camera')} />
        </View>
        <View style={styles.flex}>
          <ActionButton title="從相簿選" variant="neutral" onPress={() => onAdd('library')} />
        </View>
      </View>

      <Modal visible={viewing !== null} transparent animationType="fade" onRequestClose={() => setViewing(null)}>
        <View style={styles.viewer}>
          {viewing ? (
            <Pressable style={styles.flex} onPress={() => setViewing(null)}>
              <Image source={{ uri: photoUri(viewing.filename) }} style={styles.flex} contentFit="contain" />
            </Pressable>
          ) : null}
          <View style={styles.viewerButtons}>
            <View style={styles.flex}>
              <ActionButton title="關閉" variant="neutral" onPress={() => setViewing(null)} />
            </View>
            <View style={styles.flex}>
              <ActionButton
                title="刪除這張"
                variant="danger"
                onPress={() => viewing && confirmRemove(viewing)}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  strip: { gap: 8 },
  thumb: { width: 96, height: 96, borderRadius: 8 },
  buttons: { flexDirection: 'row', gap: 8 },
  viewer: { flex: 1, backgroundColor: '#000', paddingTop: 48, paddingBottom: 32 },
  viewerButtons: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 12 },
});
