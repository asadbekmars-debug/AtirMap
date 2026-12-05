// Do'kon saytlaridan katalog yig'ish uchun umumiy yordamchilar.
// Qoidalar: faqat robots.txt ruxsat bergan sahifalar, so'rovlar orasida pauza, bir vaqtda bitta so'rov.
const fs = require("fs");
const path = require("path");

const RAW_DIR = path.join(__dirname, "..", "..", "data", "raw");
const USER_AGENT = "Mozilla/5.0 (compatible; AtirMapCatalog/1.0; narx solishtirish katalogi)";
const DEFAULT_DELAY_MS = 1500;

const sleep = ms => new Promise(r => setTimeout(r, ms));
let lastRequestAt = 0;

async function politeFetch(url, { delayMs = DEFAULT_DELAY_MS, retries = 2, asJson = false } = {}) {
  const wait = lastRequestAt + delayMs - Date.now();
  if (wait > 0) await sleep(wait);
  for (let attempt = 0; ; attempt++) {
    lastRequestAt = Date.now();
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, "Accept-Language": "uz,ru;q=0.8,en;q=0.6" },
        signal: AbortSignal.timeout(30000),
      });
      if (res.status === 404) return null;
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return asJson ? await res.json() : await res.text();
    } catch (err) {
      if (attempt >= retries) { console.warn(`  ! ${url}: ${err.message}`); return null; }
      await sleep(5000 * (attempt + 1)); // xato bo'lsa sekinlashamiz
    }
  }
}

function decodeEntities(s) {
  return String(s || "")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n))
    .replace(/\s+/g, " ").trim();
}

function parsePrice(s) {
  if (s == null) return null;
  const n = Number(String(s).replace(/[^\d.,]/g, "").replace(/[.,](\d{2})$/, "").replace(/[.,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

// Nomdan hajmni ajratish: "Sauvage EDP 100ml" -> "100 ml"
function extractVolume(name) {
  const m = String(name).match(/(\d{1,4}(?:[.,]\d)?)\s?(ml|мл)\b/i);
  return m ? `${m[1].replace(",", ".")} ml` : "";
}

// Nomdan jinsni ajratish. Aniq bo'lmasa — bo'sh qoldiriladi (taxmin qilinmaydi)
function guessGender(text) {
  const t = String(text).toLowerCase();
  if (/\b(unisex|uniseks|унисекс)\b/.test(t)) return "Uniseks";
  if (/\b(pour homme|for him|homme|men|man|uomo|erkak|мужск)/.test(t)) return "Erkaklar";
  if (/\b(pour femme|for her|femme|women|woman|donna|ayol|женск)/.test(t)) return "Ayollar";
  return "";
}

// Ma'lum brendlar ro'yxati bo'yicha nom boshidan brendni ajratish
function splitBrand(fullName, brands) {
  const lower = fullName.toLowerCase();
  const found = brands
    .filter(b => lower.startsWith(b.toLowerCase() + " ") || lower === b.toLowerCase())
    .sort((a, b) => b.length - a.length)[0];
  if (found) return { brand: found, name: fullName.slice(found.length).trim() || fullName };
  return { brand: "", name: fullName };
}

function absUrl(href, base) {
  try { return new URL(href, base).href; } catch { return ""; }
}

function saveRaw(shopId, items, meta = {}) {
  fs.mkdirSync(RAW_DIR, { recursive: true });
  const seen = new Set();
  const clean = items.filter(p => {
    if (!p.name || !p.price || !p.url || seen.has(p.url)) return false;
    seen.add(p.url);
    return true;
  });
  const file = path.join(RAW_DIR, `${shopId}.json`);
  fs.writeFileSync(file, JSON.stringify({ shopId, fetchedAt: new Date().toISOString(), ...meta, count: clean.length, items: clean }, null, 1));
  console.log(`✓ ${shopId}: ${clean.length} ta mahsulot -> ${path.relative(process.cwd(), file)}`);
  return clean;
}

module.exports = { politeFetch, decodeEntities, parsePrice, extractVolume, guessGender, splitBrand, absUrl, saveRaw, sleep };
