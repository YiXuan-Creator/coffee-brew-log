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
  adjusted_g: number; // 手動校正的累計差額（可為負）
  adjustment_count: number;
  purchase_count: number;
  last_purchased_at: string | null;
};

// 庫存 = 累計購買 + 手動校正 − 沖煮用掉。全 App 只用這一個算法，各畫面不要自己算。
// 為什麼用「校正」而不是直接蓋掉庫存數字？因為庫存是算出來的，不是存起來的；
// 校正記成一筆差額，之後新的購買和沖煮還是會正確地加減上去，也可以看到歷史、撤銷。
export const stockOf = (b: BeanWithStock) =>
  Math.round((b.purchased_g + b.adjusted_g - b.used_g) * 10) / 10;

// 有購買紀錄或有校正紀錄，才算「有庫存資料」
export const hasStockData = (b: BeanWithStock) => b.purchase_count > 0 || b.adjustment_count > 0;

export type StockAdjustment = {
  id: number;
  bean_id: number;
  delta_g: number;
  note: string | null;
  created_at: string;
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

// 器材頁的大分類：每個大分類包含哪些 category。手沖壺、濾紙、其他先合併成「其他」，避免已建檔的資料找不到
export const GEAR_GROUPS = [
  { key: 'grinder', title: '磨豆機', categories: ['grinder'] },
  { key: 'dripper', title: '濾杯', categories: ['dripper'] },
  { key: 'scale', title: '磅秤', categories: ['scale'] },
  { key: 'other', title: '其他', categories: ['kettle', 'filter', 'other'] },
] as const;
export type GearGroupKey = (typeof GEAR_GROUPS)[number]['key'];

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
  sort_order: number;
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
// v5 匯入用：手上已有的濾杯清單（只在同名器具不存在時才新增，重跑不會重複）
// =====================================================================

const PALATTI_NOTE = '全陶瓷萬能濾杯系列，上座與底座可跟其他 palatti 款式互換。';

const SEED_DRIPPERS: { name: string; brand: string; notes?: string }[] = [
  { name: 'Palatti Mist', brand: 'Palatti', notes: `${PALATTI_NOTE}寬螺旋肋條、大開口，流速偏快，可搭 V60 錐形濾紙。` },
  { name: 'Palatti Dune', brand: 'Palatti', notes: `${PALATTI_NOTE}同心圓波浪肋紋、平底 5 孔，流速中等，用 185／155 平底濾紙。` },
  { name: 'Palatti Terra 大地', brand: 'Palatti', notes: `${PALATTI_NOTE}垂直肋條、三孔梯形底座，流速慢，用 palatti 102 濾紙。` },
  { name: 'HARIO V60 01 白色陶瓷', brand: 'HARIO' },
  { name: '泰摩 Timemore 冰瞳 01 樹脂', brand: '泰摩 Timemore' },
  { name: 'KONO 名門樹脂濾杯', brand: 'KONO' },
  { name: 'HARIO 無限濾杯（Switch 版上座）', brand: 'HARIO' },
  { name: 'HARIO Switch 浸泡式濾杯（陶作坊版）', brand: 'HARIO' },
  { name: 'KADOU × Hasami 星芒濾杯 M1（波佐見燒）', brand: 'KADOU 珈堂' },
  { name: 'HARIO V60 NEO 02 樹脂濾杯（琥珀色）', brand: 'HARIO', notes: '附可拆式矽膠底座。' },
  { name: 'HARIO V60 α Tritan 樹脂濾杯（黑墨綠）', brand: 'HARIO' },
  { name: 'Origami 摺紙濾杯 01（灰色陶瓷）', brand: 'Origami', notes: '附木質托盤。' },
  { name: 'HARIO V60 α 蛇紋錐形凹肋陶瓷濾杯（釉黑限定版）', brand: 'HARIO' },
  { name: 'HARIO × Tri-Up FLOW Dripper 流動濾杯 02（陶作坊老岩泥版）', brand: 'HARIO' },
  { name: 'Brewista V60 淡藍冰裂釉陶瓷', brand: 'Brewista' },
  { name: 'KADOU 珈堂 星芒濾杯 M1 錐形（白瓷／骨瓷版）', brand: 'KADOU 珈堂' },
  { name: 'Kalita 波佐見燒 102', brand: 'Kalita' },
];

// v7 匯入用：手上已有的磨豆機與磅秤（同樣只在同名器材不存在時才新增）
const SEED_GRINDERS_AND_SCALES: { name: string; brand: string; category: 'grinder' | 'scale' }[] = [
  { name: '小飛馬 601N', brand: '小飛馬', category: 'grinder' },
  { name: '1Zpresso ZP6', brand: '1Zpresso', category: 'grinder' },
  { name: 'Pearl Model S', brand: 'Acaia', category: 'scale' },
  { name: '泰摩 Timemore 黑鏡 Basic 2', brand: '泰摩 Timemore', category: 'scale' },
];

// =====================================================================
// 資料庫版本管理
// 每次改資料表結構就把 DB_VERSION +1，並在 migrate 裡補一段「從上一版升級」的程式。
// 已經有資料的手機會只跑缺的那幾段，資料不會被洗掉。
// =====================================================================

export const DB_VERSION = 7;

export async function migrateDbIfNeeded(db: SQLiteDatabase) {
  // foreign_keys 是「每次連線」都要開的設定，所以放在版本檢查之前
  await db.execAsync('PRAGMA foreign_keys = ON;');

  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let current = row?.user_version ?? 0;
  if (current >= DB_VERSION) return;
  const isUpgrade = current > 0; // 全新安裝不匯入個人清單，只有手機上已有資料庫的升級才匯入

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

  if (current === 3) {
    await db.execAsync(`
      -- 手動校正庫存：每次記一筆「差額」（正數＝實際比算出來的多，負數＝少）
      CREATE TABLE stock_adjustments (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        bean_id    INTEGER NOT NULL REFERENCES coffee_beans(id) ON DELETE CASCADE,
        delta_g    REAL NOT NULL,
        note       TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX idx_stock_adjustments_bean ON stock_adjustments(bean_id);
    `);
    current = 4;
  }

  if (current === 4) {
    for (const d of isUpgrade ? SEED_DRIPPERS : []) {
      await db.runAsync(
        `INSERT INTO equipment_purchases (name, category, brand, notes)
         SELECT ?, 'dripper', ?, ?
          WHERE NOT EXISTS (SELECT 1 FROM equipment_purchases WHERE name = ?)`,
        d.name,
        d.brand,
        d.notes ?? null,
        d.name,
      );
    }
    current = 5;
  }

  if (current === 5) {
    await db.execAsync(`
      -- 器材顯示順序：手動排序用，數字小的排前面。原有器材先照建立順序排
      ALTER TABLE equipment_purchases ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;
      UPDATE equipment_purchases SET sort_order = id;
    `);
    current = 6;
  }

  if (current === 6) {
    for (const d of isUpgrade ? SEED_GRINDERS_AND_SCALES : []) {
      await db.runAsync(
        `INSERT INTO equipment_purchases (name, category, brand, sort_order)
         SELECT ?, ?, ?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM equipment_purchases)
          WHERE NOT EXISTS (SELECT 1 FROM equipment_purchases WHERE name = ?)`,
        d.name,
        d.category,
        d.brand,
        d.name,
      );
    }
    current = 7;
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

// 豆子 + 庫存統計。列表和單支查詢共用同一段，避免兩邊算法不一致。
const BEAN_STOCK_SELECT = `
  SELECT b.*,
    COALESCE((SELECT SUM(weight_g)    FROM bean_purchases   WHERE bean_id = b.id), 0) AS purchased_g,
    COALESCE((SELECT SUM(dose_weight) FROM brew_logs        WHERE bean_id = b.id), 0) AS used_g,
    COALESCE((SELECT SUM(delta_g)     FROM stock_adjustments WHERE bean_id = b.id), 0) AS adjusted_g,
    (SELECT COUNT(*)          FROM stock_adjustments WHERE bean_id = b.id) AS adjustment_count,
    (SELECT COUNT(*)          FROM bean_purchases    WHERE bean_id = b.id) AS purchase_count,
    (SELECT MAX(purchased_at) FROM bean_purchases    WHERE bean_id = b.id) AS last_purchased_at
  FROM coffee_beans b
`;

export function getBeansWithStock(db: SQLiteDatabase, archived: boolean) {
  return db.getAllAsync<BeanWithStock>(
    `${BEAN_STOCK_SELECT} WHERE b.is_archived = ? ORDER BY b.id DESC`,
    archived ? 1 : 0,
  );
}

export async function getBean(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<BeanWithStock>(`${BEAN_STOCK_SELECT} WHERE b.id = ?`, id);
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
// 手動校正庫存
// =====================================================================

export function getAdjustments(db: SQLiteDatabase, beanId: number) {
  return db.getAllAsync<StockAdjustment>(
    'SELECT * FROM stock_adjustments WHERE bean_id = ? ORDER BY created_at DESC, id DESC',
    beanId,
  );
}

// 輸入「現在實際剩多少克」，由程式算出和目前庫存的差額並記一筆校正。
// 差額是 0（本來就一樣）就不記，回傳 0；否則回傳記下的差額。
export async function setRemainingStock(
  db: SQLiteDatabase,
  beanId: number,
  actualG: number,
  note: string,
) {
  const bean = await getBean(db, beanId);
  if (!bean) throw new Error('找不到這支豆子');
  const delta = Math.round((actualG - stockOf(bean)) * 10) / 10;
  if (delta === 0) return 0;
  await db.runAsync(
    'INSERT INTO stock_adjustments (bean_id, delta_g, note) VALUES (?, ?, ?)',
    beanId,
    delta,
    orNull(note),
  );
  return delta;
}

export function deleteAdjustment(db: SQLiteDatabase, id: number) {
  return db.runAsync('DELETE FROM stock_adjustments WHERE id = ?', id);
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
    'SELECT * FROM equipment_purchases WHERE is_archived = ? ORDER BY sort_order, id',
    archived ? 1 : 0,
  );
}

export function getEquipment(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<Equipment>('SELECT * FROM equipment_purchases WHERE id = ?', id);
}

export async function addEquipment(db: SQLiteDatabase, input: EquipmentInput) {
  const result = await db.runAsync(
    `INSERT INTO equipment_purchases (name, category, brand, price, purchased_at, is_consumable, notes, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM equipment_purchases))`,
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

// 手動排序：拖曳完成後，把這一批器材依新的順序存回去。
// 做法是把它們「原本佔用的順序值」由小到大重新分配給新的排列，所以不會跟其他器材的順序值撞在一起。
export async function saveEquipmentOrder(db: SQLiteDatabase, orderedIds: number[]) {
  if (orderedIds.length < 2) return;
  const placeholders = orderedIds.map(() => '?').join(',');
  const rows = await db.getAllAsync<{ id: number; sort_order: number }>(
    `SELECT id, sort_order FROM equipment_purchases WHERE id IN (${placeholders})`,
    ...orderedIds,
  );
  const slots = rows.map((r) => r.sort_order).sort((a, b) => a - b);
  if (slots.length !== orderedIds.length) return; // 有 id 找不到就不動，避免排壞
  for (let i = 0; i < orderedIds.length; i++) {
    await db.runAsync('UPDATE equipment_purchases SET sort_order = ? WHERE id = ?', slots[i], orderedIds[i]);
  }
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

// 每個 category 的件數：active＝使用中，total＝含已封存（用來決定「其他」要不要顯示）
export async function getEquipmentCounts(db: SQLiteDatabase) {
  const rows = await db.getAllAsync<{ category: string; active: number; total: number }>(
    `SELECT category, SUM(CASE WHEN is_archived = 0 THEN 1 ELSE 0 END) AS active, COUNT(*) AS total
       FROM equipment_purchases GROUP BY category`,
  );
  const map: Record<string, { active: number; total: number }> = {};
  for (const r of rows) map[r.category] = { active: r.active, total: r.total };
  return map;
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
