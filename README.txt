AtirMap Tashkent — Toshkentdagi atir do'konlari, narxlar va xarita (v1.1)

ISHGA TUSHIRISH
  Oddiy usul:   index.html faylini brauzerda ikki marta bosib oching.
  Server bilan: node server.js   ->  http://localhost:3000
  (Railway kabi hostinglarda "node server.js" avtomatik ishga tushadi, PORT o'zgaruvchisi qo'llab-quvvatlanadi.)

INTERNETDAGI MANZIL (Vercel)
  https://atirmap-tashkent.vercel.app
  Yangilangan saytni qayta joylash:
    node scripts/build-dist.js
    cd dist
    vercel deploy --prod
  (dist/ — faqat sayt fayllari; server.js, scripts, data yuklanmaydi.)

PAPKALAR
  index.html          — sahifa tuzilmasi
  css/style.css       — maxsus stillar;  css/tailwind.css — build qilingan Tailwind (tahrirlamang)
  js/data.js          — do'konlar (SHOPS), atirlar (PRODUCTS), narxlar sanasi (DATA_UPDATED)
  js/i18n.js          — UZ / RU / EN tarjimalar
  js/features.js      — narx solishtirish, eng yaqin do'kon, parol xeshlash
  js/a11y.js          — modal oynalar: Esc, fokus, ARIA
  js/app.js           — asosiy ilova kodi
  assets/img/         — rasmlar;  vendor/ — Leaflet, Swiper, Lucide (CDN'siz)
  server.js           — paketsiz statik server (gzip, kesh, xavfsizlik sarlavhalari)

TO'LIQ KATALOGNI YANGILASH (avtomatik, do'kon saytlaridan)
  Quyidagi do'konlar avtomatik yig'iladi (robots.txt ruxsat bergan sahifalardan, so'rovlar orasida pauza bilan):
    Perfumer.uz, Elore (parfumelux.uz), Elisium, Bloom Beauty
  Buyruqlar (har biri bir necha daqiqa oladi):
    node scripts/scrape/perfumer.js && node scripts/scrape/perfumer-brands.js
    node scripts/scrape/elore.js
    node scripts/scrape/elisium.js
    node scripts/scrape/bloom.js
    node scripts/build-catalog.js        -> js/catalog.js yaratiladi
  Keyin index.html ichidagi ?v=... versiyasini oshiring.
  Yig'ilmaydigan do'konlar: Brevan (robots.txt Claude/AI botlarni taqiqlagan), Orris (mahsulot sahifalari
  yopilgan), Letoile (sitemap yo'q), Toshkent Parfum (sayt ishlamayapti), Parfum Gallery (hali qilinmagan).
  Ularning atirlari js/data.js da qo'lda kiritilgan namunalar sifatida qoladi.

QO'LDA KIRITILGAN ATIRLAR
  1. js/data.js ichida PRODUCTS narxlarini o'zgartiring.
  2. Shu fayl boshidagi DATA_UPDATED sanasini yangilang.
  3. index.html ichidagi ?v=... versiyasini oshiring (brauzer keshi yangilanishi uchun).

YANGI CSS KLASS QO'SHILSA (Tailwind)
  npm install
  npm run build:css
  Domen o'zgarsa SEO fayllarini yangilash:  SITE_URL=https://domen.uz npm run build:seo

IMKONIYATLAR
  - 9 ta do'kon, 4 ta do'kondan avtomatik yig'ilgan minglab atir, interaktiv xarita
  - Narxlarni solishtirish: bir xil atir bir necha do'konda bo'lsa, eng arzoni ko'rsatiladi
  - "Menga eng yaqin do'kon" — joylashuv bo'yicha masofa va eng yaqin do'kon
  - 4 fasl + Avengers: Doomsday rejimi, UZ / RU / EN
  - Parfyum laboratoriyasi, Atirlar jangi, Ifor testi, Omadli ruletka
  - Ro'yxatdan o'tish / Kirish (parollar SHA-256 bilan xeshlanadi)
  - Admin paneli (🛡️ tugmasi). Standart PIN: 2026 — birinchi kirishdan keyin panel pastidagi
    "PIN-kodni almashtirish" orqali o'zgartiring. 5 ta xato urinishdan keyin 30 soniya blok.

ESLATMA
  Foydalanuvchilar, admin qo'shgan atirlar va statistika hozircha har bir brauzerning o'zida
  (localStorage) saqlanadi. Hamma uchun umumiy bo'lishi uchun backend (masalan, Supabase) kerak.
