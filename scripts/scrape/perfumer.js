// Perfumer.uz — katalog sahifalari (/uz/catalog?page=N) server tomonda tayyor HTML beradi.
const { politeFetch, decodeEntities, parsePrice, extractVolume, guessGender, splitBrand, absUrl, saveRaw } = require("./lib");

const BASE = "https://perfumer.uz";

async function getBrands() {
  const html = await politeFetch(`${BASE}/uz/brands`);
  if (!html) return [];
  return [...html.matchAll(/brand=[^"&]+"[^>]*>([^<]+)</g)].map(m => decodeEntities(m[1]));
}

async function main() {
  const brands = await getBrands();
  console.log(`Perfumer: ${brands.length} ta brend`);
  const items = [];
  for (let page = 1; page <= 200; page++) {
    const html = await politeFetch(`${BASE}/uz/catalog?page=${page}`);
    if (!html) break;
    const cards = [...html.matchAll(/<article class="product-card">([\s\S]*?)<\/article>/g)].map(m => m[1]);
    if (cards.length === 0) break;
    for (const c of cards) {
      const href = (c.match(/href="([^"]+)"/) || [])[1];
      const img = (c.match(/<img[^>]*src="([^"]+)"/) || [])[1];
      const title = decodeEntities((c.match(/<h2>([\s\S]*?)<\/h2>/) || [])[1]);
      const prices = [...c.matchAll(/<(?:strong|s|del)[^>]*>([^<]*UZS[^<]*)</g)].map(m => parsePrice(m[1]));
      const price = prices[0];
      const oldPrice = prices[1] && prices[1] > price ? prices[1] : null;
      const { brand, name } = splitBrand(title, brands);
      items.push({
        brand, name, price, oldPrice,
        url: absUrl(href, BASE),
        image: img ? absUrl(img, BASE) + "?w=400&v=3" : "",
        volume: extractVolume(title),
        gender: guessGender(title),
      });
    }
    process.stdout.write(`  sahifa ${page}: jami ${items.length}\r`);
  }
  console.log();
  saveRaw("perfumer", items, { source: `${BASE}/uz/catalog` });
}

main().catch(e => { console.error(e); process.exit(1); });
