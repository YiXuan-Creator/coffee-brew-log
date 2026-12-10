import * as SecureStore from 'expo-secure-store';

import { ROAST_LEVELS, isValidDateString } from '@/lib/format';

// ---- API Key：只存在這支手機的安全儲存區（Android Keystore），不會寫進程式碼或資料庫 ----
const KEY_NAME = 'gemini_api_key';
export const getApiKey = () => SecureStore.getItemAsync(KEY_NAME);
export const saveApiKey = (key: string) => SecureStore.setItemAsync(KEY_NAME, key.trim());
export const clearApiKey = () => SecureStore.deleteItemAsync(KEY_NAME);

// ---- 辨識來源：Gemini（雲端）或 LM Studio（你自己電腦上的模型）----
export type ScanProvider = 'gemini' | 'lmstudio';
const PROVIDER_KEY = 'scan_provider';
const LM_URL_KEY = 'lmstudio_url';
const LM_MODEL_KEY = 'lmstudio_model';

export async function getProvider(): Promise<ScanProvider> {
  return (await SecureStore.getItemAsync(PROVIDER_KEY)) === 'lmstudio' ? 'lmstudio' : 'gemini';
}
export const setProvider = (p: ScanProvider) => SecureStore.setItemAsync(PROVIDER_KEY, p);

// 網址只留 http(s)://主機:埠號。使用者常會多貼結尾的 / 或 /v1，這裡一併清掉。
export function normalizeBaseUrl(input: string) {
  let url = input.trim();
  if (url === '') return '';
  if (!/^https?:\/\//i.test(url)) url = `http://${url}`;
  return url.replace(/\/+$/, '').replace(/\/v1$/i, '');
}

export async function getLmStudio() {
  return {
    url: (await SecureStore.getItemAsync(LM_URL_KEY)) ?? '',
    model: (await SecureStore.getItemAsync(LM_MODEL_KEY)) ?? '',
  };
}
export async function saveLmStudio(url: string, model: string) {
  await SecureStore.setItemAsync(LM_URL_KEY, normalizeBaseUrl(url));
  await SecureStore.setItemAsync(LM_MODEL_KEY, model.trim());
}

export type ScanConfig =
  | { provider: 'gemini'; apiKey: string }
  | { provider: 'lmstudio'; baseUrl: string; model: string };

// 目前選的辨識來源如果還沒設定完整就回傳 null，畫面會引導使用者去設定頁
export async function getScanConfig(): Promise<ScanConfig | null> {
  if ((await getProvider()) === 'lmstudio') {
    const { url, model } = await getLmStudio();
    return url ? { provider: 'lmstudio', baseUrl: url, model } : null;
  }
  const apiKey = await getApiKey();
  return apiKey ? { provider: 'gemini', apiKey } : null;
}

// 依序嘗試這幾個模型。第一個是穩定版、支援圖片、有免費層的輕量模型，讀包裝袋文字綽綽有餘；
// 如果它不存在（HTTP 404，例如 Google 日後下架了），就自動改用下一個。
// 想換模型只要改這個清單。
const MODELS = ['gemini-3.1-flash-lite', 'gemini-3.5-flash'];

export type ScanResult = {
  origin: string | null;
  roaster: string | null;
  process: string | null;
  roastLevel: string | null;
  roastDate: string | null;
  weightG: number | null;
  notes: string | null;
};

const PROMPT = `這是一張咖啡豆包裝袋的照片。請讀出袋子上印的資訊，只回傳一個 JSON 物件，不要有任何其他文字或說明：
{
  "origin": 產地與豆名，例如 "衣索比亞 耶加雪菲 G1"，
  "roaster": 烘焙商或品牌名稱，
  "process": 處理法，例如 "水洗"、"日曬"、"蜜處理"、"厭氧"，
  "roast_level": 烘焙度，只能是 "淺焙"、"中淺焙"、"中焙"、"中深焙"、"深焙" 其中之一，
  "roast_date": 烘焙日期，格式 YYYY-MM-DD，
  "weight_g": 淨重，只要公克的數字，
  "notes": 袋上標示的風味描述，例如 "莓果、茉莉花、蜂蜜"
}
袋上沒有印、或看不清楚的欄位一律填 null，不要猜測或補完。`;

const asText = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);

// 模型的回覆「應該」是純 JSON，但偶爾會夾帶說明文字，所以先抓出第一個 { 到最後一個 }。
// 每個欄位也都再檢查一次格式，格式不對就當作沒讀到，不要把怪東西塞進表單。
export function parseScanReply(reply: string): ScanResult {
  const start = reply.indexOf('{');
  const end = reply.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('辨識結果的格式不對，請再試一次');
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(reply.slice(start, end + 1));
  } catch {
    throw new Error('辨識結果的格式不對，請再試一次');
  }

  const roastLevel = asText(raw.roast_level);
  const roastDate = asText(raw.roast_date);
  const weight = typeof raw.weight_g === 'number' ? raw.weight_g : Number(raw.weight_g);

  return {
    origin: asText(raw.origin),
    roaster: asText(raw.roaster),
    process: asText(raw.process),
    roastLevel: roastLevel && ROAST_LEVELS.includes(roastLevel) ? roastLevel : null,
    roastDate: roastDate && isValidDateString(roastDate) ? roastDate : null,
    weightG: Number.isFinite(weight) && weight > 0 ? weight : null,
    notes: asText(raw.notes),
  };
}

// 呼叫單一模型。成功回傳模型的文字回覆；失敗丟出帶中文說明的 Error。
// 404 以特殊的 ModelNotFound 丟出，讓外層可以改試下一個模型。
class ModelNotFound extends Error {}

async function callModel(model: string, imageBase64: string, apiKey: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);

  let res: Response;
  try {
    res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          // Key 放在標頭而不是網址裡，網址常會被記錄下來
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { inline_data: { mime_type: 'image/jpeg', data: imageBase64 } },
                { text: PROMPT },
              ],
            },
          ],
          generationConfig: {
            // 要求直接回 JSON，比靠提示詞叮嚀穩定；temperature 0 讓同一張圖每次讀出一樣的結果
            response_mime_type: 'application/json',
            temperature: 0,
            // 新一代模型會先「思考」，思考用掉的字數也算在上限內，所以上限要抓寬，避免答案被截斷
            maxOutputTokens: 4096,
          },
        }),
        signal: controller.signal,
      },
    );
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') {
      throw new Error('辨識逾時了，請檢查網路後再試一次');
    }
    throw new Error('無法連線，請檢查手機的網路');
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    let message = '';
    try {
      message = (await res.json())?.error?.message ?? '';
    } catch {
      // 回應不是 JSON 就算了，只顯示狀態碼
    }
    if (res.status === 404) throw new ModelNotFound(model);
    // Gemini 的 Key 無效是回 400（訊息含 API key not valid），沒有權限則是 403
    if (res.status === 403 || (res.status === 400 && /api key/i.test(message))) {
      throw new Error('API Key 不正確或沒有權限，請重新貼上');
    }
    if (res.status === 429) throw new Error('免費額度用完或請求太頻繁，請稍後再試');
    throw new Error(`辨識失敗（${res.status}）${message ? `：${message}` : ''}`);
  }

  const data = await res.json();
  const parts: { text?: string }[] = data?.candidates?.[0]?.content?.parts ?? [];
  const text = parts.map((p) => p.text ?? '').join('');
  if (text.trim() === '') {
    // 沒有文字通常是被安全過濾擋掉，或回覆被截斷
    const reason = data?.promptFeedback?.blockReason ?? data?.candidates?.[0]?.finishReason;
    throw new Error(`模型沒有回覆內容${reason ? `（${reason}）` : ''}，請換張照片再試一次`);
  }
  return text;
}

// ---- LM Studio（OpenAI 相容 API）----
// 本機模型比雲端慢很多，逾時放寬到兩分鐘。
async function callLmStudio(
  baseUrl: string,
  model: string,
  imageBase64: string,
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120_000);

  let res: Response;
  try {
    res = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        // 沒填模型名稱就不送 model，LM Studio 會用目前載入的那個
        ...(model ? { model } : {}),
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: PROMPT },
              { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${imageBase64}` } },
            ],
          },
        ],
        temperature: 0,
        // 有「思考」功能的模型（例如 Gemma 4）思考用掉的字數也算在上限內，上限太小答案會被截斷
        max_tokens: 4096,
        stream: false,
      }),
      signal: controller.signal,
    });
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') {
      throw new Error('LM Studio 兩分鐘內沒有回應，模型可能太大或還在載入，請稍後再試');
    }
    throw new Error(
      '連不到 LM Studio。請確認：電腦和手機在同一個 Wi-Fi、LM Studio 的伺服器已啟動並開啟「在區域網路提供服務」、網址正確',
    );
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    let message = '';
    try {
      const body = await res.json();
      message = body?.error?.message ?? body?.error ?? '';
      if (typeof message !== 'string') message = JSON.stringify(message);
    } catch {
      // 回應不是 JSON 就只顯示狀態碼
    }
    throw new Error(`LM Studio 回報錯誤（${res.status}）${message ? `：${message}` : ''}`);
  }

  const data = await res.json();
  const text: string = data?.choices?.[0]?.message?.content ?? '';
  if (text.trim() === '') throw new Error('模型沒有回覆內容，請換張照片或換個模型再試一次');
  return text;
}

// 設定頁的「測試連線」：列出 LM Studio 上的模型
export async function testLmStudio(baseUrl: string): Promise<string[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const res = await fetch(`${normalizeBaseUrl(baseUrl)}/v1/models`, { signal: controller.signal });
    if (!res.ok) throw new Error(`伺服器回應 ${res.status}`);
    const data = await res.json();
    return (data?.data ?? []).map((m: { id: string }) => m.id);
  } catch (e) {
    if (e instanceof Error && /^伺服器回應/.test(e.message)) throw e;
    throw new Error(
      '連不到。請確認電腦和手機在同一個 Wi-Fi、LM Studio 伺服器已啟動並開啟「在區域網路提供服務」、網址正確',
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function scanBeanBag(imageBase64: string, config: ScanConfig): Promise<ScanResult> {
  if (config.provider === 'lmstudio') {
    return parseScanReply(await callLmStudio(config.baseUrl, config.model, imageBase64));
  }
  for (const model of MODELS) {
    try {
      return parseScanReply(await callModel(model, imageBase64, config.apiKey));
    } catch (e) {
      if (e instanceof ModelNotFound) continue; // 這個模型不存在，試下一個
      throw e;
    }
  }
  throw new Error('找不到可用的 Gemini 模型，請回報給我更新模型名稱');
}
