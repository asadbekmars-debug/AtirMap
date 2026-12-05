// Bloom Beauty (bloombeauty.uz) — "Parfyumeriya" bo'limi: /uz/catalog/parfyumeriya?page=N, har sahifada 20 ta.
// robots.txt ClaudeBot'ga ochiq ruxsat bergan.
const { politeFetch, decodeEntities, parsePrice, extractVolume, guessGender, absUrl, saveRaw } = require("./lib");

const BASE = "https://bloombeauty.uz";

function titleCase(s) {
  if (s !== s.toUpperCase()) return s;
  return s.toLowerCase().replace(/(^|[\s\-(/'’&])([a-z])/g, (m, a, b) => a + b.toUpperCase());
}

// "C Black EDT Туалетная вода C Black 50 мл" -> "C Black EDT"
function cleanTitle(t) {
  const cut = t.search(/\s(Туалетная|Парфюмерная|Парфюм|Духи|Одеколон|Набор|Дымка|Спрей|Масло|Вода)\b/i);
  return (cut > 0 ? t.slice(0, cut) : t).trim();
}

function genderFromRu(t) {
  const s = t.toLowerCase();
  if (/унисекс/.test(s)) return "Uniseks";
  if (/мужск|для мужчин/.test(s)) return "Erkaklar";
  if (/женск|для женщин/.test(s)) return "Ayollar";
  return "";
}

async function main() {
  const items = [];
  let total = Infinity;
  for (let page = 1; page <= 200 && items.length < total; page++) {
    const html = await politeFetch(`${BASE}/uz/catalog/parfyumeriya?page=${page}`);
    if (!html) break;
    if (page === 1) {
      total = Number(((html.match(/(\d[\d\s]{2,})\s*ta mahsulot/) || [])[1] || "").replace(/\s/g, "")) || Infinity;
      console.log(`Bloom: ${total} ta mahsulot`);
    }
    const chunks = html.split('class="product-card"').slice(1);
    if (chunks.length === 0) break;
    for (const c of chunks) {
      const href = (c.match(/<div class="pc-title"><a href="([^"?]+)[^"]*">([\s\S]*?)<\/a>/) || []);
      const fullTitle = decodeEntities(href[2] || "");
      if (!fullTitle) continue;
      const brand = titleCase(decodeEntities((c.match(/<div class="pc-category"><a[^>]*>([\s\S]*?)<\/a>/) || [])[1] || ""));
      const img = (c.match(/<img alt="[^"]*" src="([^"]+)"/) || [])[1];
      const priceBlock = (c.match(/<div class="pc-price">([\s\S]*?)<\/div>/) || [])[1] || "";
      const prices = [...priceBlock.matchAll(/>([\d\s]+)\s*so'm</g)].map(m => parsePrice(m[1])).filter(Boolean);
      const price = Math.min(...prices);
      const oldPrice = prices.length > 1 ? Math.max(...prices) : null;
      if (!Number.isFinite(price)) continue;
      items.push({
        brand,
        name: cleanTitle(fullTitle),
        price,
        oldPrice: oldPrice && oldPrice > price ? oldPrice : null,
        url: absUrl(href[1], BASE),
        image: img ? absUrl(img, BASE) : "",
        volume: extractVolume(fullTitle.replace(/мл/g, "ml")),
        gender: genderFromRu(fullTitle) || guessGender(fullTitle),
      });
    }
    process.stdout.write(`  sahifa ${page}: ${items.length} ta\r`);
  }
  console.log();
  saveRaw("bloombeauty", items, { source: `${BASE}/uz/catalog/parfyumeriya` });
}

main().catch(e => { console.error(e); process.exit(1); });
