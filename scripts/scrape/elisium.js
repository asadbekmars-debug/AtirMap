// Elisium (elisium.uz) — "Barcha iforlar" bo'limi: /vse-aromaty/p/N, har sahifada 50 ta atir.
const { politeFetch, decodeEntities, parsePrice, extractVolume, guessGender, absUrl, saveRaw } = require("./lib");

const BASE = "https://elisium.uz";

// "ELISIUM NIGHT CHEMISTRY 55ML" -> "Elisium Night Chemistry 55ml"
function titleCase(s) {
  if (s !== s.toUpperCase()) return s;
  return s.toLowerCase().replace(/(^|[\s\-(/'’])([a-zа-яё])/g, (m, a, b) => a + b.toUpperCase()).replace(/(\d)Ml\b/g, "$1ml");
}

function genderFromAnnounce(text) {
  const t = text.toLowerCase();
  if (/мужчин и женщин|унисекс|unisex/.test(t)) return "Uniseks";
  if (/мужчин/.test(t)) return "Erkaklar";
  if (/женщин/.test(t)) return "Ayollar";
  return "";
}

async function main() {
  const items = [];
  let lastPage = 1;
  for (let page = 0; page <= lastPage; page++) {
    const html = await politeFetch(page === 0 ? `${BASE}/vse-aromaty` : `${BASE}/vse-aromaty/p/${page}`);
    if (!html) break;
    if (page === 0) {
      lastPage = Math.max(0, ...[...html.matchAll(/\/vse-aromaty\/p\/(\d+)/g)].map(m => +m[1]));
      console.log(`Elisium: ${lastPage + 1} ta sahifa`);
    }
    const chunks = html.split('class="shop2-product-item product-item"').slice(1);
    for (const c of chunks) {
      if (/gr-amount-flag[^"]*no_amount|Нет в наличии/.test(c.slice(0, 4000)) && !/has_amount/.test(c.slice(0, 4000))) continue;
      const href = (c.match(/<div class="gr-product-name">\s*<a href="([^"]+)">([\s\S]*?)<\/a>/) || []);
      const title = titleCase(decodeEntities(href[2] || ""));
      if (!title) continue;
      const brand = decodeEntities((c.match(/<div class="gr-vendor-block">\s*<a[^>]*>([\s\S]*?)<\/a>/) || [])[1] || "");
      const img = (c.match(/data-src="([^"]+)"/) || [])[1];
      const price = parsePrice(decodeEntities((c.match(/<div class="price-current">\s*<strong>([\s\S]*?)<\/strong>/) || [])[1]));
      const oldPrice = parsePrice(decodeEntities((c.match(/<div class="price-old[^"]*">[\s\S]*?<strong>([\s\S]*?)<\/strong>/) || [])[1]));
      const announce = decodeEntities((c.match(/<div class="gr-product-anonce">([\s\S]*?)<\/div>/) || [])[1] || "");
      const name = brand && title.toLowerCase().startsWith(brand.toLowerCase() + " ") ? title.slice(brand.length).trim() : title;
      items.push({
        brand: titleCase(brand),
        name,
        price,
        oldPrice: oldPrice && oldPrice > price ? oldPrice : null,
        url: absUrl(href[1], BASE),
        image: img ? absUrl(img, BASE) : "",
        volume: extractVolume(title),
        gender: genderFromAnnounce(announce) || guessGender(title),
      });
    }
    process.stdout.write(`  sahifa ${page}/${lastPage}: ${items.length} ta\r`);
  }
  console.log();
  saveRaw("elisium", items, { source: `${BASE}/vse-aromaty` });
}

main().catch(e => { console.error(e); process.exit(1); });
