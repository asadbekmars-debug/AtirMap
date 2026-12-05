// node_modules ichidagi kutubxonalarni vendor/ papkaga ko'chiradi (CDN'siz ishlash uchun)
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const out = path.join(root, "vendor");
const files = [
  ["leaflet/dist/leaflet.js", "leaflet/leaflet.js"],
  ["leaflet/dist/leaflet.css", "leaflet/leaflet.css"],
  ["leaflet/dist/images", "leaflet/images"],
  ["swiper/swiper-bundle.min.js", "swiper/swiper-bundle.min.js"],
  ["swiper/swiper-bundle.min.css", "swiper/swiper-bundle.min.css"],
  ["lucide/dist/umd/lucide.min.js", "lucide/lucide.min.js"],
];
for (const [from, to] of files) {
  const src = path.join(root, "node_modules", from);
  const dst = path.join(out, to);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.cpSync(src, dst, { recursive: true });
}
console.log("vendor/ tayyor");
