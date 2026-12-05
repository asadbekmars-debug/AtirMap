// data/raw/*.json (do'konlardan yig'ilgan) -> js/catalog.js (saytga ulanadi)
// Ishlatish: node scripts/build-catalog.js
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const rawDir = path.join(root, "data", "raw");

// Brend nomlarining bir xil yozilishi (chap tomon -> o'ng tomon)
const BRAND_ALIASES = {
  "christian dior": "Dior", "dior": "Dior",
  "ysl": "Yves Saint Laurent", "yves saint laurent": "Yves Saint Laurent",
  "armani": "Giorgio Armani", "giorgio armani": "Giorgio Armani",
  "jpg": "Jean Paul Gaultier", "jean paul gaultier": "Jean Paul Gaultier",
  "d&g": "Dolce & Gabbana", "dolce&gabbana": "Dolce & Gabbana", "dolce & gabbana": "Dolce & Gabbana", "dolce and gabbana": "Dolce & Gabbana", "dolce gabbana": "Dolce & Gabbana",
  "maison francis kurkdjian": "Maison Francis Kurkdjian", "mfk": "Maison Francis Kurkdjian",
  "carolina herrera": "Carolina Herrera", "paco rabanne": "Paco Rabanne", "rabanne": "Paco Rabanne",
  "hugo boss": "Hugo Boss", "boss": "Hugo Boss",
  "tom ford": "Tom Ford", "chanel": "Chanel", "creed": "Creed", "guerlain": "Guerlain",
  "chloe": "Chloe", "chloé": "Chloe", "lancome": "Lancome", "lancôme": "Lancome",
  "kilian": "Kilian", "by kilian": "Kilian", "montale": "Montale", "mancera": "Mancera",
  "versace": "Versace", "givenchy": "Givenchy", "valentino": "Valentino", "gucci": "Gucci",
  "prada": "Prada", "burberry": "Burberry", "azzaro": "Azzaro", "hermes": "Hermes", "hermès": "Hermes",
  "narciso rodriguez": "Narciso Rodriguez", "kenzo": "Kenzo", "lacoste": "Lacoste",
  "parfums de marly": "Parfums de Marly", "initio": "Initio", "xerjoff": "Xerjoff",
  "memo paris": "Memo Paris", "memo": "Memo Paris", "byredo": "Byredo", "le labo": "Le Labo",
  "maison margiela": "Maison Margiela", "amouage": "Amouage", "zara": "Zara",
  "calvin klein": "Calvin Klein", "bvlgari": "Bvlgari", "bulgari": "Bvlgari", "cartier": "Cartier",
  "montblanc": "Montblanc", "mont blanc": "Montblanc", "davidoff": "Davidoff", "marc jacobs": "Marc Jacobs",
  "viktor&rolf": "Viktor & Rolf", "viktor & rolf": "Viktor & Rolf", "escentric molecules": "Escentric Molecules",
  "ex nihilo": "Ex Nihilo", "nishane": "Nishane", "kayali": "Kayali", "lattafa": "Lattafa",
  "tiziana terenzi": "Tiziana Terenzi", "roja dove": "Roja Parfums", "roja": "Roja Parfums",
  "giardini di toscana": "Giardini di Toscana", "attar collection": "Attar Collection",
  "zielinski & rozen": "Zielinski & Rozen", "frederic malle": "Frederic Malle",
};

function canonicalBrand(b) {
  const k = String(b || "").toLowerCase().trim();
  return BRAND_ALIASES[k] || String(b || "").trim();
}

// Brendi yo'q nomlardan brendni topish (eng uzun moslik)
function detectBrand(fullName, knownBrands) {
  const lower = fullName.toLowerCase();
  let best = "";
  for (const b of knownBrands) {
    if ((lower.startsWith(b + " ") || lower === b) && b.length > best.length) best = b;
  }
  if (!best) return { brand: "", name: fullName };
  return { brand: canonicalBrand(best), name: fullName.slice(best.length).trim() || fullName };
}

const files = fs.existsSync(rawDir) ? fs.readdirSync(rawDir).filter(f => f.endsWith(".json")) : [];
const shops = files.map(f => JSON.parse(fs.readFileSync(path.join(rawDir, f), "utf8")));

// Barcha manbalardan ma'lum brendlar ro'yxati
const known = new Set(Object.keys(BRAND_ALIASES));
shops.forEach(s => s.items.forEach(i => i.brand && known.add(i.brand.toLowerCase())));

// Yagona narxdagi "premium" bo'limlar: saytda ko'rsatiladi, lekin narx solishtirishga qo'shilmaydi
const FIXED_PRICE_SHOPS = new Set(["elore"]);
const MIN_PRICE = 50000; // bundan arzon narxlar — xato yoki namuna

const out = [];
const meta = {};
for (const s of shops) {
  meta[s.shopId] = { count: 0, fetchedAt: s.fetchedAt };
  s.items.forEach((it, idx) => {
    if (!it.price || it.price < MIN_PRICE) return;
    let brand = canonicalBrand(it.brand);
    // Lotincha nomdan keyingi ruscha tavsifni olib tashlash: "C Black EDT Туалетная вода ..." -> "C Black EDT"
    let name = /^[^А-Яа-яЁё]*[A-Za-z]/.test(it.name) ? it.name.replace(/\s+[А-Яа-яЁё][\s\S]*$/, "") : it.name;
    if (!brand) ({ brand, name } = detectBrand(it.name, known));
    if (!brand) brand = name.split(" ")[0]; // oxirgi chora
    out.push({
      id: `${s.shopId}-${idx + 1}`,
      shopId: s.shopId,
      brand,
      name: name.replace(/\s+/g, " ").trim(),
      volume: it.volume || "",
      gender: it.gender || "",
      price: it.price,
      oldPrice: it.oldPrice && it.oldPrice > it.price ? it.oldPrice : null,
      discount: it.oldPrice && it.oldPrice > it.price ? Math.round((1 - it.price / it.oldPrice) * 100) : 0,
      image: it.image || "",
      notes: it.notes || "",
      url: it.url,
      ...(FIXED_PRICE_SHOPS.has(s.shopId) ? { tier: "premium" } : {}),
    });
    meta[s.shopId].count++;
  });
}

const updated = shops.map(s => s.fetchedAt).sort().pop();
const js = `/* AVTOMATIK YARATILGAN — qo'lda tahrirlamang. Yangilash: node scripts/scrape/<do'kon>.js && node scripts/build-catalog.js */
const CATALOG_UPDATED = ${JSON.stringify(updated ? updated.slice(0, 10) : null)};
const CATALOG_SHOPS = ${JSON.stringify(meta)};
const CATALOG = ${JSON.stringify(out)};

// Avtomatik yig'ilgan do'konlarning eski (qo'lda kiritilgan) atirlarini olib tashlab, to'liq katalogni qo'shamiz
(function mergeCatalog() {
  const scraped = new Set(Object.keys(CATALOG_SHOPS));
  for (let i = PRODUCTS.length - 1; i >= 0; i--) if (scraped.has(PRODUCTS[i].shopId)) PRODUCTS.splice(i, 1);
  CATALOG.forEach(p => { if (!p.image) p.image = IMAGES.amber; PRODUCTS.push(p); });
})();
`;
fs.writeFileSync(path.join(root, "js", "catalog.js"), js);
console.log(`catalog.js: ${out.length} ta atir`, meta, `(${(js.length / 1024).toFixed(0)} KB)`);
