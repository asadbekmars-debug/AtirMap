// Perfumer.uz: katalog kartasida brend bo'lmagan mahsulotlar uchun brendni mahsulot sahifasidagi JSON-LD dan olish.
// perfumer.js dan keyin ishga tushiriladi.
const fs = require("fs");
const path = require("path");
const { politeFetch, decodeEntities, guessGender } = require("./lib");

const file = path.join(__dirname, "..", "..", "data", "raw", "perfumer.json");

async function main() {
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const todo = data.items.filter(i => !i.brand);
  console.log(`Perfumer: ${todo.length} ta mahsulot uchun brend aniqlanmoqda`);
  let done = 0;
  for (const it of todo) {
    const html = await politeFetch(it.url);
    const m = html && html.match(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/);
    if (m) {
      try {
        const graph = JSON.parse(m[1])["@graph"] || [];
        const p = graph.find(g => g["@type"] === "Product");
        const brand = p && decodeEntities(typeof p.brand === "object" ? p.brand.name : p.brand);
        if (brand) {
          it.brand = brand;
          if (it.name.toLowerCase().startsWith(brand.toLowerCase() + " ")) it.name = it.name.slice(brand.length).trim();
        }
        if (p && !it.gender) it.gender = guessGender(String(p.description || "").slice(0, 200));
      } catch {}
    }
    done++;
    if (done % 10 === 0) { fs.writeFileSync(file, JSON.stringify(data, null, 1)); process.stdout.write(`  ${done}/${todo.length}\r`); }
  }
  fs.writeFileSync(file, JSON.stringify(data, null, 1));
  console.log(`\n✓ qoldi brendsiz: ${data.items.filter(i => !i.brand).length}`);
}

main().catch(e => { console.error(e); process.exit(1); });
