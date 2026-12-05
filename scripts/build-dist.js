// Vercel uchun faqat saytning o'z fayllaridan iborat dist/ papkasini tayyorlaydi.
// Ishlatish: node scripts/build-dist.js  ->  cd dist && vercel deploy --prod
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const dist = path.join(root, "dist");
const PUBLIC = ["index.html", "robots.txt", "sitemap.xml", "assets", "css", "js", "vendor"];

for (const entry of fs.existsSync(dist) ? fs.readdirSync(dist) : []) {
  if (!entry.startsWith(".")) fs.rmSync(path.join(dist, entry), { recursive: true, force: true });
}
fs.mkdirSync(dist, { recursive: true });
for (const p of PUBLIC) fs.cpSync(path.join(root, p), path.join(dist, p), { recursive: true });

const cfg = JSON.parse(fs.readFileSync(path.join(root, "vercel.json"), "utf8"));
delete cfg.buildCommand; delete cfg.installCommand; delete cfg.outputDirectory;
cfg.framework = null;
fs.writeFileSync(path.join(dist, "vercel.json"), JSON.stringify(cfg, null, 2));
console.log("dist/ tayyor");
