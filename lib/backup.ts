import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { SQLiteBindValue, SQLiteDatabase } from 'expo-sqlite';

import { DB_VERSION } from '@/lib/db';

// 備份＝一個 JSON 檔：所有資料表的內容 ＋ 所有照片（轉成文字 base64 放進去）。
// 為什麼不直接複製資料庫檔？因為照片是獨立的檔案，要一起搬；
// 包成單一檔案，才能用分享選單傳到雲端硬碟或通訊軟體，再從新手機匯入。
// 不含 Gemini API Key（金鑰留在原本的手機，換機後重貼一次）。

const photosDir = () => new Directory(Paths.document, 'photos');

type Backup = {
  app: 'goffee';
  format: 1;
  dbVersion: number;
  exportedAt: string;
  tables: Record<string, Record<string, unknown>[]>;
  photos: Record<string, string>; // 檔名 → base64
};

async function listTables(db: SQLiteDatabase) {
  const rows = await db.getAllAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
  );
  return rows.map((r) => r.name);
}

export async function exportBackup(db: SQLiteDatabase): Promise<{ photos: number; rows: number }> {
  const tables: Backup['tables'] = {};
  let rowCount = 0;
  for (const t of await listTables(db)) {
    tables[t] = await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM "${t}"`);
    rowCount += tables[t].length;
  }

  const photos: Backup['photos'] = {};
  const dir = photosDir();
  if (dir.exists) {
    for (const item of dir.list()) {
      if (item instanceof File) photos[item.name] = await item.base64();
    }
  }

  const backup: Backup = {
    app: 'goffee',
    format: 1,
    dbVersion: DB_VERSION,
    exportedAt: new Date().toISOString(),
    tables,
    photos,
  };

  const stamp = new Date().toISOString().slice(0, 10);
  const file = new File(Paths.cache, `goffee-backup-${stamp}.json`);
  if (file.exists) file.delete();
  file.create();
  file.write(JSON.stringify(backup));

  if (!(await Sharing.isAvailableAsync())) throw new Error('這支手機不支援分享檔案');
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    dialogTitle: '匯出 Goffee 備份',
  });
  return { photos: Object.keys(photos).length, rows: rowCount };
}

// 讓使用者選一個備份檔並讀進來。取消就回傳 null；檔案不對就丟錯誤。
export async function pickBackupFile(): Promise<Backup | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
  });
  if (res.canceled) return null;
  const text = await new File(res.assets[0].uri).text();
  let data: Backup;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('這不是 Goffee 的備份檔');
  }
  if (data.app !== 'goffee' || data.format !== 1 || typeof data.tables !== 'object') {
    throw new Error('這不是 Goffee 的備份檔');
  }
  if (data.dbVersion > DB_VERSION) {
    throw new Error('這份備份來自比較新的 App 版本，請先更新 App 再匯入');
  }
  return data;
}

// 用備份「整個取代」目前的資料。呼叫前一定要先讓使用者確認。
export async function restoreBackup(db: SQLiteDatabase, data: Backup) {
  const targets = await listTables(db);

  // 外鍵檢查要在交易外面關掉才會生效；匯入完再打開
  await db.execAsync('PRAGMA foreign_keys = OFF;');
  try {
    await db.withTransactionAsync(async () => {
      for (const t of targets) await db.runAsync(`DELETE FROM "${t}"`);

      for (const t of targets) {
        const rows = data.tables[t];
        if (!rows || rows.length === 0) continue;
        // 只寫「目前資料表真的有的欄位」，表名欄名都從目前資料庫來，不會把備份檔的字串拼進 SQL
        const info = await db.getAllAsync<{ name: string }>(`PRAGMA table_info("${t}")`);
        const known = new Set(info.map((c) => c.name));
        for (const row of rows) {
          const cols = Object.keys(row).filter((c) => known.has(c));
          if (cols.length === 0) continue;
          const sql = `INSERT INTO "${t}" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${cols
            .map(() => '?')
            .join(', ')})`;
          await db.runAsync(sql, cols.map((c) => row[c] as SQLiteBindValue));
        }
      }
    });
  } finally {
    await db.execAsync('PRAGMA foreign_keys = ON;');
  }

  const dir = photosDir();
  dir.create({ idempotent: true, intermediates: true });
  for (const [name, b64] of Object.entries(data.photos ?? {})) {
    if (name.includes('/') || name.includes('..')) continue; // 擋掉奇怪的檔名
    const f = new File(dir, name);
    if (f.exists) f.delete();
    f.create();
    f.write(b64, { encoding: 'base64' });
  }
  return { photos: Object.keys(data.photos ?? {}).length };
}
