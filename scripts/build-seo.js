// SEO fayllarini yaratadi: JSON-LD (index.html ichida), sitemap.xml, robots.txt
// Ishlatish: SITE_URL=https://sizning-domen.uz node scripts/build-seo.js
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const root = path.join(__dirname, "..");
const siteUrl = (process.env.SITE_URL || process.env.RAILWAY_PUBLIC_DOMAIN && `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` || "https://atirmap.uz").replace(/\/$/, "");

const ctx = {};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, "js/data.js"), "utf8") + "\n;this.SHOPS = SHOPS; this.PRODUCTS = PRODUCTS; this.DATA_UPDATED = typeof DATA_UPDATED !== 'undefined' ? DATA_UPDATED : null;", ctx);

const graph = [
  { "@type": "WebSite", "@id": `${siteUrl}/#website`, url: `${siteUrl}/`, name: "AtirMap Tashkent", inLanguage: ["uz", "ru", "en"] },
  ...ctx.SHOPS.map(s => {
    const o = {
      "@type": "Store",
      name: s.name,
      url: s.url,
      address: { "@type": "PostalAddress", streetAddress: s.address, addressLocality: "Toshkent", addressCountry: "UZ" },
      geo: { "@type": "GeoCoordinates", latitude: s.coords[0], longitude: s.coords[1] },
    };
    if (/^\+?\d[\d\s-]{6,}$/.test(s.phone)) o.telephone = s.phone;
    return o;
  }),
];
const jsonld = `  <script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": graph })}</script>\n`;

const idxPath = path.join(root, "index.html");
let html = fs.readFileSync(idxPath, "utf8");
html = html.replace(/<!-- SEO:JSONLD:START -->[\s\S]*?<!-- SEO:JSONLD:END -->/,
  () => `<!-- SEO:JSONLD:START -->\n${jsonld}  <!-- SEO:JSONLD:END -->`);
// canonical, hreflang, og:url va og:image manzillarini yangilash (qayta ishga tushirsa ham ishlaydi)
html = html
  .replace(/(<link rel="(?:canonical|alternate)"[^>]*href=")[^"]*(\/")/g, (m, a, b) => a + siteUrl + b)
  .replace(/(<meta property="og:url" content=")[^"]*(\/")/, (m, a, b) => a + siteUrl + b)
  .replace(/(<meta property="og:image" content=")[^"]*(\/assets\/img\/hero-1\.jpg")/, (m, a, b) => a + siteUrl + b);
fs.writeFileSync(idxPath, html);

const today = new Date().toISOString().slice(0, 10);
fs.writeFileSync(path.join(root, "sitemap.xml"),
`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${siteUrl}/</loc><lastmod>${ctx.DATA_UPDATED || today}</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>
</urlset>
`);
fs.writeFileSync(path.join(root, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`);
console.log("SEO tayyor:", siteUrl);
