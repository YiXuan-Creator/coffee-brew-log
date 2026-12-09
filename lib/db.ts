// 注意：這裡用 `import type`，編譯後整行會消失。
// 這讓 Node 也能直接載入這個檔案做資料層測試（不需要 expo-sqlite）。
import type { SQLiteDatabase } from 'expo-sqlite';

// =====================================================================
// 型別
// =====================================================================

export type Bean = {
  id: number;
  origin: string;
  roaster: string | null;
  process: string | null;
  roast_level: string | null;
  notes: string | null;
  photo: string | null; // 豆袋照片的檔名（實際檔案在手機的 photos 資料夾）
  is_archived: number; // SQLite 沒有 boolean，用 0 / 1
  archived_at: string | null;
  created_at: string;
};

// 豆子列表用：多了庫存相關的統計欄位
export type BeanWithStock = Bean & {
  purchased_g: number; // 累計購買重量
  used_g: number; // 累計沖煮用掉的粉重
  purchase_count: number;
  last_purchased_at: string | null;
};

export type BeanPurchase = {
  id: number;
  bean_id: number;
  purchased_at: string;
  weight_g: number;
  price: number | null;
  shop: string | null;
  roast_date: string | null;
};

export const EQUIPMENT_CATEGORIES = [
  { value: 'dripper', label: '濾杯／沖煮器具' },
  { value: 'grinder', label: '磨豆機' },
  { value: 'scale', label: '電子秤' },
  { value: 'kettle', label: '手沖壺' },
  { value: 'filter', label: '濾紙／耗材' },
  { value: 'other', label: '其他' },
] as const;
export type EquipmentCategory = (typeof EQUIPMENT_CATEGORIES)[number]['value'];

export type Equipment = {
  id: number;
  name: string;
  category: EquipmentCategory;
  brand: string | null;
  price: number | null;
  purchased_at: string | null;
  is_consumable: number;
  notes: string | null;
  is_archived: number;
  archived_at: string | null;
  created_at: string;
};

export type EquipmentPhoto = {
  id: number;
  equipment_id: number;
  filename: string;
};

export type BrewMethod = { id: number; name: string };

// 風味維度：資料表欄位名 + 顯示名稱，UI 用這份清單迴圈產生，之後要增減只改這裡
export const FLAVOR_FIELDS = [
  { key: 'acidity', label: '酸度' },
  { key: 'sweetness', label: '甜度' },
  { key: 'bitterness', label: '苦味' },
  { key: 'body', label: '厚度' },
  { key: 'aftertaste', label: '餘韻' },
] as const;
export type FlavorKey = (typeof FLAVOR_FIELDS)[number]['key'];

export type BrewLog = {
  id: number;
  bean_id: number;
  method_id: number | null;
  equipment_id: number | null;
  grinder_id: number | null;
  dose_weight: number;
  ratio: number;
  water_weight: number;
  water_temp: number | null;
  grind_setting: string | null;
  rating: number | null;
  acidity: number | null;
  sweetness: number | null;
  bitterness: number | null;
  body: number | null;
  aftertaste: number | null;
  notes: string | null;
  created_at: string;
};

// 列表 / 詳情頁用：JOIN 帶出關聯名稱
export type BrewLogDetail = BrewLog & {
  bean_origin: string;
  bean_roaster: string | null;
  method_name: string | null;
  equipment_name: string | null;
  grinder_name: string | null;
};

// =====================================================================
// 資料庫版本管理
// 每次改資料表結構就把 DB_VERSION +1，並在 migrate 裡補一段「從上一版升級」的程式。
// 已經有資料的手機會只跑缺的那幾段，資料不會被洗掉。
// =====================================================================

const DB_VERSION = 3;

export async function migrateDbIfNeeded(db: SQLiteDatabase) {
  // foreign_keys 是「每次連線」都要開的設定，所以放在版本檢查之前
  await db.execAsync('PRAGMA foreign_keys = ON;');

  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let current = row?.user_version ?? 0;
  if (current >= DB_VERSION) return;

  if (current === 0) {
    await db.execAsync(`
      PRAGMA journal_mode = WAL;

      CREATE TABLE coffee_beans (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        origin     TEXT NOT NULL,
        roaster    TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE brew_logs (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        bean_id      INTEGER NOT NULL REFERENCES coffee_beans(id),
        dose_weight  REAL NOT NULL,
        ratio        REAL NOT NULL,
        water_weight REAL NOT NULL,
        water_temp   REAL,
        rating       INTEGER CHECK (rating BETWEEN 1 AND 5),
        created_at   TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);
    current = 1;
  }

  if (current === 1) {
    await db.execAsync(`
      -- 豆子：補上處理法、烘焙度、備註、封存
      ALTER TABLE coffee_beans ADD COLUMN process     TEXT;
      ALTER TABLE coffee_beans ADD COLUMN roast_level TEXT;
      ALTER TABLE coffee_beans ADD COLUMN notes       TEXT;
      ALTER TABLE coffee_beans ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE coffee_beans ADD COLUMN archived_at TEXT;

      -- 購買事件：同一支豆子可以有很多筆（回購就是再加一筆）
      CREATE TABLE bean_purchases (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        bean_id      INTEGER NOT NULL REFERENCES coffee_beans(id) ON DELETE CASCADE,
        purchased_at TEXT NOT NULL DEFAULT (date('now')),
        weight_g     REAL NOT NULL CHECK (weight_g > 0),
        price        REAL,
        shop         TEXT,
        roast_date   TEXT,
        created_at   TEXT NOT NULL DEFAULT (datetime('now'))
      );

      -- 所有器具（含耗材）都放這張表，用 category 區分
      CREATE TABLE equipment_purchases (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        name          TEXT NOT NULL,
        category      TEXT NOT NULL CHECK (category IN ('dripper','grinder','scale','kettle','filter','other')),
        brand         TEXT,
        price         REAL,
        purchased_at  TEXT,
        is_consumable INTEGER NOT NULL DEFAULT 0,
        notes         TEXT,
        is_archived   INTEGER NOT NULL DEFAULT 0,
        archived_at   TEXT,
        created_at    TEXT NOT NULL DEFAULT (datetime('now'))
      );

      -- 可自訂的沖煮方式下拉選單
      CREATE TABLE brew_methods (
        id   INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE
      );
      INSERT INTO brew_methods (name) VALUES ('手沖'), ('虹吸'), ('冰滴');

      -- 沖煮紀錄：補上器具、磨豆機、方式、研磨設定、風味評分、備註
      ALTER TABLE brew_logs ADD COLUMN equipment_id  INTEGER REFERENCES equipment_purchases(id);
      ALTER TABLE brew_logs ADD COLUMN grinder_id    INTEGER REFERENCES equipment_purchases(id);
      ALTER TABLE brew_logs ADD COLUMN method_id     INTEGER REFERENCES brew_methods(id);
      ALTER TABLE brew_logs ADD COLUMN grind_setting TEXT;
      ALTER TABLE brew_logs ADD COLUMN acidity       INTEGER CHECK (acidity     BETWEEN 1 AND 5);
      ALTER TABLE brew_logs ADD COLUMN sweetness     INTEGER CHECK (sweetness   BETWEEN 1 AND 5);
      ALTER TABLE brew_logs ADD COLUMN bitterness    INTEGER CHECK (bitterness  BETWEEN 1 AND 5);
      ALTER TABLE brew_logs ADD COLUMN body          INTEGER CHECK (body        BETWEEN 1 AND 5);
      ALTER TABLE brew_logs ADD COLUMN aftertaste    INTEGER CHECK (aftertaste  BETWEEN 1 AND 5);
      ALTER TABLE brew_logs ADD COLUMN notes         TEXT;

      -- 之前 v1 已經記的紀錄，沖煮方式預設補成「手沖」
      UPDATE brew_logs SET method_id = (SELECT id FROM brew_methods WHERE name = '手沖');

      CREATE INDEX idx_brew_logs_bean      ON brew_logs(bean_id);
      CREATE INDEX idx_bean_purchases_bean ON bean_purchases(bean_id);
    `);
    current = 2;
  }

  if (current === 2) {
    await db.execAsync(`
      -- 豆袋照片：存檔名就好（檔案本身放在手機的 photos 資料夾）
      ALTER TABLE coffee_beans ADD COLUMN photo TEXT;

      -- 器材照片：一件器材可以有很多張
      CREATE TABLE equipment_photos (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        equipment_id INTEGER NOT NULL REFERENCES equipment_purchases(id) ON DELETE CASCADE,
        filename     TEXT NOT NULL,
        created_at   TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX idx_equipment_photos_equipment ON equipment_photos(equipment_id);
    `);
    current = 3;
  }

  await db.execAsync(`PRAGMA user_version = ${DB_VERSION}`);
}

// 空字串存成 NULL，資料庫裡才不會同時有 '' 和 NULL 兩種「沒填」
const orNull = (v: string | null | undefined) => {
  const t = (v ?? '').trim();
  return t === '' ? null : t;
};

// =====================================================================
// 豆子
// =====================================================================

export type BeanInput = {
  origin: string;
  roaster: string;
  process: string;
  roastLevel: string;
  notes: string;
  photo: string | null;
};

export function getBeansWithStock(db: SQLiteDatabase, archived: boolean) {
  return db.getAllAsync<BeanWithStock>(
    `SELECT b.*,
        COALESCE((SELECT SUM(weight_g)    FROM bean_purchases WHERE bean_id = b.id), 0) AS purchased_g,
        COALESCE((SELECT SUM(dose_weight) FROM brew_logs      WHERE bean_id = b.id), 0) AS used_g,
        (SELECT COUNT(*)          FROM bean_purchases WHERE bean_id = b.id) AS purchase_count,
        (SELECT MAX(purchased_at) FROM bean_purchases WHERE bean_id = b.id) AS last_purchased_at
     FROM coffee_beans b
     WHERE b.is_archived = ?
     ORDER BY b.id DESC`,
    archived ? 1 : 0,
  );
}

export async function getBean(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<BeanWithStock>(
    `SELECT b.*,
        COALESCE((SELECT SUM(weight_g)    FROM bean_purchases WHERE bean_id = b.id), 0) AS purchased_g,
        COALESCE((SELECT SUM(dose_weight) FROM brew_logs      WHERE bean_id = b.id), 0) AS used_g,
        (SELECT COUNT(*)          FROM bean_purchases WHERE bean_id = b.id) AS purchase_count,
        (SELECT MAX(purchased_at) FROM bean_purchases WHERE bean_id = b.id) AS last_purchased_at
     FROM coffee_beans b WHERE b.id = ?`,
    id,
  );
}

// 記錄表單的下拉選單只列出「沒封存」的豆子
export function getActiveBeans(db: SQLiteDatabase) {
  return getBeansWithStock(db, false);
}

export async function addBean(db: SQLiteDatabase, input: BeanInput) {
  const result = await db.runAsync(
    `INSERT INTO coffee_beans (origin, roaster, process, roast_level, notes, photo)
     VALUES (?, ?, ?, ?, ?, ?)`,
    input.origin.trim(),
    orNull(input.roaster),
    orNull(input.process),
    orNull(input.roastLevel),
    orNull(input.notes),
    input.photo,
  );
  return result.lastInsertRowId;
}

export function updateBean(db: SQLiteDatabase, id: number, input: BeanInput) {
  return db.runAsync(
    `UPDATE coffee_beans
        SET origin = ?, roaster = ?, process = ?, roast_level = ?, notes = ?, photo = ?
      WHERE id = ?`,
    input.origin.trim(),
    orNull(input.roaster),
    orNull(input.process),
    orNull(input.roastLevel),
    orNull(input.notes),
    input.photo,
    id,
  );
}

export function setBeanArchived(db: SQLiteDatabase, id: number, archived: boolean) {
  return db.runAsync(
    `UPDATE coffee_beans
        SET is_archived = ?, archived_at = CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END
      WHERE id = ?`,
    archived ? 1 : 0,
    archived ? 1 : 0,
    id,
  );
}

// 有沖煮紀錄的豆子不能刪（外鍵會擋），這裡先檢查，讓畫面能顯示友善的說明
export async function countBrewLogsForBean(db: SQLiteDatabase, beanId: number) {
  const row = await db.getFirstAsync<{ n: number }>(
    'SELECT COUNT(*) AS n FROM brew_logs WHERE bean_id = ?',
    beanId,
  );
  return row?.n ?? 0;
}

export function deleteBean(db: SQLiteDatabase, id: number) {
  return db.runAsync('DELETE FROM coffee_beans WHERE id = ?', id);
}

// =====================================================================
// 購買紀錄（回購 = 對同一支豆子再新增一筆）
// =====================================================================

export type PurchaseInput = {
  purchasedAt: string; // YYYY-MM-DD
  weightG: number;
  price: number | null;
  shop: string;
  roastDate: string; // YYYY-MM-DD 或空字串
};

export function getPurchases(db: SQLiteDatabase, beanId: number) {
  return db.getAllAsync<BeanPurchase>(
    'SELECT * FROM bean_purchases WHERE bean_id = ? ORDER BY purchased_at DESC, id DESC',
    beanId,
  );
}

export function addPurchase(db: SQLiteDatabase, beanId: number, input: PurchaseInput) {
  return db.runAsync(
    `INSERT INTO bean_purchases (bean_id, purchased_at, weight_g, price, shop, roast_date)
     VALUES (?, ?, ?, ?, ?, ?)`,
    beanId,
    input.purchasedAt,
    input.weightG,
    input.price,
    orNull(input.shop),
    orNull(input.roastDate),
  );
}

export function deletePurchase(db: SQLiteDatabase, id: number) {
  return db.runAsync('DELETE FROM bean_purchases WHERE id = ?', id);
}

// =====================================================================
// 器具
// =====================================================================

export type EquipmentInput = {
  name: string;
  category: EquipmentCategory;
  brand: string;
  price: number | null;
  purchasedAt: string;
  isConsumable: boolean;
  notes: string;
};

export function getEquipmentList(db: SQLiteDatabase, archived: boolean) {
  return db.getAllAsync<Equipment>(
    'SELECT * FROM equipment_purchases WHERE is_archived = ? ORDER BY category, id DESC',
    archived ? 1 : 0,
  );
}

export function getEquipment(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<Equipment>('SELECT * FROM equipment_purchases WHERE id = ?', id);
}

export async function addEquipment(db: SQLiteDatabase, input: EquipmentInput) {
  const result = await db.runAsync(
    `INSERT INTO equipment_purchases (name, category, brand, price, purchased_at, is_consumable, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    input.name.trim(),
    input.category,
    orNull(input.brand),
    input.price,
    orNull(input.purchasedAt),
    input.isConsumable ? 1 : 0,
    orNull(input.notes),
  );
  return result.lastInsertRowId;
}

export function updateEquipment(db: SQLiteDatabase, id: number, input: EquipmentInput) {
  return db.runAsync(
    `UPDATE equipment_purchases
        SET name = ?, category = ?, brand = ?, price = ?, purchased_at = ?, is_consumable = ?, notes = ?
      WHERE id = ?`,
    input.name.trim(),
    input.category,
    orNull(input.brand),
    input.price,
    orNull(input.purchasedAt),
    input.isConsumable ? 1 : 0,
    orNull(input.notes),
    id,
  );
}

export function setEquipmentArchived(db: SQLiteDatabase, id: number, archived: boolean) {
  return db.runAsync(
    `UPDATE equipment_purchases
        SET is_archived = ?, archived_at = CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END
      WHERE id = ?`,
    archived ? 1 : 0,
    archived ? 1 : 0,
    id,
  );
}

export async function countBrewLogsForEquipment(db: SQLiteDatabase, id: number) {
  const row = await db.getFirstAsync<{ n: number }>(
    'SELECT COUNT(*) AS n FROM brew_logs WHERE equipment_id = ? OR grinder_id = ?',
    id,
    id,
  );
  return row?.n ?? 0;
}

export function deleteEquipment(db: SQLiteDatabase, id: number) {
  return db.runAsync('DELETE FROM equipment_purchases WHERE id = ?', id);
}

// =====================================================================
// 器材照片
// =====================================================================

export function getEquipmentPhotos(db: SQLiteDatabase, equipmentId: number) {
  return db.getAllAsync<EquipmentPhoto>(
    'SELECT id, equipment_id, filename FROM equipment_photos WHERE equipment_id = ? ORDER BY id',
    equipmentId,
  );
}

export function addEquipmentPhoto(db: SQLiteDatabase, equipmentId: number, filename: string) {
  return db.runAsync(
    'INSERT INTO equipment_photos (equipment_id, filename) VALUES (?, ?)',
    equipmentId,
    filename,
  );
}

export function deleteEquipmentPhoto(db: SQLiteDatabase, id: number) {
  return db.runAsync('DELETE FROM equipment_photos WHERE id = ?', id);
}

// 列表縮圖用：每件器材的第一張照片。回傳 { 器材id: 檔名 }
export async function getEquipmentCoverPhotos(db: SQLiteDatabase) {
  const rows = await db.getAllAsync<{ equipment_id: number; filename: string }>(
    // SQLite 的特性：用 MIN(id) 聚合時，其他欄位會取「id 最小那一列」的值
    'SELECT equipment_id, filename, MIN(id) FROM equipment_photos GROUP BY equipment_id',
  );
  const map: Record<number, string> = {};
  for (const r of rows) map[r.equipment_id] = r.filename;
  return map;
}

// =====================================================================
// 沖煮方式（自訂下拉選單）
// =====================================================================

export function getMethods(db: SQLiteDatabase) {
  return db.getAllAsync<BrewMethod>('SELECT id, name FROM brew_methods ORDER BY id');
}

// 名稱重複時（UNIQUE）回傳既有那筆的 id，不會報錯
export async function addMethod(db: SQLiteDatabase, name: string) {
  const clean = name.trim();
  await db.runAsync('INSERT OR IGNORE INTO brew_methods (name) VALUES (?)', clean);
  const row = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM brew_methods WHERE name = ?',
    clean,
  );
  return row!.id;
}

export async function countBrewLogsForMethod(db: SQLiteDatabase, id: number) {
  const row = await db.getFirstAsync<{ n: number }>(
    'SELECT COUNT(*) AS n FROM brew_logs WHERE method_id = ?',
    id,
  );
  return row?.n ?? 0;
}

export function deleteMethod(db: SQLiteDatabase, id: number) {
  return db.runAsync('DELETE FROM brew_methods WHERE id = ?', id);
}

// =====================================================================
// 沖煮紀錄
// =====================================================================

export type BrewInput = {
  beanId: number;
  methodId: number | null;
  equipmentId: number | null;
  grinderId: number | null;
  doseWeight: number;
  ratio: number;
  waterWeight: number;
  waterTemp: number | null;
  grindSetting: string;
  rating: number | null;
  flavor: Record<FlavorKey, number | null>;
  notes: string;
};

const BREW_DETAIL_SELECT = `
  SELECT l.*,
         b.origin  AS bean_origin,
         b.roaster AS bean_roaster,
         m.name    AS method_name,
         e.name    AS equipment_name,
         g.name    AS grinder_name
  FROM brew_logs l
  JOIN coffee_beans b            ON b.id = l.bean_id
  LEFT JOIN brew_methods m       ON m.id = l.method_id
  LEFT JOIN equipment_purchases e ON e.id = l.equipment_id
  LEFT JOIN equipment_purchases g ON g.id = l.grinder_id
`;

export function getBrewLogs(db: SQLiteDatabase) {
  return db.getAllAsync<BrewLogDetail>(
    `${BREW_DETAIL_SELECT} ORDER BY l.created_at DESC, l.id DESC`,
  );
}

export function getBrewLog(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<BrewLogDetail>(`${BREW_DETAIL_SELECT} WHERE l.id = ?`, id);
}

export function addBrewLog(db: SQLiteDatabase, input: BrewInput) {
  return db.runAsync(
    `INSERT INTO brew_logs
       (bean_id, method_id, equipment_id, grinder_id, dose_weight, ratio, water_weight,
        water_temp, grind_setting, rating, acidity, sweetness, bitterness, body, aftertaste, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    input.beanId,
    input.methodId,
    input.equipmentId,
    input.grinderId,
    input.doseWeight,
    input.ratio,
    input.waterWeight,
    input.waterTemp,
    orNull(input.grindSetting),
    input.rating,
    input.flavor.acidity,
    input.flavor.sweetness,
    input.flavor.bitterness,
    input.flavor.body,
    input.flavor.aftertaste,
    orNull(input.notes),
  );
}

export function updateBrewLog(db: SQLiteDatabase, id: number, input: BrewInput) {
  return db.runAsync(
    `UPDATE brew_logs SET
        bean_id = ?, method_id = ?, equipment_id = ?, grinder_id = ?, dose_weight = ?, ratio = ?,
        water_weight = ?, water_temp = ?, grind_setting = ?, rating = ?, acidity = ?, sweetness = ?,
        bitterness = ?, body = ?, aftertaste = ?, notes = ?
      WHERE id = ?`,
    input.beanId,
    input.methodId,
    input.equipmentId,
    input.grinderId,
    input.doseWeight,
    input.ratio,
    input.waterWeight,
    input.waterTemp,
    orNull(input.grindSetting),
    input.rating,
    input.flavor.acidity,
    input.flavor.sweetness,
    input.flavor.bitterness,
    input.flavor.body,
    input.flavor.aftertaste,
    orNull(input.notes),
    id,
  );
}

export function deleteBrewLog(db: SQLiteDatabase, id: number) {
  return db.runAsync('DELETE FROM brew_logs WHERE id = ?', id);
}
