import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';

// 照片檔案放在手機的「文件資料夾/photos」，資料庫只存檔名。
// 為什麼只存檔名不存完整路徑？因為 App 更新或重裝後，系統給 App 的資料夾路徑可能會變，
// 存完整路徑就會找不到圖；存檔名、顯示時再接上目前的資料夾，就不怕。
const photosDir = () => new Directory(Paths.document, 'photos');

export function photoUri(filename: string) {
  return new File(photosDir(), filename).uri;
}

export function deletePhotoFile(filename: string | null | undefined) {
  if (!filename) return;
  try {
    const file = new File(photosDir(), filename);
    if (file.exists) file.delete();
  } catch {
    // 檔案刪不掉不是大事（可能本來就不在了），不要讓畫面跳錯
  }
}

export type PhotoSource = 'camera' | 'library';

export type PickedPhoto = {
  filename: string; // 已存進 photos 資料夾的檔名
  analysisBase64?: string; // 只有 forAnalysis 時才有：縮小後給辨識用的 base64
};

const SAVE_MAX_SIDE = 1600; // 存檔照片長邊上限（夠清楚，也不吃太多空間）
const ANALYSIS_MAX_SIDE = 1280; // 辨識用照片長邊上限（再小一點，上傳比較快、也比較省）

async function launch(source: PhotoSource) {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('沒有相機權限', '請到手機的「設定」允許這個 App 使用相機。');
      return null;
    }
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
    return res.canceled ? null : res.assets[0];
  }
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  return res.canceled ? null : res.assets[0];
}

// 把原圖縮到長邊不超過 maxSide（本來就比較小就不放大）
async function shrink(
  uri: string,
  width: number,
  height: number,
  maxSide: number,
  compress: number,
  base64: boolean,
) {
  const ctx = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > maxSide) {
    ctx.resize(width >= height ? { width: maxSide } : { height: maxSide });
  }
  const ref = await ctx.renderAsync();
  return ref.saveAsync({ format: SaveFormat.JPEG, compress, base64 });
}

// 拍照或從相簿選一張，縮圖後存進 photos 資料夾。使用者取消就回傳 null。
export async function pickPhoto(
  source: PhotoSource,
  options?: { forAnalysis?: boolean },
): Promise<PickedPhoto | null> {
  const asset = await launch(source);
  if (!asset) return null;

  const saved = await shrink(asset.uri, asset.width, asset.height, SAVE_MAX_SIDE, 0.8, false);
  const dir = photosDir();
  dir.create({ idempotent: true, intermediates: true });
  const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  new File(saved.uri).copy(new File(dir, filename));

  if (!options?.forAnalysis) return { filename };

  const small = await shrink(asset.uri, asset.width, asset.height, ANALYSIS_MAX_SIDE, 0.7, true);
  return { filename, analysisBase64: small.base64 ?? undefined };
}
