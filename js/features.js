/* AtirMap — narx solishtirish, eng yaqin do'kon, xavfsizlik yordamchilari */

// Foydalanuvchi kiritgan matnni HTML ichiga xavfsiz qo'yish uchun
function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ---------- Narxlarni solishtirish ----------
// Bir xil atirni turli do'konlarda topish. Nomdan konsentratsiya (EDP/EDT...) va hajm (100 ml) ajratiladi:
// "For Her Pure Musc EDP 100ml" -> { base: "for her pure musc", conc: "edp", vol: 100 }
// Mos deb hisoblanadi: brend va asosiy nom bir xil, konsentratsiya va hajm bir xil yoki biri noma'lum.
const CONC_RULES = [
  [/\b(extrait de parfum|extrait)\b/g, "extrait"],
  [/\b(eau de parfum|edp|парфюмерная вода)\b/g, "edp"],
  [/\b(eau de toilette|edt|туалетная вода)\b/g, "edt"],
  [/\b(eau de cologne|edc|cologne|одеколон)\b/g, "edc"],
  [/\b(le parfum|parfum|духи)\b/g, "parfum"],
];

function normalizeText(str) {
  return String(str || "").toLowerCase().replace(/[’'`´]/g, "").replace(/&/g, " and ");
}

function perfumeKey(p) {
  if (p._key) return p._key;
  let s = normalizeText(p.name);
  let vol = 0;
  s = s.replace(/(\d{1,4}(?:[.,]\d)?)\s?(ml|мл)\b/g, (m, n) => { vol = vol || parseFloat(n.replace(",", ".")); return " "; });
  if (!vol && p.volume && /^\d+(\.\d)?\s?ml$/.test(p.volume)) vol = parseFloat(p.volume);
  let conc = "";
  for (const [re, tag] of CONC_RULES) s = s.replace(re, () => { conc = conc || tag; return " "; });
  const base = s.replace(/[^a-z0-9а-яё\s]/gi, " ").replace(/\s+/g, " ").trim();
  const brand = normalizeText(p.brand).replace(/[^a-z0-9а-яё]/gi, "");
  Object.defineProperty(p, "_key", { value: { brand, base, conc, vol }, enumerable: false });
  return p._key;
}

function isSamePerfume(a, b) {
  const ka = perfumeKey(a), kb = perfumeKey(b);
  if (!ka.base || ka.brand !== kb.brand || ka.base !== kb.base) return false;
  if (ka.conc && kb.conc && ka.conc !== kb.conc) return false;
  if (ka.vol && kb.vol && ka.vol !== kb.vol) return false;
  return true;
}

// Brend bo'yicha indeks (katalog katta bo'lgani uchun). PRODUCTS soni o'zgarsa qayta quriladi.
let offersIndex = null, offersIndexSize = -1;
function brandIndex() {
  if (offersIndex && offersIndexSize === PRODUCTS.length) return offersIndex;
  offersIndex = new Map();
  for (const p of PRODUCTS) {
    if (p.price === null || p.price === undefined || p.tier === "premium") continue;
    const b = perfumeKey(p).brand;
    if (!offersIndex.has(b)) offersIndex.set(b, []);
    offersIndex.get(b).push(p);
  }
  offersIndexSize = PRODUCTS.length;
  return offersIndex;
}

// Shu atir sotiladigan do'konlar (har do'kondan eng arzon bittasi), arzonidan qimmatiga
function getOffers(item) {
  if (item.tier === "premium") return [item];
  const sameBrand = brandIndex().get(perfumeKey(item).brand) || [];
  const byShop = new Map();
  for (const p of sameBrand) {
    if (!isSamePerfume(p, item)) continue;
    if (p.shopId === item.shopId) continue; // o'z do'koni uchun atirning o'zi olinadi
    const prev = byShop.get(p.shopId);
    if (!prev || p.price < prev.price) byShop.set(p.shopId, p);
  }
  if (item.price !== null && item.price !== undefined) byShop.set(item.shopId, item);
  return [...byShop.values()].sort((a, b) => a.price - b.price);
}

// ---------- Eng yaqin do'kon ----------
function distanceKm(a, b) {
  const R = 6371;
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function formatDistance(km) {
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`;
}

let userMarker = null;

function locateNearestShop() {
  if (!("geolocation" in navigator)) {
    showToast(t("geoUnsupported"));
    return;
  }
  const btn = document.getElementById("nearest-shop-btn");
  if (btn) btn.setAttribute("aria-busy", "true");
  showToast(t("geoLocating"));
  navigator.geolocation.getCurrentPosition(
    pos => {
      if (btn) btn.removeAttribute("aria-busy");
      state.userPos = [pos.coords.latitude, pos.coords.longitude];
      const nearest = SHOPS
        .map(s => ({ shop: s, km: distanceKm(state.userPos, s.coords) }))
        .sort((a, b) => a.km - b.km)[0];

      if (mapInstance && typeof L !== "undefined") {
        if (userMarker) userMarker.remove();
        userMarker = L.circleMarker(state.userPos, {
          radius: 9, color: "#ffffff", weight: 3, fillColor: "#2563eb", fillOpacity: 1
        }).addTo(mapInstance).bindTooltip(t("geoYouAreHere"));
      }
      renderMapShopsList();
      if (nearest) {
        setActiveMapShop(nearest.shop.id, true);
        showToast(t("geoNearest")(nearest.shop.name, formatDistance(nearest.km)));
      }
    },
    err => {
      if (btn) btn.removeAttribute("aria-busy");
      showToast(err.code === 1 ? t("geoDenied") : t("geoFailed"));
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
  );
}

// Telefon raqami bo'lsa, bosiladigan havola qilib qaytaradi
function phoneHtml(phone, extraClass = "") {
  const digits = String(phone || "").replace(/[^\d+]/g, "");
  if (/^\+?\d{9,}$/.test(digits)) {
    return `<a href="tel:${digits}" class="hover:underline ${extraClass}">${escapeHtml(phone)}</a>`;
  }
  return escapeHtml(phone);
}

// ---------- Parollarni xeshlash ----------
async function sha256Hex(text) {
  if (window.crypto && crypto.subtle) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
  }
  // Juda eski brauzerlar uchun zaxira (kriptografik emas)
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(31, h) + text.charCodeAt(i)) | 0;
  return "fallback-" + (h >>> 0).toString(16);
}

function hashPassword(password, salt) {
  return sha256Hex(`atirmap:${salt}:${password}`);
}

// ---------- Qo'shimcha tarjimalar ----------
Object.assign(I18N.uz, {
  cmpBadge: n => `${n} do'konda`,
  loadMore: (n, left) => `Yana ${n} ta ko'rsatish (qoldi: ${left})`,
  cmpCheapest: "Eng arzon",
  premiumBadge: "Premium · yagona narx",
  premiumNote: "Bu do'kon bo'limida barcha atirlar bir xil narxda sotiladi, shuning uchun narx solishtirishga qo'shilmagan.",
  cmpTitle: n => `Narxlarni solishtirish · ${n} do'kon`,
  cmpSave: sum => `Eng arzon do'konda ${sum} tejaysiz`,
  cmpThis: "shu",
  nearestBtn: "Menga eng yaqin do'kon",
  geoUnsupported: "Brauzeringiz joylashuvni aniqlay olmaydi",
  geoLocating: "Joylashuvingiz aniqlanmoqda...",
  geoDenied: "Joylashuvga ruxsat berilmadi",
  geoFailed: "Joylashuvni aniqlab bo'lmadi",
  geoYouAreHere: "Siz shu yerdasiz",
  geoNearest: (name, d) => `Eng yaqin: ${name} — ${d}`,
  dataUpdated: d => `Narxlar ${d} holatiga ko'ra. Xarid qilishdan oldin do'kon saytida tekshiring.`,
  adminPinHintSafe: "Standart PIN birinchi kirishdan keyin almashtirilishi kerak",
  adminChangePin: "PIN-kodni almashtirish",
  adminNewPinPh: "Yangi PIN (kamida 4 belgi)",
  adminPinChanged: "PIN-kod almashtirildi",
  adminPinTooShort: "PIN kamida 4 belgidan iborat bo'lishi kerak",
  adminLocked: s => `Juda ko'p urinish. ${s} soniyadan keyin qayta urinib ko'ring`,
});
Object.assign(I18N.ru, {
  cmpBadge: n => `в ${n} магазинах`,
  loadMore: (n, left) => `Показать ещё ${n} (осталось: ${left})`,
  cmpCheapest: "Дешевле всего",
  premiumBadge: "Premium · единая цена",
  premiumNote: "В этом разделе магазина все ароматы по одной цене, поэтому они не участвуют в сравнении цен.",
  cmpTitle: n => `Сравнение цен · ${n} магазина`,
  cmpSave: sum => `В самом дешёвом магазине экономия ${sum}`,
  cmpThis: "этот",
  nearestBtn: "Ближайший ко мне магазин",
  geoUnsupported: "Браузер не поддерживает геолокацию",
  geoLocating: "Определяем ваше местоположение...",
  geoDenied: "Доступ к геолокации запрещён",
  geoFailed: "Не удалось определить местоположение",
  geoYouAreHere: "Вы здесь",
  geoNearest: (name, d) => `Ближайший: ${name} — ${d}`,
  dataUpdated: d => `Цены актуальны на ${d}. Перед покупкой уточняйте на сайте магазина.`,
  adminPinHintSafe: "Стандартный PIN нужно сменить после первого входа",
  adminChangePin: "Сменить PIN-код",
  adminNewPinPh: "Новый PIN (минимум 4 символа)",
  adminPinChanged: "PIN-код изменён",
  adminPinTooShort: "PIN должен быть не короче 4 символов",
  adminLocked: s => `Слишком много попыток. Повторите через ${s} сек.`,
});
Object.assign(I18N.en, {
  cmpBadge: n => `at ${n} stores`,
  loadMore: (n, left) => `Show ${n} more (${left} left)`,
  cmpCheapest: "Cheapest",
  premiumBadge: "Premium · flat price",
  premiumNote: "All perfumes in this store section share one price, so they are excluded from price comparison.",
  cmpTitle: n => `Price comparison · ${n} stores`,
  cmpSave: sum => `Save ${sum} at the cheapest store`,
  cmpThis: "this",
  nearestBtn: "Nearest store to me",
  geoUnsupported: "Your browser can't detect location",
  geoLocating: "Detecting your location...",
  geoDenied: "Location permission denied",
  geoFailed: "Couldn't detect your location",
  geoYouAreHere: "You are here",
  geoNearest: (name, d) => `Nearest: ${name} — ${d}`,
  dataUpdated: d => `Prices as of ${d}. Please confirm on the store's website before buying.`,
  adminPinHintSafe: "Change the default PIN after your first login",
  adminChangePin: "Change PIN",
  adminNewPinPh: "New PIN (at least 4 characters)",
  adminPinChanged: "PIN changed",
  adminPinTooShort: "PIN must be at least 4 characters",
  adminLocked: s => `Too many attempts. Try again in ${s} seconds`,
});
