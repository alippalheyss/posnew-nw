import { translateEnglishToDhivehi } from '@/utils/dhivehiTranslator';

export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
const FALLBACK_GEMINI_MODELS = ['gemini-3.6-flash', 'gemini-3.5-flash-lite'];
const TRANSLATION_CACHE_KEY = 'pos_dhivehi_translation_cache';
const THAANA_REGEX = /[\u0780-\u07BF]/;

export interface TranslatableProductItem {
  id: string;
  name: string;
}

export function normalizeTranslationKey(text: string): string {
  return (text || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function loadTranslationCache(): Record<string, string> {
  try {
    const raw = localStorage.getItem(TRANSLATION_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveTranslationCache(entries: Record<string, string>): void {
  try {
    const existing = loadTranslationCache();
    let changed = false;
    for (const [k, v] of Object.entries(entries)) {
      const nk = normalizeTranslationKey(k);
      if (nk && v && v.trim() && THAANA_REGEX.test(v) && existing[nk] !== v.trim()) {
        existing[nk] = v.trim();
        changed = true;
      }
    }
    if (changed) {
      localStorage.setItem(TRANSLATION_CACHE_KEY, JSON.stringify(existing));
    }
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Returns only verified Gemini-translated entries from the persistent local cache.
 * Does NOT seed from existing products so old non-Gemini/local dictionary translations
 * can still be upgraded by Gemini.
 */
export function buildTranslationMemory(
  _existingProducts?: Array<{ name_en?: string; name_dv?: string }>
): Record<string, string> {
  return loadTranslationCache();
}

const SYSTEM_INSTRUCTION = `You are an expert Maldivian retail & supermarket translator converting English product names into natural Dhivehi (Thaana script).

Rules:
1. ALWAYS write brand names naturally in Dhivehi (Thaana script) based on how Maldivians pronounce them. Examples:
   - "Colgate" -> "ކޮލްގޭޓް"
   - "Coca-Cola" -> "ކޮކާ ކޯލާ"
   - "Alpro" -> "އަލްޕްރޯ"
   - "Garnier" -> "ގާނިއަރ"
   - "Maggi" -> "މެގީ"
   - "Nescafe" -> "ނެސްކެފޭ"
   - "Pepsi" -> "ޕެޕްސީ"
   - "KitKat" -> "ކިޓްކެޓް"
   - "Lifebuoy" -> "ލައިފްބޯއި"
   - "Anchor" -> "އެންކަރ"
   - "Indomie" -> "އިންޑޯމީ"
   - "Pringles" -> "ޕްރިންގަލްސް"
2. Translate product types, flavours, and descriptors into natural everyday Maldivian Dhivehi (e.g. "Condensed Milk" -> "ގެރިކިރު", "Fresh Milk" -> "ތާޒާ ކިރު", "Dishwash Liquid" -> "ތަށިދޮންނަ ދިޔާ", "Toothpaste" -> "ދަތްއުނގުޅާ ބޭސް", "Shampoo" -> "ޝޭމްޕޫ", "Canned Tuna" -> "މަސްދަޅު").
3. Keep numbers intact and convert units cleanly:
   - kg -> ކގ
   - g / gm / gr -> ގްރާމް
   - l / ltr -> ލީޓަރު
   - ml -> އެމްއެލް
   - pcs / pc -> އެތި
   - pkt -> ޕެކެޓް
   - btl -> ފުޅި
   - ctn -> ކޭސް
4. Use correct Thaana spelling with proper sukun (ް) and alifu vowel carriers (އ). Do NOT leave English words or letters in the output (except pack multipliers like "6x").
5. Return ONLY a valid JSON object mapping each input product "id" string to its translated Dhivehi string. No markdown, no explanations.`;

async function callGeminiWithRetry(
  url: string,
  body: Record<string, any>,
  maxRetries = 2
): Promise<any> {
  let attempt = 0;
  while (true) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (res.ok) {
      return await res.json();
    }

    if ((res.status === 429 || res.status >= 500) && attempt < maxRetries) {
      attempt++;
      const delayMs = 2000 * attempt;
      await new Promise((r) => setTimeout(r, delayMs));
      continue;
    }

    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini API error (${res.status}): ${errText || res.statusText}`);
  }
}

/**
 * Translates a batch of unique product names (recommended 40-50 per call) using Gemini AI,
 * automatically saving results to the persistent local translation memory cache.
 */
export async function translateProductsBatchWithGemini(
  items: TranslatableProductItem[],
  apiKey: string,
  model?: string
): Promise<Record<string, string>> {
  const cleanKey = (apiKey || '').trim();
  if (!cleanKey || items.length === 0) return {};

  const primaryModel = (model || DEFAULT_GEMINI_MODEL).trim() || DEFAULT_GEMINI_MODEL;
  const candidateModels = Array.from(new Set([primaryModel, ...FALLBACK_GEMINI_MODELS]));

  // Deduplicate identical names within the batch so Gemini only translates each unique string once
  const uniqueKeyToId = new Map<string, string>();
  const payloadMap: Record<string, string> = {};
  const itemKeyMap: Record<string, string> = {};

  for (const item of items) {
    const nk = normalizeTranslationKey(item.name);
    if (!nk) continue;
    itemKeyMap[item.id] = nk;
    if (!uniqueKeyToId.has(nk)) {
      uniqueKeyToId.set(nk, item.id);
      payloadMap[item.id] = item.name.trim();
    }
  }

  if (Object.keys(payloadMap).length === 0) return {};

  const requestBody = {
    system_instruction: {
      parts: [{ text: SYSTEM_INSTRUCTION }],
    },
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `Translate each product name in this JSON object into Dhivehi (Thaana). Return a JSON object with the exact same keys:\n${JSON.stringify(
              payloadMap
            )}`,
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: 'application/json',
    },
  };

  let data: any = null;
  let lastError: any = null;
  for (const candidateModel of candidateModels) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      candidateModel
    )}:generateContent?key=${encodeURIComponent(cleanKey)}`;
    try {
      data = await callGeminiWithRetry(url, requestBody, candidateModel === candidateModels[candidateModels.length - 1] ? 2 : 1);
      break;
    } catch (err: any) {
      lastError = err;
      const msg = String(err?.message || '');
      const isRetryableModelErr = msg.includes('(503)') || msg.includes('(429)') || msg.includes('(404)') || msg.includes('(500)');
      if (!isRetryableModelErr) throw err;
      console.warn(`Gemini model ${candidateModel} unavailable, trying fallback...`, msg);
    }
  }
  if (!data) {
    throw lastError || new Error('All Gemini models returned unavailable');
  }
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('Empty response from Gemini API');
  }

  const cleanedJson = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const parsed = JSON.parse(cleanedJson);
  const newCacheEntries: Record<string, string> = {};
  const resultByNormKey: Record<string, string> = {};

  for (const [nk, repId] of uniqueKeyToId.entries()) {
    const val = parsed?.[repId];
    if (typeof val === 'string' && val.trim()) {
      resultByNormKey[nk] = val.trim();
      newCacheEntries[nk] = val.trim();
    }
  }

  if (Object.keys(newCacheEntries).length > 0) {
    saveTranslationCache(newCacheEntries);
  }

  const result: Record<string, string> = {};
  for (const item of items) {
    const nk = itemKeyMap[item.id];
    if (nk && resultByNormKey[nk]) {
      result[item.id] = resultByNormKey[nk];
    }
  }
  return result;
}

/**
 * Translates a single product name:
 * 1. When a Gemini API key is set, checks ONLY the Gemini translation cache first (0 API usage).
 * 2. Calls Gemini AI if not yet translated by Gemini, and caches the result for future reuse.
 * 3. Falls back to the local Dhivehi dictionary/transliterator if offline or no key is set.
 */
export async function translateSingleProductWithGemini(
  englishName: string,
  apiKey?: string,
  model?: string,
  _existingProducts?: Array<{ name_en?: string; name_dv?: string }>
): Promise<{ text: string; source: 'cache' | 'gemini' | 'local' }> {
  const cleanName = (englishName || '').trim();
  if (!cleanName) return { text: '', source: 'local' };

  const cleanKey = (apiKey || '').trim();
  const normKey = normalizeTranslationKey(cleanName);

  // 1. Check ONLY real Gemini-saved translations first (saves API quota)
  if (cleanKey && normKey) {
    const cache = loadTranslationCache();
    if (cache[normKey]) {
      return { text: cache[normKey], source: 'cache' };
    }
  }

  if (!cleanKey) {
    return { text: translateEnglishToDhivehi(cleanName), source: 'local' };
  }

  try {
    const res = await translateProductsBatchWithGemini(
      [{ id: 'item', name: cleanName }],
      cleanKey,
      model
    );
    if (res.item) {
      return { text: res.item, source: 'gemini' };
    }
  } catch (err) {
    console.warn('Gemini translation fallback to local engine:', err);
  }

  return { text: translateEnglishToDhivehi(cleanName), source: 'local' };
}
