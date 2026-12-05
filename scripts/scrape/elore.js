// Elore Parfume (parfumelux.uz) — sitemap.xml dagi /catalog/<id> sahifalari, har birida schema.org Product (JSON-LD).
const { politeFetch, decodeEntities, parsePrice, extractVolume, guessGender, saveRaw } = require("./lib");

function findProduct(html) {
  for (const m of html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const data = JSON.parse(m[1]);
      const list = (Array.isArray(data) ? data : [data]).flatMap(d => d["@graph"] || [d]);
      const p = list.find(d => d["@type"] === "Product");
      if (p) return p;
    } catch {}
  }
  return null;
}

// Tavsifdan notalarni ajratish: "Yuqori notalar: ... Yurak notalari: ... Baza notalari: ..."
function extractNotes(desc) {
  const parts = [...String(desc || "").matchAll(/(?:Yuqori|Yurak|Baza)\s+notalar[i]?:\s*([^\n.]+)/gi)].map(m => m[1].trim());
  return parts.join(", ");
}

async function main() {
  const sitemap = await politeFetch("https://parfumelux.uz/sitemap.xml");
  const urls = [...(sitemap || "").matchAll(/<loc>([^<]*\/catalog\/[^<]+)<\/loc>/g)].map(m => m[1]);
  console.log(`Elore: ${urls.length} ta mahsulot sahifasi`);
  const items = [];
  for (let i = 0; i < urls.length; i++) {
    const html = await politeFetch(urls[i], { delayMs: 1200 });
    const p = html && findProduct(html);
    if (!p) continue;
    const offer = Array.isArray(p.offers) ? p.offers[0] : p.offers || {};
    if (offer.availability && /OutOfStock|Discontinued/i.test(offer.availability)) continue;
    const title = decodeEntities(p.name);
    const brand = decodeEntities(typeof p.brand === "object" ? p.brand.name : p.brand);
    items.push({
      brand,
      name: brand && title.toLowerCase().startsWith(brand.toLowerCase() + " ") ? title.slice(brand.length).trim() : title,
      price: parsePrice(offer.price ?? offer.lowPrice),
      oldPrice: null,
      url: p.url || urls[i],
      image: Array.isArray(p.image) ? p.image[0] : p.image || "",
      volume: extractVolume(title),
      gender: guessGender(`${title} ${p.description || ""}`.slice(0, 160)),
      notes: extractNotes(p.description),
    });
    process.stdout.write(`  ${i + 1}/${urls.length}: ${items.length} ta\r`);
  }
  console.log();
  saveRaw("elore", items, { source: "https://parfumelux.uz/sitemap.xml" });
}

main().catch(e => { console.error(e); process.exit(1); });
