/* AtirMap — asosiy ilova kodi */
const PAGE_SIZE = 24;

function loadLang() {
  try {
    const saved = localStorage.getItem("atirmap_lang_v1");
    return (saved && I18N[saved]) ? saved : "uz";
  } catch (e) { return "uz"; }
}

function t(key) {
  const dict = I18N[state.lang] || I18N.uz;
  return dict[key] !== undefined ? dict[key] : I18N.uz[key];
}

function getCurrentSeason(date = new Date()) {
  const m = date.getMonth(); // 0 = Yanvar ... 11 = Dekabr
  if (m === 11 || m <= 1) return "winter";
  if (m >= 2 && m <= 4) return "spring";
  if (m >= 5 && m <= 7) return "summer";
  return "autumn";
}

const state = {
  selectedShop: "all",
  selectedGender: "all",
  selectedNote: "all",
  searchQuery: "",
  sortBy: "default",
  mapSearchQuery: "",
  activeMapShopId: null,
  userPos: null,
  visibleCount: 24,
  season: getCurrentSeason(),
  lang: loadLang(),
  favorites: loadFavorites()
};

let mapInstance = null;
const markersByShopId = {};
let toastTimer = null;

function loadFavorites() {
  try {
    const raw = localStorage.getItem("atirmap_favs_v1");
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function saveFavorites() {
  try {
    localStorage.setItem("atirmap_favs_v1", JSON.stringify(state.favorites));
  } catch (e) {}
}

function formatPrice(num) {
  if (num === null || num === undefined) return t("priceOnSite");
  return Number(num).toLocaleString("ru-RU").replace(/,/g, " ") + " " + t("currency");
}

function getShopById(shopId) {
  return SHOPS.find(s => s.id === shopId) || SHOPS[0];
}

function showToast(message) {
  const toast = document.getElementById("toast");
  const text = document.getElementById("toast-text");
  if (!toast || !text) return;
  text.textContent = message;
  toast.classList.remove("opacity-0", "translate-y-2");
  toast.classList.add("opacity-100", "translate-y-0");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add("opacity-0", "translate-y-2");
    toast.classList.remove("opacity-100", "translate-y-0");
  }, 2400);
}

let fallbackSliderTimer = null;
function initSwiper() {
  if (typeof Swiper !== "undefined") {
    new Swiper(".hero-swiper", {
      loop: true,
      speed: 700,
      autoplay: {
        delay: 4500,
        disableOnInteraction: false,
        pauseOnMouseEnter: true
      },
      pagination: {
        el: ".hero-swiper .swiper-pagination",
        clickable: true
      },
      navigation: {
        nextEl: ".hero-swiper .swiper-button-next",
        prevEl: ".hero-swiper .swiper-button-prev"
      }
    });
    return;
  }
  // Graceful built-in swipe/autoplay fallback
  const wrapper = document.querySelector(".hero-swiper .swiper-wrapper");
  const slides = document.querySelectorAll(".hero-swiper .swiper-slide");
  const pag = document.querySelector(".hero-swiper .swiper-pagination");
  const prevBtn = document.querySelector(".hero-swiper .swiper-button-prev");
  const nextBtn = document.querySelector(".hero-swiper .swiper-button-next");
  if (!wrapper || slides.length === 0) return;

  let current = 0;
  if (pag) {
    pag.innerHTML = Array.from(slides).map((_, i) =>
      `<button type="button" aria-label="Slayd ${i + 1}" class="swiper-pagination-bullet ${i === 0 ? "swiper-pagination-bullet-active" : ""}" data-slide="${i}" style="cursor:pointer;border:none;"></button>`
    ).join("");
  }

  function goTo(index) {
    current = (index + slides.length) % slides.length;
    wrapper.style.transform = `translate3d(-${current * 100}%, 0, 0)`;
    if (pag) {
      pag.querySelectorAll(".swiper-pagination-bullet").forEach((b, i) => {
        b.classList.toggle("swiper-pagination-bullet-active", i === current);
      });
    }
  }

  if (prevBtn) prevBtn.addEventListener("click", () => goTo(current - 1));
  if (nextBtn) nextBtn.addEventListener("click", () => goTo(current + 1));
  if (pag) {
    pag.querySelectorAll(".swiper-pagination-bullet").forEach(b => {
      b.addEventListener("click", () => goTo(Number(b.dataset.slide)));
    });
  }
  if (fallbackSliderTimer) clearInterval(fallbackSliderTimer);
  fallbackSliderTimer = setInterval(() => goTo(current + 1), 4500);
}

function initMap() {
  if (typeof L === "undefined") return;
  mapInstance = L.map("tashkent-map", {
    center: [41.31111, 69.27972],
    zoom: 12,
    scrollWheelZoom: false
  });

  L.tileLayer("https://services.arcgisonline.com/arcgis/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {
    maxZoom: 18,
    attribution: "Tiles &copy; Esri — Toshkent"
  }).addTo(mapInstance);

  SHOPS.forEach((shop, idx) => {
    const icon = L.divIcon({
      className: "",
      html: `<div class="custom-pin" id="pin-${shop.id}">${idx + 1}</div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
      popupAnchor: [0, -18]
    });

    const shopProductCount = PRODUCTS.filter(p => p.shopId === shop.id).length;
    const catalogBtnHtml = shopProductCount > 0
      ? `<button type="button" onclick="window.filterByShopFromMap('${shop.id}')" style="margin-top:8px;width:100%;padding:7px 10px;border-radius:10px;background:#181512;color:#FAF7F2;font-size:12px;font-weight:600;border:none;cursor:pointer;">Atirlarini ko'rish (${shopProductCount})</button>`
      : "";

    const popupHtml = `
      <div style="min-width:210px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <strong style="font-size:14px;color:#181512;">${shop.name}</strong>
          <span style="font-size:11px;font-weight:600;color:#9A7430;">★ ${shop.rating.toFixed(1)}</span>
        </div>
        <div style="font-size:11px;color:#6B6258;margin-top:4px;">${shop.address}</div>
        <div style="font-size:11px;color:#181512;margin-top:4px;font-weight:500;">${shop.phone}</div>
        <a href="${shop.url}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:6px;font-size:12px;color:#9A7430;font-weight:600;text-decoration:underline;">${shop.domain} ↗</a>
        ${catalogBtnHtml}
      </div>
    `;

    const marker = L.marker(shop.coords, { icon }).addTo(mapInstance);
    marker.bindPopup(popupHtml);
    marker.on("click", () => {
      setActiveMapShop(shop.id, false);
    });
    markersByShopId[shop.id] = marker;
  });
}

function setActiveMapShop(shopId, shouldFly = true) {
  state.activeMapShopId = shopId;
  document.querySelectorAll(".custom-pin").forEach(el => el.classList.remove("active"));
  const pin = document.getElementById(`pin-${shopId}`);
  if (pin) pin.classList.add("active");

  const shop = getShopById(shopId);
  if (mapInstance && shop && shouldFly) {
    mapInstance.flyTo(shop.coords, 15, { duration: 0.7 });
    const marker = markersByShopId[shopId];
    if (marker) {
      setTimeout(() => marker.openPopup(), 350);
    }
  }
  renderMapShopsList();
}

window.filterByShopFromMap = function(shopId) {
  state.selectedShop = shopId;
  renderShopFilterPills();
  renderProducts();
  const el = document.getElementById("katalog");
  if (el) el.scrollIntoView({ behavior: "smooth" });
  showToast(t("shopFilterToast")(getShopById(shopId).name));
};

function renderShopFilterPills() {
  const container = document.getElementById("shop-filter-pills");
  if (!container) return;

  const shopsWithProducts = SHOPS.filter(s => PRODUCTS.some(p => p.shopId === s.id));
  const allBtnActive = state.selectedShop === "all";

  let html = `
    <button type="button" data-shop="all" class="shop-pill shrink-0 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${allBtnActive ? "bg-obsidian text-ivory shadow-sm" : "bg-white border border-[#E4DACB] text-obsidian/80 hover:border-gold-500"}">
      ${t("allShops")} <span class="opacity-70 ml-1">${PRODUCTS.length}</span>
    </button>
  `;

  shopsWithProducts.forEach(shop => {
    const count = PRODUCTS.filter(p => p.shopId === shop.id).length;
    const active = state.selectedShop === shop.id;
    html += `
      <button type="button" data-shop="${shop.id}" class="shop-pill shrink-0 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${active ? "bg-gold-500 text-white shadow-sm" : "bg-white border border-[#E4DACB] text-obsidian/80 hover:border-gold-500"}">
        ${shop.name} <span class="opacity-75 ml-1">${count}</span>
      </button>
    `;
  });

  container.innerHTML = html;
  container.querySelectorAll(".shop-pill").forEach(btn => {
    btn.addEventListener("click", () => {
      state.selectedShop = btn.dataset.shop;
      renderShopFilterPills();
      renderProducts();
    });
  });
}

function getFilteredProducts() {
  const q = state.searchQuery.trim().toLowerCase();
  let list = PRODUCTS.filter(item => {
    if (state.selectedShop !== "all" && item.shopId !== state.selectedShop) return false;
    if (state.selectedGender !== "all" && item.gender !== state.selectedGender) return false;
    if (state.selectedNote !== "all") {
      const keywords = state.selectedNote.split("|");
      const noteHay = `${item.notes} ${item.name}`.toLowerCase();
      if (!keywords.some(k => noteHay.includes(k))) return false;
    }
    if (q) {
      const shopName = getShopById(item.shopId).name.toLowerCase();
      const hay = `${item.brand} ${item.name} ${item.notes} ${shopName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (state.sortBy === "price-asc") {
    list = [...list].sort((a, b) => (a.price ?? 999999999) - (b.price ?? 999999999));
  } else if (state.sortBy === "price-desc") {
    list = [...list].sort((a, b) => (b.price ?? -1) - (a.price ?? -1));
  } else if (state.sortBy === "discount") {
    list = [...list].sort((a, b) => b.discount - a.discount);
  }
  return list;
}

function renderProducts() {
  const grid = document.getElementById("products-grid");
  const empty = document.getElementById("empty-state");
  const meta = document.getElementById("results-meta");
  if (!grid || !empty || !meta) return;

  const list = getFilteredProducts();
  meta.textContent = t("showingCount")(list.length);

  // Katta katalog: sahifalab ko'rsatamiz. Filtr o'zgarsa, boshidan boshlaymiz.
  const filterKey = [state.selectedShop, state.selectedGender, state.selectedNote, state.searchQuery, state.sortBy].join("|");
  if (filterKey !== renderProducts.lastKey) { renderProducts.lastKey = filterKey; state.visibleCount = PAGE_SIZE; }
  const fullLength = list.length;
  list.splice(state.visibleCount);

  if (list.length === 0) {
    grid.innerHTML = "";
    empty.classList.remove("hidden");
    return;
  }

  empty.classList.add("hidden");
  grid.innerHTML = list.map((item, idx) => {
    const shop = getShopById(item.shopId);
    const isFav = state.favorites.includes(item.id);
    const delayMs = Math.min(idx * 40, 320);
    const offers = getOffers(item);
    const isCheapest = offers.length > 1 && offers[0].id === item.id;
    return `
      <article style="animation-delay:${delayMs}ms" class="card-animate group bg-white rounded-3xl border border-[#E8E0D4] hover:border-gold-400 hover:-translate-y-1.5 hover:shadow-xl transition-all duration-300 overflow-hidden flex flex-col">
        <div class="relative aspect-[4/3] sm:aspect-square bg-sand overflow-hidden">
          <img src="${item.image}" data-fallback="${IMAGES.amber}" alt="${item.brand} ${item.name}" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" loading="lazy" decoding="async" referrerpolicy="no-referrer" />
          <div class="absolute top-3 left-3 flex flex-wrap gap-1.5">
            <span class="px-2.5 py-1 rounded-full bg-obsidian/80 backdrop-blur-sm text-ivory text-[11px] font-medium">${shop.name}</span>
            ${item.discount > 0 ? `<span class="px-2.5 py-1 rounded-full bg-rose-600 text-white text-[11px] font-bold">−${item.discount}%</span>` : ""}
            ${isCheapest ? `<span class="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-bold">${t("cmpCheapest")}</span>` : ""}
            ${item.tier === "premium" ? `<span class="px-2.5 py-1 rounded-full bg-gold-500 text-white text-[11px] font-bold">${t("premiumBadge")}</span>` : ""}
          </div>
          <button type="button" data-fav-id="${item.id}" aria-label="Saralanganlarga qo'shish" class="fav-toggle-btn absolute top-3 right-3 w-9 h-9 rounded-full bg-white/90 hover:bg-white shadow-sm flex items-center justify-center transition-transform active:scale-90 cursor-pointer">
            <i data-lucide="heart" class="w-4 h-4 ${isFav ? "fill-rose-500 text-rose-500" : "text-obsidian/60"}"></i>
          </button>
          ${(item.gender || item.volume) ? `<span class="absolute bottom-3 left-3 px-2.5 py-0.5 rounded-full bg-white/90 text-[11px] font-medium text-obsidian/75">${[t("gMap")[item.gender] || item.gender, item.volume].filter(Boolean).join(" · ")}</span>` : ""}
        </div>

        <div class="p-4 flex flex-col flex-1">
          <div class="text-[11px] uppercase tracking-wider text-gold-600 font-semibold">${item.brand}</div>
          <h3 class="font-display text-base font-bold text-obsidian mt-0.5 leading-snug line-clamp-2">${item.name}</h3>
          ${item.notes ? `<p class="text-xs text-obsidian/55 mt-1.5 line-clamp-1">${item.notes}</p>` : ""}

          <div class="mt-auto pt-4">
            <div class="flex items-baseline flex-wrap gap-x-2 gap-y-1 mb-3">
              <span class="text-lg font-bold text-obsidian">${formatPrice(item.price)}</span>
              ${item.oldPrice ? `<span class="text-xs text-obsidian/40 line-through">${formatPrice(item.oldPrice)}</span>` : ""}
              ${offers.length > 1 ? `<button type="button" data-detail-id="${item.id}" class="detail-btn ml-auto text-[11px] font-semibold text-gold-600 hover:underline cursor-pointer">${t("cmpBadge")(offers.length)}</button>` : ""}
            </div>
            <div class="grid grid-cols-2 gap-2">
              <button type="button" data-detail-id="${item.id}" class="detail-btn py-2 px-3 rounded-xl bg-sand hover:bg-obsidian hover:text-ivory text-xs font-semibold text-obsidian transition-colors cursor-pointer">
                ${t("detailsBtn")}
              </button>
              <a href="${item.url}" target="_blank" rel="noopener noreferrer" class="py-2 px-3 rounded-xl bg-obsidian hover:bg-gold-600 text-ivory text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1">
                ${t("websiteBtn")} <i data-lucide="arrow-up-right" class="w-3.5 h-3.5"></i>
              </a>
            </div>
          </div>
        </div>
      </article>
    `;
  }).join("");

  const moreWrap = document.getElementById("load-more-wrap");
  if (moreWrap) {
    const left = fullLength - list.length;
    moreWrap.classList.toggle("hidden", left <= 0);
    const moreBtn = document.getElementById("load-more-btn");
    if (moreBtn) moreBtn.textContent = t("loadMore")(Math.min(left, PAGE_SIZE), left);
  }

  grid.querySelectorAll("img[data-fallback]").forEach(img => {
    img.addEventListener("error", () => { if (img.src !== img.dataset.fallback) img.src = img.dataset.fallback; }, { once: true });
  });

  grid.querySelectorAll(".fav-toggle-btn").forEach(btn => {
    btn.addEventListener("click", () => toggleFavorite(btn.dataset.favId));
  });
  grid.querySelectorAll(".detail-btn").forEach(btn => {
    btn.addEventListener("click", () => openProductModal(btn.dataset.detailId));
  });

  if (typeof lucide !== "undefined") lucide.createIcons();
}

function renderMapShopsList() {
  const container = document.getElementById("map-shops-list");
  if (!container) return;
  const q = state.mapSearchQuery.trim().toLowerCase();

  const filtered = SHOPS.filter(s => {
    if (!q) return true;
    return `${s.name} ${s.address} ${s.domain} ${s.segment}`.toLowerCase().includes(q);
  });
  if (state.userPos) {
    filtered.sort((a, b) => distanceKm(state.userPos, a.coords) - distanceKm(state.userPos, b.coords));
  }

  if (filtered.length === 0) {
    container.innerHTML = `<div class="text-center py-8 text-xs text-obsidian/55">${t("mapEmpty")}</div>`;
    return;
  }

  container.innerHTML = filtered.map(shop => {
    const idx = SHOPS.findIndex(s => s.id === shop.id) + 1;
    const active = state.activeMapShopId === shop.id;
    return `
      <button type="button" data-map-shop="${shop.id}" class="map-shop-item w-full text-left p-3 rounded-2xl border transition-all cursor-pointer ${active ? "bg-obsidian text-ivory border-obsidian shadow-md" : "bg-ivory/70 hover:bg-sand border-[#EAE2D6] text-obsidian"}">
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${active ? "bg-gold-500 text-white" : "bg-obsidian text-gold-400"}">${idx}</span>
            <div class="truncate">
              <div class="text-sm font-bold truncate">${shop.name}</div>
              <div class="text-[11px] ${active ? "text-gold-400" : "text-gold-600"} font-medium">${shop.domain}</div>
            </div>
          </div>
          <span class="text-[11px] font-semibold shrink-0 text-right ${active ? "text-gold-400" : "text-obsidian/70"}">★ ${shop.rating.toFixed(1)}${state.userPos ? `<br><span class="font-medium">${formatDistance(distanceKm(state.userPos, shop.coords))}</span>` : ""}</span>
        </div>
        <div class="text-[11px] mt-2 line-clamp-1 ${active ? "text-ivory/75" : "text-obsidian/60"}">${shop.address}</div>
      </button>
    `;
  }).join("");

  container.querySelectorAll(".map-shop-item").forEach(btn => {
    btn.addEventListener("click", () => setActiveMapShop(btn.dataset.mapShop, true));
  });
}

function renderShopsDirectory() {
  const grid = document.getElementById("shops-directory-grid");
  if (!grid) return;

  grid.innerHTML = SHOPS.map(shop => {
    const count = PRODUCTS.filter(p => p.shopId === shop.id).length;
    return `
      <div class="bg-white rounded-3xl p-5 border border-[#E8E0D4] hover:border-gold-400 hover:shadow-lg transition-all flex flex-col">
        <div class="flex items-start justify-between gap-3 mb-3">
          <div>
            <span class="inline-block px-2.5 py-0.5 rounded-full bg-sand text-gold-600 text-[11px] font-semibold mb-1.5">${shop.badge}</span>
            <h3 class="font-display text-xl font-bold text-obsidian">${shop.name}</h3>
          </div>
          <div class="px-2.5 py-1 rounded-xl bg-ivory border border-[#E8E0D4] text-xs font-bold text-obsidian flex items-center gap-1 shrink-0">
            <i data-lucide="star" class="w-3.5 h-3.5 fill-gold-500 text-gold-500"></i> ${shop.rating.toFixed(1)}
          </div>
        </div>

        <p class="text-xs text-obsidian/65 mb-4">${shop.segment}</p>

        <div class="space-y-2 text-xs text-obsidian/75 mb-5">
          <div class="flex items-start gap-2">
            <i data-lucide="map-pin" class="w-4 h-4 text-gold-600 shrink-0 mt-0.5"></i>
            <span>${shop.address}</span>
          </div>
          <div class="flex items-center gap-2">
            <i data-lucide="phone" class="w-4 h-4 text-gold-600 shrink-0"></i>
            <span>${phoneHtml(shop.phone)}</span>
          </div>
          <div class="flex items-center gap-2">
            <i data-lucide="globe" class="w-4 h-4 text-gold-600 shrink-0"></i>
            <a href="${shop.url}" target="_blank" rel="noopener noreferrer" class="text-gold-600 font-semibold hover:underline">${shop.domain}</a>
          </div>
        </div>

        <div class="mt-auto grid grid-cols-2 gap-2 pt-3 border-t border-[#F0E9DF]">
          <button type="button" data-jump-map="${shop.id}" class="jump-map-btn py-2 px-3 rounded-xl bg-sand hover:bg-obsidian hover:text-ivory text-xs font-semibold text-obsidian transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer">
            <i data-lucide="map" class="w-3.5 h-3.5"></i> ${t("onMapBtn")}
          </button>
          ${count > 0
            ? `<button type="button" data-jump-catalog="${shop.id}" class="jump-catalog-btn py-2 px-3 rounded-xl bg-obsidian hover:bg-gold-600 text-ivory text-xs font-semibold transition-colors cursor-pointer">${t("perfumesCountBtn")(count)}</button>`
            : `<a href="${shop.url}" target="_blank" rel="noopener noreferrer" class="py-2 px-3 rounded-xl bg-obsidian hover:bg-gold-600 text-ivory text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1">${t("visitSiteBtn")} <i data-lucide="external-link" class="w-3.5 h-3.5"></i></a>`
          }
        </div>
      </div>
    `;
  }).join("");

  grid.querySelectorAll(".jump-map-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const shopId = btn.dataset.jumpMap;
      document.getElementById("xarita").scrollIntoView({ behavior: "smooth" });
      setTimeout(() => setActiveMapShop(shopId, true), 350);
    });
  });

  grid.querySelectorAll(".jump-catalog-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      window.filterByShopFromMap(btn.dataset.jumpCatalog);
    });
  });

  if (typeof lucide !== "undefined") lucide.createIcons();
}

function openProductModal(productId) {
  const item = PRODUCTS.find(p => p.id === productId);
  if (!item) return;
  trackMetric("productViews");
  const shop = getShopById(item.shopId);
  const isFav = state.favorites.includes(item.id);

  const offers = getOffers(item);
  const compareHtml = offers.length > 1 ? (() => {
    const cheapest = offers[0];
    const saving = offers[offers.length - 1].price - cheapest.price;
    return `
    <div class="mt-4 p-3 rounded-2xl bg-sand/80 border border-[#E6DDD0]">
      <div class="text-[11px] font-bold uppercase tracking-wider text-gold-600 mb-2">${t("cmpTitle")(offers.length)}</div>
      <ul class="space-y-1.5">
        ${offers.map((o, i) => {
          const oShop = getShopById(o.shopId);
          const isThis = o.id === item.id;
          return `<li class="flex items-center justify-between gap-2 text-xs ${isThis ? "font-semibold" : ""}">
            <a href="${o.url}" target="_blank" rel="noopener noreferrer" class="text-obsidian/80 hover:text-gold-600 hover:underline truncate">${escapeHtml(oShop.name)}${o.volume ? ` <span class="text-obsidian/45">· ${escapeHtml(o.volume)}</span>` : ""}${isThis ? ` <span class="text-obsidian/45">(${t("cmpThis")})</span>` : ""}</a>
            <span class="shrink-0 inline-flex items-center gap-1.5">
              ${i === 0 ? `<span class="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">${t("cmpCheapest")}</span>` : ""}
              <strong class="text-obsidian">${formatPrice(o.price)}</strong>
            </span>
          </li>`;
        }).join("")}
      </ul>
      ${saving > 0 ? `<div class="mt-2 text-[11px] text-emerald-700 font-semibold">${t("cmpSave")(formatPrice(saving))}</div>` : ""}
    </div>`;
  })() : "";

  const content = document.getElementById("modal-content");
  content.innerHTML = `
    <div class="sm:col-span-5 bg-sand relative h-56 sm:h-auto sm:min-h-[280px]">
      <img src="${item.image}" alt="${item.brand} ${item.name}" class="w-full h-full object-cover" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='${IMAGES.amber}'" />
      ${item.discount > 0 ? `<span class="absolute top-4 left-4 px-3 py-1 rounded-full bg-rose-600 text-white text-xs font-bold">${t("modalDiscount")(item.discount)}</span>` : ""}
    </div>
    <div class="sm:col-span-7 p-5 sm:p-6 flex flex-col">
      <div class="text-xs uppercase tracking-widest text-gold-600 font-semibold">${item.brand}</div>
      <h3 class="font-display text-2xl font-bold text-obsidian mt-1">${item.name}</h3>
      <div class="text-xs text-obsidian/60 mt-1">${(t("gMap")[item.gender] || item.gender)} · ${item.volume}</div>

      <div class="flex items-baseline gap-2.5 mt-4">
        <span class="text-2xl font-bold text-obsidian">${formatPrice(item.price)}</span>
        ${item.oldPrice ? `<span class="text-sm text-obsidian/40 line-through">${formatPrice(item.oldPrice)}</span>` : ""}
      </div>

      <div class="mt-4 space-y-2 text-xs text-obsidian/80">
        ${item.notes ? `<div><strong class="text-obsidian">${t("modalNotes")}</strong> ${item.notes}</div>` : ""}
        <div><strong class="text-obsidian">${t("modalShop")}</strong> ${shop.name} (${shop.domain})</div>
        <div><strong class="text-obsidian">${t("modalAddress")}</strong> ${shop.address}</div>
        <div><strong class="text-obsidian">${t("modalContact")}</strong> ${phoneHtml(shop.phone)}</div>
      </div>

      ${compareHtml}
      ${item.tier === "premium" ? `<div class="mt-4 p-3 rounded-2xl bg-sand/80 border border-[#E6DDD0] text-[11px] text-obsidian/70"><strong class="text-gold-600">${t("premiumBadge")}.</strong> ${t("premiumNote")}</div>` : ""}

      <div class="mt-auto pt-5 flex flex-wrap gap-2">
        <a href="${item.url}" target="_blank" rel="noopener noreferrer" class="flex-1 py-2.5 px-4 rounded-xl bg-obsidian hover:bg-gold-600 text-ivory text-xs font-semibold text-center transition-colors inline-flex items-center justify-center gap-1.5">
          ${t("modalGoSite")} <i data-lucide="external-link" class="w-3.5 h-3.5"></i>
        </a>
        <button type="button" id="modal-map-btn" class="py-2.5 px-3.5 rounded-xl bg-sand hover:bg-obsidian hover:text-ivory text-xs font-semibold text-obsidian transition-colors cursor-pointer inline-flex items-center gap-1.5">
          <i data-lucide="map-pin" class="w-3.5 h-3.5"></i> ${t("modalMap")}
        </button>
        <button type="button" id="modal-fav-btn" class="py-2.5 px-3.5 rounded-xl border border-[#DFD5C5] hover:border-gold-500 text-xs font-semibold text-obsidian transition-colors cursor-pointer">
          <i data-lucide="heart" class="w-4 h-4 ${isFav ? "fill-rose-500 text-rose-500" : "text-obsidian/70"}"></i>
        </button>
      </div>
    </div>
  `;

  document.getElementById("modal-map-btn").addEventListener("click", () => {
    closeProductModal();
    document.getElementById("xarita").scrollIntoView({ behavior: "smooth" });
    setTimeout(() => setActiveMapShop(shop.id, true), 350);
  });

  document.getElementById("modal-fav-btn").addEventListener("click", () => {
    toggleFavorite(item.id);
    openProductModal(item.id);
  });

  const modal = document.getElementById("product-modal");
  modal.classList.remove("hidden");
  modal.classList.add("flex");
  if (typeof lucide !== "undefined") lucide.createIcons();
}

function closeProductModal() {
  const modal = document.getElementById("product-modal");
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

function toggleFavorite(productId) {
  const idx = state.favorites.indexOf(productId);
  if (idx >= 0) {
    state.favorites.splice(idx, 1);
    showToast(t("favRemoved"));
  } else {
    state.favorites.push(productId);
    showToast(t("favAdded"));
  }
  saveFavorites();
  updateFavBadge();
  renderProducts();
  renderFavDrawer();
}

function updateFavBadge() {
  const badge = document.getElementById("fav-count-badge");
  if (badge) badge.textContent = String(state.favorites.length);
}

function renderFavDrawer() {
  const listEl = document.getElementById("fav-drawer-list");
  const totalEl = document.getElementById("fav-total-price");
  if (!listEl || !totalEl) return;

  const items = state.favorites.map(id => PRODUCTS.find(p => p.id === id)).filter(Boolean);
  const pricedItems = items.filter(i => i.price !== null && i.price !== undefined);
  const total = pricedItems.reduce((sum, item) => sum + item.price, 0);
  totalEl.textContent = total > 0 ? formatPrice(total) : ("0 " + t("currency"));

  if (items.length === 0) {
    listEl.innerHTML = `
      <div class="text-center py-12">
        <div class="w-12 h-12 rounded-2xl bg-sand text-gold-600 flex items-center justify-center mx-auto mb-3">
          <i data-lucide="heart" class="w-5 h-5"></i>
        </div>
        <p class="text-sm font-semibold text-obsidian">${t("favEmptyTitle")}</p>
        <p class="text-xs text-obsidian/55 mt-1">${t("favEmptyDesc")}</p>
      </div>
    `;
    if (typeof lucide !== "undefined") lucide.createIcons();
    return;
  }

  const minPrice = pricedItems.length > 0 ? Math.min(...pricedItems.map(i => i.price)) : -1;
  listEl.innerHTML = items.map(item => {
    const shop = getShopById(item.shopId);
    const isCheapest = items.length > 1 && item.price === minPrice;
    return `
      <div class="bg-white rounded-2xl p-3 border ${isCheapest ? "border-gold-500" : "border-[#E8E0D4]"} flex gap-3 items-center">
        <img src="${item.image}" alt="${item.name}" class="w-16 h-16 rounded-xl object-cover shrink-0 bg-sand" />
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5">
            <span class="text-[10px] font-semibold uppercase text-gold-600 truncate">${shop.name}</span>
            ${isCheapest ? `<span class="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold">${t("cheapestBadge")}</span>` : ""}
          </div>
          <div class="text-xs font-bold text-obsidian truncate mt-0.5">${item.brand} — ${item.name}</div>
          <div class="text-sm font-bold text-obsidian mt-1">${formatPrice(item.price)}</div>
        </div>
        <button type="button" data-remove-fav="${item.id}" aria-label="O'chirish" class="remove-fav-btn p-2 rounded-xl hover:bg-sand text-obsidian/50 hover:text-rose-600 transition-colors cursor-pointer">
          <i data-lucide="trash-2" class="w-4 h-4"></i>
        </button>
      </div>
    `;
  }).join("");

  listEl.querySelectorAll(".remove-fav-btn").forEach(btn => {
    btn.addEventListener("click", () => toggleFavorite(btn.dataset.removeFav));
  });

  if (typeof lucide !== "undefined") lucide.createIcons();
}

function bindEvents() {
  document.getElementById("search-input").addEventListener("input", e => {
    state.searchQuery = e.target.value;
    renderProducts();
  });

  document.getElementById("sort-select").addEventListener("change", e => {
    state.sortBy = e.target.value;
    renderProducts();
  });

  document.querySelectorAll(".gender-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      state.selectedGender = btn.dataset.gender;
      document.querySelectorAll(".gender-btn").forEach(b => {
        const active = b.dataset.gender === state.selectedGender;
        b.className = `gender-btn px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${active ? "bg-obsidian text-ivory" : "bg-white border border-[#E4DACB] text-obsidian/80 hover:border-gold-500"}`;
      });
      renderProducts();
    });
  });

  document.getElementById("reset-filters-btn").addEventListener("click", () => {
    state.selectedShop = "all";
    state.selectedGender = "all";
    state.selectedNote = "all";
    state.searchQuery = "";
    state.sortBy = "default";
    updateNoteButtonsUI();
    document.getElementById("search-input").value = "";
    document.getElementById("sort-select").value = "default";
    document.querySelectorAll(".gender-btn").forEach(b => {
      const active = b.dataset.gender === "all";
      b.className = `gender-btn px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${active ? "bg-obsidian text-ivory" : "bg-white border border-[#E4DACB] text-obsidian/80 hover:border-gold-500"}`;
    });
    renderShopFilterPills();
    renderProducts();
  });

  document.querySelectorAll(".banner-filter-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      window.filterByShopFromMap(btn.dataset.bannerShop);
    });
  });

  document.getElementById("map-shop-search").addEventListener("input", e => {
    state.mapSearchQuery = e.target.value;
    renderMapShopsList();
  });

  document.getElementById("nearest-shop-btn").addEventListener("click", locateNearestShop);
  document.getElementById("load-more-btn").addEventListener("click", () => {
    state.visibleCount += PAGE_SIZE;
    renderProducts();
  });

  document.getElementById("reset-map-btn").addEventListener("click", () => {
    if (!mapInstance) return;
    const bounds = L.latLngBounds(SHOPS.map(s => s.coords));
    mapInstance.fitBounds(bounds.pad(0.18));
    state.activeMapShopId = null;
    document.querySelectorAll(".custom-pin").forEach(el => el.classList.remove("active"));
    renderMapShopsList();
  });

  document.getElementById("close-modal-btn").addEventListener("click", closeProductModal);
  document.getElementById("product-modal").addEventListener("click", e => {
    if (e.target.id === "product-modal") closeProductModal();
  });

  const favOverlay = document.getElementById("fav-drawer-overlay");
  document.getElementById("open-fav-btn").addEventListener("click", () => {
    renderFavDrawer();
    favOverlay.classList.remove("hidden");
  });
  document.getElementById("close-fav-btn").addEventListener("click", () => favOverlay.classList.add("hidden"));
  favOverlay.addEventListener("click", e => {
    if (e.target.id === "fav-drawer-overlay") favOverlay.classList.add("hidden");
  });
  document.getElementById("clear-fav-btn").addEventListener("click", () => {
    state.favorites = [];
    saveFavorites();
    updateFavBadge();
    renderProducts();
    renderFavDrawer();
    showToast(t("favCleared"));
  });

  const mobileMenuBtn = document.getElementById("mobile-menu-btn");
  const mobileMenu = document.getElementById("mobile-menu");
  mobileMenuBtn.addEventListener("click", () => {
    mobileMenu.classList.toggle("hidden");
  });
  document.querySelectorAll(".mobile-nav-link").forEach(link => {
    link.addEventListener("click", () => mobileMenu.classList.add("hidden"));
  });

  // Scent note filter chips
  document.querySelectorAll(".note-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      state.selectedNote = btn.dataset.note;
      updateNoteButtonsUI();
      renderProducts();
    });
  });

  // Quiz modal triggers
  document.getElementById("open-quiz-btn").addEventListener("click", openQuizModal);
  document.getElementById("catalog-quiz-btn").addEventListener("click", openQuizModal);
  document.getElementById("mobile-quiz-btn").addEventListener("click", () => {
    mobileMenu.classList.add("hidden");
    openQuizModal();
  });
  document.getElementById("close-quiz-btn").addEventListener("click", closeQuizModal);
  document.getElementById("quiz-modal").addEventListener("click", e => {
    if (e.target.id === "quiz-modal") closeQuizModal();
  });

  // Roulette triggers
  document.getElementById("roulette-btn").addEventListener("click", () => { trackMetric("interactions"); openRoulette(); });
  document.getElementById("close-roulette-btn").addEventListener("click", closeRoulette);
  document.getElementById("roulette-modal").addEventListener("click", e => {
    if (e.target.id === "roulette-modal") closeRoulette();
  });

  // Perfume Lab controls
  document.getElementById("lab-conc-slider").addEventListener("input", e => {
    labState.conc = Number(e.target.value);
    renderPerfumeLab();
  });
  document.getElementById("lab-spray-btn").addEventListener("click", () => {
    trackMetric("interactions");
    const topObj = LAB_NOTES.top.find(n => n.id === labState.top) || LAB_NOTES.top[0];
    playSpraySound();
    spawnMistBurst(topObj.color);
    showToast(t("labSprayToast"));
  });

  // 1v1 Perfume Battle controls
  document.getElementById("battle-btn").addEventListener("click", () => { trackMetric("interactions"); openBattleModal(); });
  document.getElementById("close-battle-btn").addEventListener("click", closeBattleModal);
  document.getElementById("battle-modal").addEventListener("click", e => {
    if (e.target.id === "battle-modal") closeBattleModal();
  });

  // Registration / Login modal triggers
  document.getElementById("open-auth-btn").addEventListener("click", () => openAuthModal("register"));
  document.getElementById("mobile-auth-btn").addEventListener("click", () => {
    mobileMenu.classList.add("hidden");
    openAuthModal("register");
  });
  document.getElementById("close-auth-btn").addEventListener("click", closeAuthModal);
  document.getElementById("auth-modal").addEventListener("click", e => {
    if (e.target.id === "auth-modal") closeAuthModal();
  });

  // Admin Dashboard modal triggers
  document.getElementById("open-admin-btn").addEventListener("click", openAdminModal);
  document.getElementById("mobile-admin-btn").addEventListener("click", () => {
    mobileMenu.classList.add("hidden");
    openAdminModal();
  });
  document.getElementById("close-admin-btn").addEventListener("click", closeAdminModal);
  document.getElementById("admin-modal").addEventListener("click", e => {
    if (e.target.id === "admin-modal") closeAdminModal();
  });
}

let seasonAnimFrame = null;

function updateNoteButtonsUI() {
  document.querySelectorAll(".note-btn").forEach(b => {
    const active = b.dataset.note === state.selectedNote;
    b.className = active
      ? "note-btn shrink-0 px-3 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer bg-sand text-obsidian border border-gold-500"
      : "note-btn shrink-0 px-3 py-1 rounded-full text-[11px] font-medium transition-all cursor-pointer bg-white border border-[#E8E0D4] text-obsidian/75 hover:border-gold-500";
  });
}

function initSeasonalEffects() {
  const canvas = document.getElementById("autumn-leaves-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  let width = window.innerWidth;
  let height = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener("resize", resize);

  const palettes = {
    autumn: [
      { main: "#D97724", tip: "#8F2D1C", vein: "rgba(255,238,205,0.45)" },
      { main: "#E2A83B", tip: "#B5541C", vein: "rgba(255,244,214,0.45)" },
      { main: "#B83B24", tip: "#6B1D14", vein: "rgba(255,222,198,0.4)" },
      { main: "#C95E20", tip: "#8A3316", vein: "rgba(255,235,200,0.42)" },
      { main: "#D4A045", tip: "#91611E", vein: "rgba(255,248,220,0.45)" }
    ],
    winter: ["#FFFFFF", "#F0F7FF", "#E0EEFF", "#DBEAFE"],
    spring: [
      { base: "#F47296", tip: "#FFF0F5" },
      { base: "#F994B2", tip: "#FFF5F8" },
      { base: "#EC6A8E", tip: "#FFE4EE" },
      { base: "#FBB4C8", tip: "#FFFFFF" }
    ],
    summer: ["#FDE68A", "#FCD34D", "#F59E0B", "#FEF3C7"],
    doomsday: ["#10B981", "#34D399", "#6EE7B7", "#059669", "#A7F3D0"]
  };

  const seasonBtnStyles = {
    autumn: "bg-amber-100 text-amber-900",
    winter: "bg-sky-100 text-sky-900",
    spring: "bg-pink-100 text-pink-900",
    summer: "bg-yellow-100 text-amber-900",
    doomsday: "bg-emerald-500 text-black shadow-md",
    off: "bg-obsidian text-ivory"
  };

  let lightningBolts = [];
  let particles = [];
  let windTime = 0;
  let pointerBreeze = 0;
  let lastPointerX = null;

  window.addEventListener("pointermove", e => {
    if (lastPointerX !== null) {
      const dx = Math.max(-24, Math.min(24, e.clientX - lastPointerX));
      pointerBreeze = Math.max(-2.2, Math.min(2.2, pointerBreeze + dx * 0.035));
    }
    lastPointerX = e.clientX;
  }, { passive: true });

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function createParticle(season, randomY) {
    const z = 0.35 + Math.random() * 0.65; // 0.35 (uzoq) .. 1.0 (yaqin)
    if (season === "winter") {
      const roll = Math.random();
      const kind = roll < 0.32 ? 1 : (roll < 0.85 ? 0 : 2); // 1: kristall qor, 0: yumshoq qor, 2: muz uchquni
      const baseSize = kind === 1 ? (5 + z * 5.5) : (kind === 0 ? (2.2 + z * 3.6) : (1.5 + z * 2.2));
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -20 - Math.random() * 70,
        z,
        kind,
        size: baseSize,
        speedY: (0.45 + Math.random() * 0.65) * (0.55 + z * 0.75),
        speedX: (-0.18 + Math.random() * 0.36) * z,
        swayAmp: (0.28 + Math.random() * 0.55) * z,
        swayFreq: 0.7 + Math.random() * 1.1,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.018 * (kind === 1 ? 1.4 : 0.4),
        twinklePhase: Math.random() * Math.PI * 2,
        twinkleSpeed: 1.5 + Math.random() * 2.5,
        color: pick(palettes.winter),
        alpha: (0.42 + z * 0.48) * (kind === 0 ? 0.9 : 1),
        phase: Math.random() * Math.PI * 2
      };
    }
    if (season === "doomsday") {
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : height + 20 + Math.random() * 80,
        z,
        size: (1.8 + Math.random() * 4.2) * (0.6 + z * 0.65),
        speedY: -(0.9 + Math.random() * 1.8) * (0.6 + z * 0.7),
        speedX: (-0.4 + Math.random() * 0.8) * z,
        swayAmp: (0.5 + Math.random() * 0.9) * z,
        swayFreq: 1.2 + Math.random() * 1.8,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.06,
        color: pick(palettes.doomsday),
        alpha: 0.35 + z * 0.6,
        pulseSpeed: 2.5 + Math.random() * 3.5,
        phase: Math.random() * Math.PI * 2
      };
    }
    if (season === "summer") {
      const kind = Math.random() < 0.25 ? 1 : 0; // 0: iliq quyosh uchquni, 1: yulduzcha shu'la
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : height + 20 + Math.random() * 60,
        z,
        kind,
        size: (2.5 + Math.random() * 5.5) * (0.55 + z * 0.65),
        speedY: -(0.22 + Math.random() * 0.48) * (0.6 + z * 0.6),
        speedX: (-0.2 + Math.random() * 0.4) * z,
        swayAmp: (0.35 + Math.random() * 0.6) * z,
        swayFreq: 0.8 + Math.random() * 1.2,
        angle: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.015,
        color: pick(palettes.summer),
        alpha: 0.28 + z * 0.52,
        pulseSpeed: 1.4 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2
      };
    }
    if (season === "spring") {
      const kind = Math.random() < 0.16 ? 1 : 0; // 0: sakura gulbargi, 1: butun 5 bargli gul
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -25 - Math.random() * 75,
        z,
        kind,
        size: (kind === 1 ? 6.5 : 5.5 + Math.random() * 4.5) * (0.6 + z * 0.6),
        speedY: (0.45 + Math.random() * 0.65) * (0.55 + z * 0.65),
        speedX: (0.18 + Math.random() * 0.45) * z,
        swayAmp: (0.55 + Math.random() * 0.85) * z,
        swayFreq: 0.9 + Math.random() * 1.1,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.032,
        flip: Math.random() * Math.PI * 2,
        flipSpeed: 1.2 + Math.random() * 1.6,
        color: pick(palettes.spring),
        alpha: 0.48 + z * 0.44,
        phase: Math.random() * Math.PI * 2
      };
    }
    // autumn
    return {
      x: Math.random() * width,
      y: randomY ? Math.random() * height : -35 - Math.random() * 85,
      z,
      kind: Math.floor(Math.random() * 3), // 0: chinor, 1: eman, 2: qayin
      size: (8 + Math.random() * 8) * (0.55 + z * 0.65),
      speedY: (0.55 + Math.random() * 0.85) * (0.55 + z * 0.65),
      speedX: (-0.2 + Math.random() * 0.5) * z,
      swayAmp: (0.6 + Math.random() * 1.0) * z,
      swayFreq: 0.8 + Math.random() * 1.1,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.03,
      flip: Math.random() * Math.PI * 2,
      flipSpeed: 1.1 + Math.random() * 1.5,
      color: pick(palettes.autumn),
      alpha: 0.45 + z * 0.48,
      phase: Math.random() * Math.PI * 2
    };
  }

  function rebuildParticles(season) {
    if (season === "off") {
      particles = [];
      lightningBolts = [];
      return;
    }
    const baseCount = season === "winter" ? 64 : (season === "doomsday" ? 56 : (season === "spring" ? 42 : (season === "summer" ? 36 : 38)));
    const count = Math.min(baseCount, Math.max(22, Math.floor(width / 24)));
    particles = Array.from({ length: count }, () => createParticle(season, true));
    particles.sort((a, b) => a.z - b.z);
  }

  function drawSnowflake(p) {
    const r = p.size;
    if (p.kind === 0) {
      // Soft atmospheric snow orb with subtle cool rim so it's crisp on light ivory too
      ctx.globalAlpha = p.alpha;
      const g = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.45);
      g.addColorStop(0, "rgba(255, 255, 255, 0.98)");
      g.addColorStop(0.5, "rgba(224, 240, 255, 0.72)");
      g.addColorStop(0.82, "rgba(147, 197, 253, 0.28)");
      g.addColorStop(1, "rgba(147, 197, 253, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (p.kind === 2) {
      // Tiny ice glint
      const twinkle = 0.45 + 0.55 * Math.sin(windTime * p.twinkleSpeed + p.twinklePhase);
      ctx.globalAlpha = p.alpha * twinkle;
      ctx.fillStyle = "#FFFFFF";
      ctx.shadowColor = "rgba(96, 165, 250, 0.7)";
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.5);
      ctx.lineTo(r * 0.45, 0);
      ctx.lineTo(0, r * 1.5);
      ctx.lineTo(-r * 0.45, 0);
      ctx.closePath();
      ctx.fill();
      return;
    }
    // 6-pointed dendritic crystal snowflake
    ctx.rotate(p.angle);
    ctx.globalAlpha = p.alpha;
    ctx.shadowColor = "rgba(59, 130, 246, 0.45)";
    ctx.shadowBlur = 4 * p.z;
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineCap = "round";
    ctx.lineWidth = Math.max(0.9, r * 0.14);

    for (let k = 0; k < 6; k++) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -r);
      // Inner & outer crystal side branches
      const b1 = -r * 0.45;
      const b2 = -r * 0.72;
      ctx.moveTo(-r * 0.24, b1 + r * 0.18);
      ctx.lineTo(0, b1);
      ctx.lineTo(r * 0.24, b1 + r * 0.18);
      ctx.moveTo(-r * 0.18, b2 + r * 0.14);
      ctx.lineTo(0, b2);
      ctx.lineTo(r * 0.18, b2 + r * 0.14);
      ctx.stroke();
      ctx.rotate(Math.PI / 3);
    }
    ctx.fillStyle = "#E0F2FE";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSpringPetal(p) {
    const r = p.size;
    ctx.rotate(p.angle);
    if (p.kind === 1) {
      // 5-petal sakura blossom
      ctx.globalAlpha = p.alpha * 0.92;
      ctx.shadowColor = "rgba(236, 72, 153, 0.18)";
      ctx.shadowBlur = 4;
      for (let i = 0; i < 5; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI * 2) / 5);
        const g = ctx.createLinearGradient(0, 0, 0, -r);
        g.addColorStop(0, p.color.base);
        g.addColorStop(1, p.color.tip);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(r * 0.45, -r * 0.35, r * 0.4, -r * 0.9, 0.08 * r, -r * 0.85);
        ctx.lineTo(0, -r * 0.72);
        ctx.lineTo(-0.08 * r, -r * 0.85);
        ctx.bezierCurveTo(-r * 0.4, -r * 0.9, -r * 0.45, -r * 0.35, 0, 0);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = "#F59E0B";
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    // Single notched sakura petal with 3D flutter
    const tilt = Math.cos(p.flip);
    ctx.scale(1, 0.35 + 0.65 * Math.abs(tilt));
    ctx.globalAlpha = p.alpha;
    ctx.shadowColor = "rgba(190, 24, 93, 0.14)";
    ctx.shadowBlur = 4 * p.z;

    const grad = ctx.createLinearGradient(0, r * 0.9, 0, -r);
    grad.addColorStop(0, p.color.base);
    grad.addColorStop(0.75, p.color.tip);
    grad.addColorStop(1, "#FFFFFF");
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(0, r * 0.9);
    ctx.bezierCurveTo(r * 0.85, r * 0.3, r * 0.78, -r * 0.75, r * 0.22, -r);
    ctx.lineTo(0, -r * 0.74);
    ctx.lineTo(-r * 0.22, -r);
    ctx.bezierCurveTo(-r * 0.78, -r * 0.75, -r * 0.85, r * 0.3, 0, r * 0.9);
    ctx.closePath();
    ctx.fill();

    // Delicate inner vein
    ctx.strokeStyle = "rgba(244, 114, 150, 0.35)";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(0, r * 0.8);
    ctx.quadraticCurveTo(r * 0.05, 0, 0, -r * 0.6);
    ctx.stroke();
  }

  function drawAutumnLeaf(p) {
    const r = p.size;
    const tilt = Math.cos(p.flip);
    ctx.rotate(p.angle);
    ctx.scale(1, 0.32 + 0.68 * Math.abs(tilt));
    ctx.globalAlpha = p.alpha * (tilt < 0 ? 0.86 : 1);
    ctx.shadowColor = "rgba(50, 25, 10, 0.16)";
    ctx.shadowBlur = 5 * p.z;
    ctx.shadowOffsetY = 2;

    const grad = ctx.createLinearGradient(0, -r, 0, r);
    grad.addColorStop(0, p.color.main);
    grad.addColorStop(1, p.color.tip);
    ctx.fillStyle = grad;

    ctx.beginPath();
    if (p.kind === 0) {
      // Maple-like 5-lobe leaf
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.22, -r * 0.5);
      ctx.lineTo(r * 0.78, -r * 0.58);
      ctx.lineTo(r * 0.52, -r * 0.12);
      ctx.lineTo(r * 0.95, r * 0.12);
      ctx.lineTo(r * 0.42, r * 0.38);
      ctx.lineTo(r * 0.55, r * 0.72);
      ctx.lineTo(0, r * 0.56);
      ctx.lineTo(-r * 0.55, r * 0.72);
      ctx.lineTo(-r * 0.42, r * 0.38);
      ctx.lineTo(-r * 0.95, r * 0.12);
      ctx.lineTo(-r * 0.52, -r * 0.12);
      ctx.lineTo(-r * 0.78, -r * 0.58);
      ctx.lineTo(-r * 0.22, -r * 0.5);
    } else if (p.kind === 1) {
      // Oak-style wavy lobed leaf
      ctx.moveTo(0, -r);
      ctx.bezierCurveTo(r * 0.4, -r * 0.85, r * 0.65, -r * 0.55, r * 0.38, -r * 0.35);
      ctx.bezierCurveTo(r * 0.78, -r * 0.2, r * 0.75, r * 0.15, r * 0.36, r * 0.22);
      ctx.bezierCurveTo(r * 0.65, r * 0.45, r * 0.4, r * 0.72, 0, r * 0.72);
      ctx.bezierCurveTo(-r * 0.4, r * 0.72, -r * 0.65, r * 0.45, -r * 0.36, r * 0.22);
      ctx.bezierCurveTo(-r * 0.75, r * 0.15, -r * 0.78, -r * 0.2, -r * 0.38, -r * 0.35);
      ctx.bezierCurveTo(-r * 0.65, -r * 0.55, -r * 0.4, -r * 0.85, 0, -r);
    } else {
      // Classic pointed birch/alder leaf
      ctx.moveTo(0, -r);
      ctx.bezierCurveTo(r * 0.75, -r * 0.3, r * 0.68, r * 0.5, 0, r * 0.75);
      ctx.bezierCurveTo(-r * 0.68, r * 0.5, -r * 0.75, -r * 0.3, 0, -r);
    }
    ctx.closePath();
    ctx.fill();

    // Stem & veins
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = p.color.vein;
    ctx.lineWidth = Math.max(0.8, r * 0.065);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.82);
    ctx.lineTo(0, r * 1.05); // petiole stem
    ctx.moveTo(0, -r * 0.3);
    ctx.lineTo(r * 0.32, -r * 0.48);
    ctx.moveTo(0, -r * 0.3);
    ctx.lineTo(-r * 0.32, -r * 0.48);
    ctx.moveTo(0, r * 0.12);
    ctx.lineTo(r * 0.38, -r * 0.05);
    ctx.moveTo(0, r * 0.12);
    ctx.lineTo(-r * 0.38, -r * 0.05);
    ctx.stroke();
  }

  function drawSummerMote(p) {
    const pulse = 0.45 + 0.55 * Math.sin(windTime * p.pulseSpeed + p.phase);
    ctx.globalAlpha = p.alpha * pulse;
    const rad = p.size * 2.5;
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rad);
    grad.addColorStop(0, "#FFFBEB");
    grad.addColorStop(0.32, p.color);
    grad.addColorStop(1, "rgba(245, 158, 11, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.fill();

    if (p.kind === 1 && pulse > 0.7) {
      ctx.rotate(p.angle);
      ctx.strokeStyle = "rgba(255, 251, 235, 0.8)";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-rad * 0.7, 0);
      ctx.lineTo(rad * 0.7, 0);
      ctx.moveTo(0, -rad * 0.7);
      ctx.lineTo(0, rad * 0.7);
      ctx.stroke();
    }
  }

  function drawSummerSunbeams() {
    const pulse = 0.75 + 0.25 * Math.sin(windTime * 0.6);
    ctx.save();
    ctx.globalAlpha = 0.075 * pulse;
    const g = ctx.createRadialGradient(width * 0.88, -height * 0.05, 10, width * 0.82, height * 0.1, Math.max(width, height) * 0.68);
    g.addColorStop(0, "#FDE047");
    g.addColorStop(0.45, "#FBBF24");
    g.addColorStop(1, "rgba(251, 191, 36, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  function drawDoomsdayEmber(p) {
    const glow = p.alpha * (0.55 + 0.45 * Math.sin(windTime * p.pulseSpeed + p.phase));
    ctx.globalAlpha = glow;
    const rad = p.size * 3.1;
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rad);
    grad.addColorStop(0, "#ECFDF5");
    grad.addColorStop(0.32, p.color);
    grad.addColorStop(1, "rgba(16, 185, 129, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawParticle(p, season) {
    ctx.save();
    ctx.translate(p.x, p.y);
    if (season === "winter") drawSnowflake(p);
    else if (season === "spring") drawSpringPetal(p);
    else if (season === "doomsday") drawDoomsdayEmber(p);
    else if (season === "summer") drawSummerMote(p);
    else drawAutumnLeaf(p);
    ctx.restore();
  }

  let lastTs = performance.now();

  function animate(now = performance.now()) {
    const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
    lastTs = now;
    const frameScale = dt * 60;

    ctx.clearRect(0, 0, width, height);
    const season = state.season;

    if (season !== "off") {
      windTime += dt;
      pointerBreeze *= Math.pow(0.92, frameScale);
      const globalGust = Math.sin(windTime * 0.5) * 0.42 + Math.sin(windTime * 1.23) * 0.22 + pointerBreeze;

      if (season === "summer") drawSummerSunbeams();

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.y += p.speedY * frameScale;
        const sway = Math.sin(windTime * p.swayFreq + p.phase) * p.swayAmp;
        p.x += (p.speedX + sway + globalGust * p.z * 0.55) * frameScale;
        p.angle += p.spin * frameScale;
        if (p.flip !== undefined) p.flip += p.flipSpeed * dt;

        if (season === "summer" || season === "doomsday") {
          if (p.y < -35) particles[i] = createParticle(season, false);
        } else {
          if (p.y > height + 45) particles[i] = createParticle(season, false);
        }
        if (p.x > width + 45) p.x = -35;
        else if (p.x < -45) p.x = width + 35;

        drawParticle(p, season);
      }

      // Branched arcane lightning arcs in Avengers: Doomsday mode
      if (season === "doomsday") {
        if (Math.random() < 0.025 * frameScale && lightningBolts.length < 2) {
          const startX = Math.random() < 0.5 ? Math.random() * width * 0.25 : width * 0.75 + Math.random() * width * 0.25;
          const pts = [{ x: startX, y: 0 }];
          const forks = [];
          let cx = startX, cy = 0;
          for (let sIdx = 0; sIdx < 8; sIdx++) {
            cx += (Math.random() - 0.5) * 95;
            cy += height / 8;
            pts.push({ x: cx, y: cy });
            if (sIdx > 1 && sIdx < 6 && Math.random() < 0.45) {
              forks.push([
                { x: cx, y: cy },
                { x: cx + (Math.random() - 0.5) * 85, y: cy + 45 + Math.random() * 45 },
                { x: cx + (Math.random() - 0.5) * 110, y: cy + 85 + Math.random() * 55 }
              ]);
            }
          }
          lightningBolts.push({ pts, forks, life: 1.0 });
        }
        for (let b = lightningBolts.length - 1; b >= 0; b--) {
          const bolt = lightningBolts[b];
          ctx.save();
          ctx.globalAlpha = bolt.life * 0.68;
          ctx.strokeStyle = "#34D399";
          ctx.shadowColor = "#10B981";
          ctx.shadowBlur = 16;
          ctx.lineWidth = 2.1;
          ctx.beginPath();
          bolt.pts.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y));
          ctx.stroke();
          ctx.lineWidth = 1.1;
          bolt.forks.forEach(fk => {
            ctx.beginPath();
            fk.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y));
            ctx.stroke();
          });
          ctx.restore();
          bolt.life -= 0.055 * frameScale;
          if (bolt.life <= 0) lightningBolts.splice(b, 1);
        }
      }
    }
    seasonAnimFrame = requestAnimationFrame(animate);
  }

  function setSeason(newSeason, notify = true) {
    const wasDoomsday = state.season === "doomsday";
    state.season = newSeason;
    rebuildParticles(newSeason);

    if (newSeason === "doomsday") {
      document.body.classList.add("theme-doomsday");
      if (!wasDoomsday && notify) {
        const flash = document.createElement("div");
        flash.className = "doom-flash-overlay";
        document.body.appendChild(flash);
        setTimeout(() => flash.remove(), 700);
      }
    } else {
      document.body.classList.remove("theme-doomsday");
    }

    document.querySelectorAll(".season-btn").forEach(btn => {
      const active = btn.dataset.season === newSeason;
      const isDoomBtn = btn.dataset.season === "doomsday";
      if (active) {
        btn.className = `season-btn ${isDoomBtn ? "px-2.5 inline-flex items-center gap-1 font-bold" : "px-2 font-semibold"} py-1 rounded-full text-xs transition-all cursor-pointer ${seasonBtnStyles[newSeason]}`;
      } else {
        btn.className = `season-btn ${isDoomBtn ? "px-2.5 inline-flex items-center gap-1 font-bold text-emerald-700 hover:bg-emerald-50" : "px-2 font-semibold text-obsidian/60 hover:bg-sand"} py-1 rounded-full text-xs transition-all cursor-pointer`;
      }
    });
    if (notify) showToast((t("seasonToast") && t("seasonToast")[newSeason]) || "");
  }

  let userPickedSeason = false;
  let lastAutoSeason = getCurrentSeason();

  document.querySelectorAll(".season-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      userPickedSeason = true;
      setSeason(btn.dataset.season, true);
    });
  });

  setSeason(lastAutoSeason, false);
  setInterval(() => {
    if (userPickedSeason) return;
    const current = getCurrentSeason();
    if (current !== lastAutoSeason) {
      lastAutoSeason = current;
      setSeason(current, true);
    }
  }, 60 * 60 * 1000);
  if (seasonAnimFrame) cancelAnimationFrame(seasonAnimFrame);
  animate();
}

// Interactive Perfume Finder Quiz
const quizState = { step: 0, gender: "all", mood: "warm", budget: "any" };

function openQuizModal() {
  quizState.step = 0;
  renderQuizStep();
  const modal = document.getElementById("quiz-modal");
  modal.classList.remove("hidden");
  modal.classList.add("flex");
  if (typeof lucide !== "undefined") lucide.createIcons();
}

function closeQuizModal() {
  const modal = document.getElementById("quiz-modal");
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

function renderQuizStep() {
  const body = document.getElementById("quiz-body");
  if (!body) return;

  if (quizState.step === 0) {
    body.innerHTML = `
      <div class="text-xs font-semibold text-gold-600">${t("quizQ1")}</div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button type="button" data-q-gender="Ayollar" class="quiz-opt p-4 rounded-2xl border border-[#E6DDD0] hover:border-gold-500 hover:bg-sand/60 text-left transition-all cursor-pointer">
          <div class="text-xl mb-1">🌸</div>
          <div class="text-sm font-bold text-obsidian">Ayollar uchun</div>
          <div class="text-[11px] text-obsidian/55 mt-0.5">Nafis, gulli va shirin</div>
        </button>
        <button type="button" data-q-gender="Erkaklar" class="quiz-opt p-4 rounded-2xl border border-[#E6DDD0] hover:border-gold-500 hover:bg-sand/60 text-left transition-all cursor-pointer">
          <div class="text-xl mb-1">🥃</div>
          <div class="text-sm font-bold text-obsidian">Erkaklar uchun</div>
          <div class="text-[11px] text-obsidian/55 mt-0.5">Yog'ochli va jozibali</div>
        </button>
        <button type="button" data-q-gender="Uniseks" class="quiz-opt p-4 rounded-2xl border border-[#E6DDD0] hover:border-gold-500 hover:bg-sand/60 text-left transition-all cursor-pointer">
          <div class="text-xl mb-1">✨</div>
          <div class="text-sm font-bold text-obsidian">Uniseks / Nish</div>
          <div class="text-[11px] text-obsidian/55 mt-0.5">Noyob va zamonaviy</div>
        </button>
      </div>
    `;
    body.querySelectorAll(".quiz-opt").forEach(btn => {
      btn.addEventListener("click", () => {
        quizState.gender = btn.dataset.qGender;
        quizState.step = 1;
        renderQuizStep();
      });
    });
  } else if (quizState.step === 1) {
    body.innerHTML = `
      <div class="text-xs font-semibold text-gold-600">${t("quizQ2")}</div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button type="button" data-q-mood="warm" class="quiz-opt p-4 rounded-2xl border border-[#E6DDD0] hover:border-gold-500 hover:bg-sand/60 text-left transition-all cursor-pointer">
          <div class="text-lg mb-1">🍂 Kuz — Iliq &amp; Yog'ochli</div>
          <div class="text-[11px] text-obsidian/60">Ambra, ud, sandal, dolchin, tamaki</div>
        </button>
        <button type="button" data-q-mood="sweet" class="quiz-opt p-4 rounded-2xl border border-[#E6DDD0] hover:border-gold-500 hover:bg-sand/60 text-left transition-all cursor-pointer">
          <div class="text-lg mb-1">❄️ Qish — Shirin &amp; Sharqona</div>
          <div class="text-[11px] text-obsidian/60">Vanil, za'faron, karamel, rom</div>
        </button>
        <button type="button" data-q-mood="floral" class="quiz-opt p-4 rounded-2xl border border-[#E6DDD0] hover:border-gold-500 hover:bg-sand/60 text-left transition-all cursor-pointer">
          <div class="text-lg mb-1">🌸 Bahor — Gulli &amp; Mayin</div>
          <div class="text-[11px] text-obsidian/60">Yasmin, atirgul, oq mushk, pion</div>
        </button>
        <button type="button" data-q-mood="fresh" class="quiz-opt p-4 rounded-2xl border border-[#E6DDD0] hover:border-gold-500 hover:bg-sand/60 text-left transition-all cursor-pointer">
          <div class="text-lg mb-1">☀️ Yoz — Salqin &amp; Sitrusli</div>
          <div class="text-[11px] text-obsidian/60">Bergamot, limon, dengiz tuzi, neroli</div>
        </button>
      </div>
    `;
    body.querySelectorAll(".quiz-opt").forEach(btn => {
      btn.addEventListener("click", () => {
        quizState.mood = btn.dataset.qMood;
        quizState.step = 2;
        renderQuizStep();
      });
    });
  } else if (quizState.step === 2) {
    body.innerHTML = `
      <div class="text-xs font-semibold text-gold-600">${t("quizQ3")}</div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button type="button" data-q-budget="low" class="quiz-opt p-4 rounded-2xl border border-[#E6DDD0] hover:border-gold-500 hover:bg-sand/60 text-left transition-all cursor-pointer">
          <div class="text-sm font-bold text-obsidian">1 mln gacha</div>
          <div class="text-[11px] text-obsidian/55 mt-1">Hamyonbop va chegirmali</div>
        </button>
        <button type="button" data-q-budget="mid" class="quiz-opt p-4 rounded-2xl border border-[#E6DDD0] hover:border-gold-500 hover:bg-sand/60 text-left transition-all cursor-pointer">
          <div class="text-sm font-bold text-obsidian">1 – 2 mln so'm</div>
          <div class="text-[11px] text-obsidian/55 mt-1">Ommabop lyuks brendlar</div>
        </button>
        <button type="button" data-q-budget="high" class="quiz-opt p-4 rounded-2xl border border-[#E6DDD0] hover:border-gold-500 hover:bg-sand/60 text-left transition-all cursor-pointer">
          <div class="text-sm font-bold text-obsidian">2 mln+ so'm</div>
          <div class="text-[11px] text-obsidian/55 mt-1">Selektiv va nish atirlar</div>
        </button>
      </div>
    `;
    body.querySelectorAll(".quiz-opt").forEach(btn => {
      btn.addEventListener("click", () => {
        quizState.budget = btn.dataset.qBudget;
        quizState.step = 3;
        renderQuizStep();
      });
    });
  } else {
    const moodMap = {
      warm: ["ud", "ambra", "sandal", "kedr", "yog'och", "tamaki", "dolchin", "teri"],
      sweet: ["vanil", "za'faron", "karamel", "rom", "tonka", "xurmo", "asal"],
      floral: ["yasmin", "atirgul", "mushk", "pion", "gul", "nilufar"],
      fresh: ["bergamot", "sitrus", "limon", "dengiz", "neroli", "yalpiz", "olma"]
    };
    const keywords = moodMap[quizState.mood] || [];

    const scored = PRODUCTS.filter(p => p.price !== null).map(p => {
      let score = 55;
      if (p.gender === quizState.gender) score += 22;
      else if (p.gender === "Uniseks") score += 10;

      const hay = `${p.notes} ${p.name}`.toLowerCase();
      const hits = keywords.filter(k => hay.includes(k)).length;
      score += Math.min(18, hits * 9);

      if (quizState.budget === "low" && p.price <= 1050000) score += 12;
      else if (quizState.budget === "mid" && p.price > 1000000 && p.price <= 2000000) score += 12;
      else if (quizState.budget === "high" && p.price >= 2000000) score += 12;

      return { item: p, score: Math.min(99, score) };
    }).sort((a, b) => b.score - a.score).slice(0, 3);

    body.innerHTML = `
      <div class="text-xs font-semibold text-emerald-700">${t("quizResTitle")}</div>
      <div class="space-y-2.5">
        ${scored.map(({ item, score }) => {
          const shop = getShopById(item.shopId);
          return `
            <div class="flex items-center gap-3 p-3 rounded-2xl bg-ivory border border-[#E6DDD0]">
              <img src="${item.image}" alt="${item.name}" class="w-16 h-16 rounded-xl object-cover shrink-0 bg-sand" />
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2">
                  <span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">${t("quizMatchPct")(score)}</span>
                  <span class="text-[11px] text-gold-600 font-semibold truncate">${shop.name}</span>
                </div>
                <div class="text-sm font-bold text-obsidian truncate mt-0.5">${item.brand} — ${item.name}</div>
                <div class="text-xs font-bold text-obsidian/80 mt-0.5">${formatPrice(item.price)}</div>
              </div>
              <button type="button" data-quiz-open="${item.id}" class="quiz-open-btn shrink-0 px-3 py-2 rounded-xl bg-obsidian hover:bg-gold-600 text-ivory text-xs font-semibold transition-colors cursor-pointer">${t("quizView")}</button>
            </div>
          `;
        }).join("")}
      </div>
      <button type="button" id="quiz-restart-btn" class="w-full py-2.5 rounded-xl bg-sand hover:bg-obsidian hover:text-ivory text-xs font-semibold text-obsidian transition-colors cursor-pointer">
        ${t("quizRestart")}
      </button>
    `;
    body.querySelectorAll(".quiz-open-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        closeQuizModal();
        openProductModal(btn.dataset.quizOpen);
      });
    });
    document.getElementById("quiz-restart-btn").addEventListener("click", () => {
      quizState.step = 0;
      renderQuizStep();
    });
  }
}

// Lucky Perfume Roulette
let rouletteInterval = null;
function openRoulette() {
  const modal = document.getElementById("roulette-modal");
  const stage = document.getElementById("roulette-stage");
  modal.classList.remove("hidden");
  modal.classList.add("flex");

  if (rouletteInterval) clearInterval(rouletteInterval);
  let ticks = 0;
  const maxTicks = 14;
  const pool = PRODUCTS.filter(p => p.price !== null);

  rouletteInterval = setInterval(() => {
    const pick = pool[Math.floor(Math.random() * pool.length)];
    const shop = getShopById(pick.shopId);
    ticks += 1;
    const done = ticks >= maxTicks;

    stage.innerHTML = `
      <div class="w-40 h-40 mx-auto rounded-2xl overflow-hidden bg-sand border-2 ${done ? "border-gold-500 shadow-lg scale-105" : "border-[#E6DDD0]"} transition-all mb-4">
        <img src="${pick.image}" alt="${pick.name}" class="w-full h-full object-cover" />
      </div>
      <div class="text-[11px] uppercase tracking-wider text-gold-600 font-semibold">${shop.name}</div>
      <div class="font-display text-xl font-bold text-obsidian mt-0.5">${pick.brand} — ${pick.name}</div>
      <div class="text-base font-bold text-obsidian mt-1">${formatPrice(pick.price)}</div>
      <div class="text-xs text-obsidian/60 mt-1">${pick.notes}</div>
      ${done ? `
        <div class="grid grid-cols-2 gap-2 mt-5">
          <button type="button" id="roulette-again-btn" class="py-2.5 px-3 rounded-xl bg-sand hover:bg-obsidian hover:text-ivory text-xs font-semibold text-obsidian transition-colors cursor-pointer">${t("rouletteAgain")}</button>
          <button type="button" id="roulette-detail-btn" class="py-2.5 px-3 rounded-xl bg-obsidian hover:bg-gold-600 text-ivory text-xs font-semibold transition-colors cursor-pointer">${t("rouletteDetail")}</button>
        </div>
      ` : `<div class="text-xs text-gold-600 font-semibold mt-4 animate-pulse">${t("rouletteSpinning")}</div>`}
    `;

    if (done) {
      clearInterval(rouletteInterval);
      rouletteInterval = null;
      document.getElementById("roulette-again-btn").addEventListener("click", openRoulette);
      document.getElementById("roulette-detail-btn").addEventListener("click", () => {
        closeRoulette();
        openProductModal(pick.id);
      });
    }
  }, 95);
}

function closeRoulette() {
  if (rouletteInterval) {
    clearInterval(rouletteInterval);
    rouletteInterval = null;
  }
  const modal = document.getElementById("roulette-modal");
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

// Interactive Perfume Lab ("O'z atiringni yarat")
const LAB_NOTES = {
  top: [
    { id: "bergamot", label: "🍋 Bergamot", color: "#E8C55A", kw: ["bergamot", "sitrus", "limon"] },
    { id: "berry", label: "🫐 Qora smorodina", color: "#9C4A8B", kw: ["smorodina", "lichi", "o'rik", "shaftoli"] },
    { id: "sea", label: "🌊 Dengiz tuzi", color: "#4BA3C7", kw: ["dengiz", "neroli", "yalpiz"] },
    { id: "pepper", label: "🌶️ Qora qalampir", color: "#C45D3B", kw: ["qalampir", "zanjabil", "dolchin"] }
  ],
  heart: [
    { id: "saffron", label: "🌺 Za'faron", color: "#C86428", kw: ["za'faron", "ziravor", "rom"] },
    { id: "jasmine", label: "🤍 Yasmin", color: "#E6D5B8", kw: ["yasmin", "gul", "nilufar"] },
    { id: "rose", label: "🌹 Atirgul", color: "#D16B7F", kw: ["atirgul", "pion", "geran"] },
    { id: "lavender", label: "💜 Lavanda", color: "#8B72BE", kw: ["lavanda", "choy", "mate"] }
  ],
  base: [
    { id: "oud", label: "🪵 Ud & Ambra", color: "#7D4427", kw: ["ud", "ambra", "yog'och", "kedr", "sandal"] },
    { id: "vanilla", label: "🍦 Vanil", color: "#D49B4B", kw: ["vanil", "tonka", "karamel", "asal"] },
    { id: "musk", label: "☁️ Oq mushk", color: "#B8B2A6", kw: ["mushk", "kashmeran", "pudra"] },
    { id: "leather", label: "🖤 Tamaki & Teri", color: "#4A362C", kw: ["tamaki", "teri", "vetiver"] }
  ]
};

const labState = {
  top: "bergamot",
  heart: "saffron",
  base: "oud",
  conc: 2
};

let audioCtx = null;
function playSpraySound() {
  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    if (!audioCtx) audioCtx = new AudioCtor();
    if (audioCtx.state === "suspended") audioCtx.resume();

    // Crisp pressurized mist noise ("psssht!")
    const duration = 0.28;
    const bufferSize = Math.floor(audioCtx.sampleRate * duration);
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.pow(1 - i / bufferSize, 1.8);
      data[i] = (Math.random() * 2 - 1) * env * 0.45;
    }
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 2600;

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.32, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    noise.start();

    // Subtle sparkling chime
    const osc = audioCtx.createOscillator();
    const oscGain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, audioCtx.currentTime + 0.05);
    osc.frequency.exponentialRampToValueAtTime(1320, audioCtx.currentTime + 0.25);
    oscGain.gain.setValueAtTime(0.06, audioCtx.currentTime + 0.05);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.38);
    osc.connect(oscGain);
    oscGain.connect(audioCtx.destination);
    osc.start(audioCtx.currentTime + 0.05);
    osc.stop(audioCtx.currentTime + 0.4);
  } catch (e) {}
}

function spawnMistBurst(color) {
  const origin = document.getElementById("lab-mist-origin");
  if (!origin) return;
  for (let i = 0; i < 18; i++) {
    const dot = document.createElement("span");
    dot.className = "mist-dot";
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.45;
    const dist = 45 + Math.random() * 75;
    dot.style.setProperty("--tx", `${Math.cos(angle) * dist}px`);
    dot.style.setProperty("--ty", `${Math.sin(angle) * dist}px`);
    dot.style.background = i % 2 === 0 ? color : "#FFFFFF";
    origin.appendChild(dot);
    setTimeout(() => dot.remove(), 900);
  }
}

function renderPerfumeLab() {
  const topObj = LAB_NOTES.top.find(n => n.id === labState.top) || LAB_NOTES.top[0];
  const heartObj = LAB_NOTES.heart.find(n => n.id === labState.heart) || LAB_NOTES.heart[0];
  const baseObj = LAB_NOTES.base.find(n => n.id === labState.base) || LAB_NOTES.base[0];

  const renderGroup = (elId, list, key) => {
    const el = document.getElementById(elId);
    if (!el) return;
    el.innerHTML = list.map(n => {
      const active = labState[key] === n.id;
      return `<button type="button" data-lab-key="${key}" data-lab-val="${n.id}" class="lab-note-btn px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${active ? "bg-obsidian text-ivory shadow-sm" : "bg-ivory border border-[#E4DACB] text-obsidian/80 hover:border-gold-500"}">${n.label}</button>`;
    }).join("");
    el.querySelectorAll(".lab-note-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        labState[btn.dataset.labKey] = btn.dataset.labVal;
        renderPerfumeLab();
      });
    });
  };

  renderGroup("lab-top-notes", LAB_NOTES.top, "top");
  renderGroup("lab-heart-notes", LAB_NOTES.heart, "heart");
  renderGroup("lab-base-notes", LAB_NOTES.base, "base");

  // Update bottle liquid color & custom name
  const liquid = document.getElementById("lab-liquid-fill");
  if (liquid) {
    liquid.style.background = `linear-gradient(180deg, ${topObj.color} 0%, ${heartObj.color} 48%, ${baseObj.color} 100%)`;
    liquid.style.height = labState.conc === 1 ? "64%" : (labState.conc === 2 ? "78%" : "90%");
  }

  const namePrefixes = { bergamot: "Toshkent Tongi", berry: "Chorsu Marvaridi", sea: "Moviy Shabboda", pepper: "Olovli Shleyf" };
  const concNames = { 1: ["Eau de Toilette", "EDT (12%)", "4–6 soat", "52%", "O'rtacha", "50%"], 2: ["Eau de Parfum", "EDP (20%)", "8–10 soat", "78%", "Kuchli", "76%"], 3: ["Extrait de Parfum", "Extrait (32%)", "12–16 soat", "96%", "Juda kuchli", "94%"] };
  const c = concNames[labState.conc] || concNames[2];

  const titleEl = document.getElementById("lab-bottle-title");
  if (titleEl) titleEl.textContent = `${namePrefixes[labState.top] || "Maxsus Ifor"}`;
  const concEl = document.getElementById("lab-bottle-conc");
  if (concEl) concEl.textContent = c[0];
  const concLabel = document.getElementById("lab-conc-label");
  if (concLabel) concLabel.textContent = c[1];
  document.getElementById("lab-longevity-text").textContent = c[2];
  document.getElementById("lab-longevity-bar").style.width = c[3];
  document.getElementById("lab-sillage-text").textContent = c[4];
  document.getElementById("lab-sillage-bar").style.width = c[5];

  // Find closest real perfume from our 32 Tashkent perfumes
  const allKw = [...topObj.kw, ...heartObj.kw, ...baseObj.kw];
  const priced = PRODUCTS.filter(p => p.price !== null);
  let best = priced[0];
  let bestScore = -1;
  priced.forEach(p => {
    const hay = `${p.notes} ${p.name}`.toLowerCase();
    const score = allKw.reduce((acc, k) => acc + (hay.includes(k) ? 1 : 0), 0);
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  });

  const matchShop = getShopById(best.shopId);
  const matchEl = document.getElementById("lab-match-card");
  if (matchEl) {
    matchEl.innerHTML = `
      <div class="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-2xl bg-ivory border border-[#E6DDD0]">
        <div class="flex items-center gap-3 flex-1 min-w-0">
          <img src="${best.image}" alt="${best.name}" class="w-14 h-14 rounded-xl object-cover shrink-0 bg-sand" />
          <div class="min-w-0">
            <div class="text-[11px] font-semibold text-gold-600">${matchShop.name}</div>
            <div class="text-sm font-bold text-obsidian truncate">${best.brand} — ${best.name}</div>
            <div class="text-xs font-bold text-obsidian/80">${formatPrice(best.price)}</div>
          </div>
        </div>
        <button type="button" id="lab-open-match-btn" class="px-4 py-2 rounded-xl bg-obsidian hover:bg-gold-600 text-ivory text-xs font-semibold transition-colors shrink-0 cursor-pointer">
          ${t("labOpenMatch")}
        </button>
      </div>
    `;
    document.getElementById("lab-open-match-btn").addEventListener("click", () => openProductModal(best.id));
  }
}

// 1v1 Perfume Battle ("Atirlar Jangi")
const battleState = { left: null, right: null, round: 1, streak: 0, championId: null };

function pickBattleOpponent(excludeId) {
  const pool = PRODUCTS.filter(p => p.price !== null && p.id !== excludeId);
  return pool[Math.floor(Math.random() * pool.length)];
}

function openBattleModal() {
  const pool = PRODUCTS.filter(p => p.price !== null);
  battleState.left = pool[Math.floor(Math.random() * pool.length)];
  battleState.right = pickBattleOpponent(battleState.left.id);
  battleState.round = 1;
  battleState.streak = 0;
  battleState.championId = null;
  renderBattleStage();
  const modal = document.getElementById("battle-modal");
  modal.classList.remove("hidden");
  modal.classList.add("flex");
  if (typeof lucide !== "undefined") lucide.createIcons();
}

function closeBattleModal() {
  const modal = document.getElementById("battle-modal");
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

function renderBattleStage() {
  const stage = document.getElementById("battle-stage");
  if (!stage || !battleState.left || !battleState.right) return;
  const sides = [
    { key: "left", item: battleState.left },
    { key: "right", item: battleState.right }
  ];
  stage.innerHTML = `
    <div class="flex items-center justify-between text-xs font-semibold text-obsidian/65 mb-3">
      <span>${t("battleRound")(battleState.round)}</span>
      <span>${t("battleStreak")(battleState.streak)}</span>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 relative">
      ${sides.map(({ key, item }) => {
        const shop = getShopById(item.shopId);
        const isChamp = battleState.championId === item.id;
        return `
          <div class="p-4 rounded-2xl border ${isChamp ? "border-gold-500 bg-sand/50" : "border-[#E6DDD0] bg-ivory/60"} hover:border-gold-500 hover:shadow-lg transition-all flex flex-col">
            <div class="relative aspect-square rounded-2xl overflow-hidden bg-sand mb-3">
              <img src="${item.image}" alt="${item.name}" class="w-full h-full object-cover" />
              ${isChamp ? `<span class="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-gold-500 text-white text-[10px] font-bold">${t("battleChamp")}</span>` : ""}
            </div>
            <div class="text-[11px] font-semibold uppercase text-gold-600">${shop.name}</div>
            <div class="font-display text-base font-bold text-obsidian leading-snug mt-0.5">${item.brand} — ${item.name}</div>
            <div class="text-xs text-obsidian/60 mt-1 line-clamp-1">${item.notes}</div>
            <div class="text-sm font-bold text-obsidian mt-2 mb-3">${formatPrice(item.price)}</div>
            <div class="mt-auto grid grid-cols-2 gap-2">
              <button type="button" data-battle-pick="${key}" class="battle-pick-btn py-2 px-3 rounded-xl bg-obsidian hover:bg-gold-600 text-ivory text-xs font-bold transition-all active:scale-95 cursor-pointer">
                ${t("battlePick")}
              </button>
              <button type="button" data-battle-view="${item.id}" class="battle-view-btn py-2 px-3 rounded-xl bg-white border border-[#DFD5C5] hover:border-gold-500 text-obsidian text-xs font-semibold transition-colors cursor-pointer">
                Batafsil
              </button>
            </div>
          </div>
        `;
      }).join("")}
    </div>
  `;

  stage.querySelectorAll(".battle-pick-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const winner = btn.dataset.battlePick === "left" ? battleState.left : battleState.right;
      playSpraySound();
      if (battleState.championId === winner.id) {
        battleState.streak += 1;
      } else {
        battleState.championId = winner.id;
        battleState.streak = 1;
      }
      battleState.round += 1;
      battleState.left = winner;
      battleState.right = pickBattleOpponent(winner.id);
      showToast(t("battleWon")(winner.brand));
      renderBattleStage();
    });
  });

  stage.querySelectorAll(".battle-view-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      closeBattleModal();
      openProductModal(btn.dataset.battleView);
    });
  });
}

// Registration & Login State (localStorage-backed)
let authTab = "register";
let currentUser = loadCurrentUser();

function loadUsers() {
  try {
    const raw = localStorage.getItem("atirmap_users_v1");
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) { return []; }
}

function saveUsers(users) {
  try { localStorage.setItem("atirmap_users_v1", JSON.stringify(users)); } catch (e) {}
}

function loadCurrentUser() {
  try {
    const raw = localStorage.getItem("atirmap_session_v1");
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}

function saveCurrentUser(user) {
  currentUser = user;
  try {
    if (user) localStorage.setItem("atirmap_session_v1", JSON.stringify(user));
    else localStorage.removeItem("atirmap_session_v1");
  } catch (e) {}
  updateAuthButton();
}

function updateAuthButton() {
  const label = document.getElementById("auth-btn-label");
  if (!label) return;
  if (currentUser && currentUser.name) {
    const firstName = currentUser.name.trim().split(/\s+/)[0];
    label.removeAttribute("data-i18n");
    label.textContent = firstName;
  } else {
    label.setAttribute("data-i18n", "authBtn");
    label.textContent = t("authBtn");
  }
}

function openAuthModal(defaultTab = "register") {
  authTab = defaultTab;
  renderAuthModal();
  const modal = document.getElementById("auth-modal");
  modal.classList.remove("hidden");
  modal.classList.add("flex");
  if (typeof lucide !== "undefined") lucide.createIcons();
}

function closeAuthModal() {
  const modal = document.getElementById("auth-modal");
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

function renderAuthModal(errorMsg = "") {
  const body = document.getElementById("auth-modal-body");
  if (!body) return;

  if (currentUser) {
    const initials = escapeHtml(currentUser.name).trim().split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase();
    body.innerHTML = `
      <div class="text-center">
        <div class="w-16 h-16 rounded-2xl bg-obsidian text-gold-400 font-display text-2xl font-bold flex items-center justify-center mx-auto mb-3 shadow-md">${initials}</div>
        <div class="text-[11px] uppercase tracking-wider font-bold text-gold-600">${t("authProfileTitle")}</div>
        <h3 class="font-display text-2xl font-bold text-obsidian mt-0.5">${escapeHtml(currentUser.name)}</h3>
        <p class="text-xs text-obsidian/65 mt-1">${escapeHtml(currentUser.contact)}</p>
      </div>
      <div class="mt-5 p-4 rounded-2xl bg-ivory border border-[#E6DDD0] space-y-2 text-xs">
        <div class="flex items-center justify-between">
          <span class="text-obsidian/65">${t("authPrefLabel")}:</span>
          <strong class="text-obsidian">${escapeHtml(t("gMap")[currentUser.pref] || currentUser.pref)}</strong>
        </div>
        <div class="flex items-center justify-between">
          <span class="text-obsidian/65">${t("authSavedLabel")}</span>
          <strong class="text-obsidian">${state.favorites.length}</strong>
        </div>
      </div>
      <button type="button" id="auth-logout-btn" class="mt-5 w-full py-2.5 rounded-xl bg-sand hover:bg-rose-600 hover:text-white text-obsidian text-xs font-bold transition-colors cursor-pointer">
        ${t("authLogoutBtn")}
      </button>
    `;
    document.getElementById("auth-logout-btn").addEventListener("click", () => {
      saveCurrentUser(null);
      closeAuthModal();
      showToast(t("authLogoutOk"));
    });
    return;
  }

  const isReg = authTab === "register";
  body.innerHTML = `
    <div class="flex p-1 rounded-2xl bg-sand mb-5">
      <button type="button" data-auth-tab="register" class="auth-tab-btn flex-1 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${isReg ? "bg-obsidian text-ivory shadow-xs" : "text-obsidian/70"}">${t("authTabReg")}</button>
      <button type="button" data-auth-tab="login" class="auth-tab-btn flex-1 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${!isReg ? "bg-obsidian text-ivory shadow-xs" : "text-obsidian/70"}">${t("authTabLogin")}</button>
    </div>

    <h3 class="font-display text-2xl font-bold text-obsidian">${isReg ? t("authTitleReg") : t("authTitleLogin")}</h3>
    <p class="text-xs text-obsidian/60 mt-1 mb-4">${t("authSub")}</p>

    ${errorMsg ? `<div class="mb-3 px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">${errorMsg}</div>` : ""}

    <form id="auth-form" class="space-y-3">
      ${isReg ? `
        <div>
          <input id="auth-name" type="text" required placeholder="${t("authNamePh")}" class="w-full px-3.5 py-2.5 rounded-xl bg-ivory border border-[#E4DACB] focus:border-gold-500 focus:outline-none text-sm text-obsidian" />
        </div>
      ` : ""}
      <div>
        <input id="auth-contact" type="text" required placeholder="${t("authContactPh")}" class="w-full px-3.5 py-2.5 rounded-xl bg-ivory border border-[#E4DACB] focus:border-gold-500 focus:outline-none text-sm text-obsidian" />
      </div>
      <div>
        <input id="auth-password" type="password" required placeholder="${t("authPassPh")}" class="w-full px-3.5 py-2.5 rounded-xl bg-ivory border border-[#E4DACB] focus:border-gold-500 focus:outline-none text-sm text-obsidian" />
      </div>
      ${isReg ? `
        <div>
          <label for="auth-pref" class="block text-[11px] font-semibold text-obsidian/65 mb-1">${t("authPrefLabel")}</label>
          <select id="auth-pref" class="w-full px-3.5 py-2.5 rounded-xl bg-ivory border border-[#E4DACB] focus:border-gold-500 focus:outline-none text-sm text-obsidian">
            <option value="Ayollar">${t("genderWomen")}</option>
            <option value="Erkaklar">${t("genderMen")}</option>
            <option value="Uniseks">${t("genderUnisex")}</option>
          </select>
        </div>
      ` : ""}
      <button type="submit" class="w-full py-3 rounded-xl bg-obsidian hover:bg-gold-600 text-ivory text-sm font-bold shadow-md transition-colors cursor-pointer mt-2">
        ${isReg ? t("authSubmitReg") : t("authSubmitLogin")}
      </button>
    </form>
  `;

  body.querySelectorAll(".auth-tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      authTab = btn.dataset.authTab;
      renderAuthModal("");
    });
  });

  document.getElementById("auth-form").addEventListener("submit", async e => {
    e.preventDefault();
    const contact = (document.getElementById("auth-contact").value || "").trim();
    const password = (document.getElementById("auth-password").value || "").trim();
    const users = loadUsers();

    if (isReg) {
      const name = (document.getElementById("auth-name").value || "").trim();
      const pref = document.getElementById("auth-pref").value || "Uniseks";
      if (!name || !contact || !password) return renderAuthModal(t("authErrEmpty"));
      if (password.length < 4) return renderAuthModal(t("authErrPass"));
      if (users.some(u => u.contact.toLowerCase() === contact.toLowerCase())) {
        return renderAuthModal(t("authErrExists"));
      }
      const salt = Math.random().toString(36).slice(2) + Date.now().toString(36);
      const newUser = { name, contact, salt, passwordHash: await hashPassword(password, salt), pref, createdAt: Date.now() };
      users.push(newUser);
      saveUsers(users);
      saveCurrentUser({ name, contact, pref });
      closeAuthModal();
      showToast(t("authRegOk"));
    } else {
      if (!contact || !password) return renderAuthModal(t("authErrEmpty"));
      const found = users.find(u => u.contact.toLowerCase() === contact.toLowerCase());
      let ok = false;
      if (found && found.passwordHash) {
        ok = (await hashPassword(password, found.salt)) === found.passwordHash;
      } else if (found && found.password !== undefined) {
        // Eski versiyada parol ochiq saqlangan — to'g'ri bo'lsa xeshga o'tkazamiz
        ok = found.password === password;
        if (ok) {
          found.salt = Math.random().toString(36).slice(2) + Date.now().toString(36);
          found.passwordHash = await hashPassword(password, found.salt);
          delete found.password;
          saveUsers(users);
        }
      }
      if (!ok) return renderAuthModal(t("authErrInvalid"));
      saveCurrentUser({ name: found.name, contact: found.contact, pref: found.pref });
      closeAuthModal();
      showToast(`${t("authLoginOk")} ${cleanText(found.name)}`);
    }
  });
}

// Live Analytics & Custom Products Storage
let adminUnlocked = false;
let adminActiveTab = "stats";
let adminSelectedImageKey = "amber";
let adminUploadedImageData = null;

function loadAnalytics() {
  try {
    const raw = localStorage.getItem("atirmap_analytics_v1");
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object"
      ? parsed
      : { visits: 0, productViews: 0, interactions: 0, lastVisit: null };
  } catch (e) {
    return { visits: 0, productViews: 0, interactions: 0, lastVisit: null };
  }
}

function saveAnalytics(data) {
  try { localStorage.setItem("atirmap_analytics_v1", JSON.stringify(data)); } catch (e) {}
}

function trackMetric(field) {
  const a = loadAnalytics();
  a[field] = (a[field] || 0) + 1;
  a.lastVisit = new Date().toISOString();
  saveAnalytics(a);
}

function loadCustomProducts() {
  try {
    const raw = localStorage.getItem("atirmap_custom_products_v1");
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) { return []; }
}

function saveCustomProducts(list) {
  try { localStorage.setItem("atirmap_custom_products_v1", JSON.stringify(list)); } catch (e) {}
}

// HTML belgilarini olib tashlaydi (qayta ishlatsa ham natija o'zgarmaydi)
function cleanText(v) { return String(v == null ? "" : v).replace(/[<>"`]/g, "").trim(); }
function sanitizeProduct(p) {
  const safeImage = typeof p.image === "string" && /^(data:image\/(png|jpe?g|webp|gif);base64,|assets\/img\/)/.test(p.image) ? p.image : IMAGES.amber;
  const shop = getShopById(p.shopId) || SHOPS[0];
  return { ...p, shopId: shop.id, brand: cleanText(p.brand), name: cleanText(p.name), volume: cleanText(p.volume),
    notes: cleanText(p.notes), gender: cleanText(p.gender), image: safeImage, url: shop.url,
    price: Number(p.price) || 0, oldPrice: p.oldPrice ? Number(p.oldPrice) : null, discount: Number(p.discount) || 0 };
}

function hydrateCustomProducts() {
  const custom = loadCustomProducts().map(sanitizeProduct);
  custom.forEach(item => {
    if (!PRODUCTS.some(p => p.id === item.id)) {
      PRODUCTS.unshift(item);
    }
  });
}

function updateDynamicProductCounts() {
  const el = document.getElementById("stat-products-count");
  if (el) {
    el.textContent = state.lang === "uz" ? `${PRODUCTS.length} ta` : String(PRODUCTS.length);
  }
}

function openAdminModal() {
  renderAdminBody();
  const modal = document.getElementById("admin-modal");
  modal.classList.remove("hidden");
  modal.classList.add("flex");
  if (typeof lucide !== "undefined") lucide.createIcons();
}

function closeAdminModal() {
  const modal = document.getElementById("admin-modal");
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

// ---- Admin PIN: xeshlangan holda saqlanadi, 5 ta xato urinishdan keyin 30 soniya blok ----
const ADMIN_PIN_KEY = "atirmap_admin_pin_v1";
const ADMIN_PIN_SALT = "admin";
const DEFAULT_ADMIN_PIN = "2026";
const adminGuard = { fails: 0, lockedUntil: 0 };

async function getAdminPinHash() {
  try {
    const saved = localStorage.getItem(ADMIN_PIN_KEY);
    if (saved) return saved;
  } catch (e) {}
  return hashPassword(DEFAULT_ADMIN_PIN, ADMIN_PIN_SALT);
}

async function checkAdminPin(pin) {
  return (await hashPassword(pin, ADMIN_PIN_SALT)) === (await getAdminPinHash());
}

function renderAdminPinChanger(body) {
  const box = document.createElement("form");
  box.id = "admin-change-pin-form";
  box.className = "mt-6 pt-5 border-t border-[#F0E9DF] flex flex-col sm:flex-row gap-2 items-stretch sm:items-center";
  box.innerHTML = `
    <label for="admin-new-pin" class="text-xs font-bold text-obsidian shrink-0">${t("adminChangePin")}</label>
    <input id="admin-new-pin" type="password" autocomplete="new-password" minlength="4" placeholder="${t("adminNewPinPh")}" class="flex-1 px-3 py-2 rounded-xl bg-ivory border border-[#E4DACB] focus:border-gold-500 focus:outline-none text-sm" />
    <button type="submit" class="px-4 py-2 rounded-xl bg-obsidian hover:bg-gold-600 text-ivory text-xs font-bold cursor-pointer">OK</button>
  `;
  box.addEventListener("submit", async e => {
    e.preventDefault();
    const val = (document.getElementById("admin-new-pin").value || "").trim();
    if (val.length < 4) return showToast(t("adminPinTooShort"));
    try { localStorage.setItem(ADMIN_PIN_KEY, await hashPassword(val, ADMIN_PIN_SALT)); } catch (err) {}
    document.getElementById("admin-new-pin").value = "";
    showToast(t("adminPinChanged"));
  });
  body.appendChild(box);
}

function renderAdminBody(errorMsg = "") {
  const body = document.getElementById("admin-modal-body");
  if (!body) return;

  if (!adminUnlocked) {
    body.innerHTML = `
      <div class="max-w-sm mx-auto py-8 text-center">
        <div class="w-14 h-14 rounded-2xl bg-sand text-gold-600 flex items-center justify-center mx-auto mb-4">
          <i data-lucide="lock" class="w-7 h-7"></i>
        </div>
        <h4 class="font-display text-2xl font-bold text-obsidian">${t("adminLoginTitle")}</h4>
        <p class="text-xs text-obsidian/55 mt-1 mb-5">${t("adminPinHintSafe")}</p>
        ${errorMsg ? `<div class="mb-3 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">${errorMsg}</div>` : ""}
        <form id="admin-pin-form" class="space-y-3">
          <input id="admin-pin-input" type="password" autocomplete="current-password" inputmode="numeric" aria-label="PIN" placeholder="${t("adminPinPh")}" class="w-full px-4 py-3 rounded-xl bg-ivory border border-[#E4DACB] focus:border-gold-500 focus:outline-none text-center text-base font-bold tracking-widest text-obsidian" />
          <button type="submit" class="w-full py-3 rounded-xl bg-obsidian hover:bg-gold-600 text-ivory text-sm font-bold transition-colors cursor-pointer">
            ${t("adminEnterBtn")}
          </button>
        </form>
      </div>
    `;
    document.getElementById("admin-pin-form").addEventListener("submit", async e => {
      e.preventDefault();
      const now = Date.now();
      if (adminGuard.lockedUntil > now) {
        return renderAdminBody(t("adminLocked")(Math.ceil((adminGuard.lockedUntil - now) / 1000)));
      }
      const val = (document.getElementById("admin-pin-input").value || "").trim();
      if (val && await checkAdminPin(val)) {
        adminGuard.fails = 0;
        adminUnlocked = true;
        renderAdminBody();
      } else {
        adminGuard.fails++;
        if (adminGuard.fails >= 5) {
          adminGuard.fails = 0;
          adminGuard.lockedUntil = Date.now() + 30000;
          return renderAdminBody(t("adminLocked")(30));
        }
        renderAdminBody(t("adminWrongPin"));
      }
    });
    if (typeof lucide !== "undefined") lucide.createIcons();
    return;
  }

  const analytics = loadAnalytics();
  const users = loadUsers();
  const customProducts = loadCustomProducts();

  const tabsHtml = `
    <div class="flex flex-wrap gap-2 mb-6">
      <button type="button" data-admin-tab="stats" class="admin-tab-btn px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${adminActiveTab === "stats" ? "bg-obsidian text-ivory shadow-sm" : "bg-sand text-obsidian/75 hover:text-obsidian"}">${t("adminTabStats")}</button>
      <button type="button" data-admin-tab="add" class="admin-tab-btn px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${adminActiveTab === "add" ? "bg-obsidian text-ivory shadow-sm" : "bg-sand text-obsidian/75 hover:text-obsidian"}">${t("adminTabAdd")}</button>
      <button type="button" data-admin-tab="manage" class="admin-tab-btn px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${adminActiveTab === "manage" ? "bg-obsidian text-ivory shadow-sm" : "bg-sand text-obsidian/75 hover:text-obsidian"}">${t("adminTabManage")} (${customProducts.length})</button>
    </div>
  `;

  if (adminActiveTab === "stats") {
    const maxPerShop = Math.max(1, ...SHOPS.map(sh => PRODUCTS.filter(p => p.shopId === sh.id).length));
    body.innerHTML = tabsHtml + `
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <div class="p-4 rounded-2xl bg-ivory border border-[#E6DDD0]">
          <div class="flex items-center justify-between text-xs text-obsidian/60 mb-1">
            <span>${t("adminVisits")}</span>
            <span class="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700"><span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span> 1</span>
          </div>
          <div class="text-2xl font-bold text-obsidian">${analytics.visits}</div>
          <div class="text-[10px] text-emerald-700 font-medium mt-0.5">${t("adminOnline")}</div>
        </div>
        <div class="p-4 rounded-2xl bg-ivory border border-[#E6DDD0]">
          <div class="text-xs text-obsidian/60 mb-1">${t("adminUsersCount")}</div>
          <div class="text-2xl font-bold text-obsidian">${users.length}</div>
          <div class="text-[10px] text-gold-600 font-medium mt-0.5">AtirMap Accounts</div>
        </div>
        <div class="p-4 rounded-2xl bg-ivory border border-[#E6DDD0]">
          <div class="text-xs text-obsidian/60 mb-1">${t("adminViews")}</div>
          <div class="text-2xl font-bold text-obsidian">${analytics.productViews}</div>
          <div class="text-[10px] text-obsidian/55 font-medium mt-0.5">${PRODUCTS.length} katalogda</div>
        </div>
        <div class="p-4 rounded-2xl bg-ivory border border-[#E6DDD0]">
          <div class="text-xs text-obsidian/60 mb-1">${t("adminActions")}</div>
          <div class="text-2xl font-bold text-obsidian">${analytics.interactions}</div>
          <div class="text-[10px] text-obsidian/55 font-medium mt-0.5">❤️ ${state.favorites.length}</div>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <!-- Store Distribution Chart -->
        <div class="lg:col-span-6 p-4 rounded-2xl bg-ivory border border-[#E6DDD0]">
          <h4 class="text-xs font-bold uppercase tracking-wider text-gold-600 mb-3">${t("adminDistTitle")}</h4>
          <div class="space-y-2.5">
            ${SHOPS.map(sh => {
              const cnt = PRODUCTS.filter(p => p.shopId === sh.id).length;
              const pct = Math.round((cnt / maxPerShop) * 100);
              return `
                <div>
                  <div class="flex justify-between text-xs mb-1">
                    <span class="font-medium text-obsidian">${sh.name}</span>
                    <span class="font-bold text-obsidian/80">${cnt}</span>
                  </div>
                  <div class="h-2 rounded-full bg-white border border-[#E6DDD0] overflow-hidden">
                    <div class="h-full rounded-full bg-gold-500" style="width:${pct}%"></div>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        </div>

        <!-- Registered Users List -->
        <div class="lg:col-span-6 p-4 rounded-2xl bg-ivory border border-[#E6DDD0]">
          <h4 class="text-xs font-bold uppercase tracking-wider text-gold-600 mb-3">${t("adminUsersTableTitle")} (${users.length})</h4>
          ${users.length === 0 ? `<p class="text-xs text-obsidian/60 py-6 text-center">${t("adminNoUsers")}</p>` : `
            <div class="space-y-2 max-h-64 overflow-y-auto pr-1">
              ${users.map(u => `
                <div class="p-3 rounded-xl bg-white border border-[#E6DDD0] flex items-center justify-between gap-2 text-xs">
                  <div class="min-w-0">
                    <div class="font-bold text-obsidian truncate">${escapeHtml(u.name)}</div>
                    <div class="text-[11px] text-obsidian/60 truncate">${escapeHtml(u.contact)}</div>
                  </div>
                  <span class="px-2 py-0.5 rounded-full bg-sand text-gold-600 text-[10px] font-bold shrink-0">${(t("gMap")[u.pref] || u.pref)}</span>
                </div>
              `).join("")}
            </div>
          `}
        </div>
      </div>
    `;
  } else if (adminActiveTab === "add") {
    const imgKeys = Object.keys(IMAGES);
    body.innerHTML = tabsHtml + `
      <h4 class="font-display text-xl font-bold text-obsidian mb-4">${t("adminAddTitle")}</h4>
      ${errorMsg ? `<div class="mb-3 px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">${errorMsg}</div>` : ""}
      <form id="admin-add-form" class="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
        <div>
          <label class="block font-semibold text-obsidian/75 mb-1">${t("adminShopLbl")}</label>
          <select id="adm-shop" class="w-full px-3 py-2.5 rounded-xl bg-ivory border border-[#E4DACB] text-obsidian">
            ${SHOPS.map(sh => `<option value="${sh.id}">${sh.name} (${sh.domain})</option>`).join("")}
          </select>
        </div>
        <div>
          <label class="block font-semibold text-obsidian/75 mb-1">${t("adminGenderLbl")}</label>
          <select id="adm-gender" class="w-full px-3 py-2.5 rounded-xl bg-ivory border border-[#E4DACB] text-obsidian">
            <option value="Ayollar">${t("genderWomen")}</option>
            <option value="Erkaklar">${t("genderMen")}</option>
            <option value="Uniseks">${t("genderUnisex")}</option>
          </select>
        </div>
        <div>
          <label class="block font-semibold text-obsidian/75 mb-1">${t("adminBrandLbl")} *</label>
          <input id="adm-brand" type="text" required placeholder="Tom Ford" class="w-full px-3 py-2.5 rounded-xl bg-ivory border border-[#E4DACB] text-obsidian" />
        </div>
        <div>
          <label class="block font-semibold text-obsidian/75 mb-1">${t("adminNameLbl")} *</label>
          <input id="adm-name" type="text" required placeholder="Lost Cherry EDP" class="w-full px-3 py-2.5 rounded-xl bg-ivory border border-[#E4DACB] text-obsidian" />
        </div>
        <div>
          <label class="block font-semibold text-obsidian/75 mb-1">${t("adminPriceLbl")} *</label>
          <input id="adm-price" type="number" min="10000" step="1000" required placeholder="2450000" class="w-full px-3 py-2.5 rounded-xl bg-ivory border border-[#E4DACB] text-obsidian" />
        </div>
        <div>
          <label class="block font-semibold text-obsidian/75 mb-1">${t("adminOldPriceLbl")}</label>
          <input id="adm-old-price" type="number" min="0" step="1000" placeholder="2900000" class="w-full px-3 py-2.5 rounded-xl bg-ivory border border-[#E4DACB] text-obsidian" />
        </div>
        <div>
          <label class="block font-semibold text-obsidian/75 mb-1">${t("adminVolLbl")}</label>
          <input id="adm-volume" type="text" value="100 ml" placeholder="50 / 100 ml" class="w-full px-3 py-2.5 rounded-xl bg-ivory border border-[#E4DACB] text-obsidian" />
        </div>
        <div>
          <label class="block font-semibold text-obsidian/75 mb-1">${t("adminNotesLbl")}</label>
          <input id="adm-notes" type="text" placeholder="Olcha, bodom, vanil, sandal" class="w-full px-3 py-2.5 rounded-xl bg-ivory border border-[#E4DACB] text-obsidian" />
        </div>
        <div class="sm:col-span-2">
          <label class="block font-semibold text-obsidian/75 mb-2">${t("adminImgLbl")}</label>
          <div class="flex flex-wrap items-center gap-2 mb-2.5">
            ${imgKeys.map(k => `
              <button type="button" data-adm-img="${k}" class="adm-img-pick w-12 h-12 rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${!adminUploadedImageData && adminSelectedImageKey === k ? "border-gold-500 scale-105 shadow-md" : "border-transparent opacity-75 hover:opacity-100"}">
                <img src="${IMAGES[k]}" alt="${k}" class="w-full h-full object-cover" />
              </button>
            `).join("")}
          </div>
          <label class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-sand hover:bg-obsidian hover:text-ivory text-obsidian font-semibold cursor-pointer transition-colors">
            <i data-lucide="upload" class="w-3.5 h-3.5"></i>
            <span>${t("adminUploadImg")}</span>
            <input id="adm-file-input" type="file" accept="image/*" class="hidden" />
          </label>
          <span id="adm-upload-status" class="ml-2 text-[11px] text-emerald-700 font-semibold">${adminUploadedImageData ? "✓ Rasm yuklandi" : ""}</span>
        </div>
        <div class="sm:col-span-2 pt-2">
          <button type="submit" class="w-full py-3 rounded-xl bg-obsidian hover:bg-gold-600 text-ivory text-sm font-bold shadow-md transition-colors cursor-pointer">
            ${t("adminSubmitAdd")}
          </button>
        </div>
      </form>
    `;

    body.querySelectorAll(".adm-img-pick").forEach(btn => {
      btn.addEventListener("click", () => {
        adminSelectedImageKey = btn.dataset.admImg;
        adminUploadedImageData = null;
        renderAdminBody();
      });
    });

    document.getElementById("adm-file-input").addEventListener("change", e => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        adminUploadedImageData = reader.result;
        const st = document.getElementById("adm-upload-status");
        if (st) st.textContent = "✓ " + file.name;
      };
      reader.readAsDataURL(file);
    });

    document.getElementById("admin-add-form").addEventListener("submit", e => {
      e.preventDefault();
      const shopId = document.getElementById("adm-shop").value;
      const gender = document.getElementById("adm-gender").value;
      const brand = (document.getElementById("adm-brand").value || "").trim();
      const name = (document.getElementById("adm-name").value || "").trim();
      const price = Number(document.getElementById("adm-price").value);
      const oldPriceRaw = Number(document.getElementById("adm-old-price").value);
      const oldPrice = oldPriceRaw > price ? oldPriceRaw : null;
      const discount = oldPrice ? Math.round(((oldPrice - price) / oldPrice) * 100) : 0;
      const volume = (document.getElementById("adm-volume").value || "100 ml").trim();
      const notes = (document.getElementById("adm-notes").value || "Premium original parfyum").trim();

      if (!brand || !name || !price || price <= 0) {
        return renderAdminBody(t("adminAddErr"));
      }

      const shop = getShopById(shopId);
      const newProd = sanitizeProduct({
        id: "custom-" + Date.now(),
        shopId,
        brand,
        name,
        volume,
        gender,
        price,
        oldPrice,
        discount,
        image: adminUploadedImageData || IMAGES[adminSelectedImageKey] || IMAGES.amber,
        notes,
        url: shop.url,
        isCustom: true
      });

      const existing = loadCustomProducts();
      existing.unshift(newProd);
      saveCustomProducts(existing);
      PRODUCTS.unshift(newProd);
      adminUploadedImageData = null;

      updateDynamicProductCounts();
      renderShopFilterPills();
      renderProducts();
      renderShopsDirectory();
      updateMapPopups();
      showToast(t("adminAddOk"));
      adminActiveTab = "manage";
      renderAdminBody();
    });
  } else {
    body.innerHTML = tabsHtml + (customProducts.length === 0
      ? `<div class="text-center py-12 text-xs text-obsidian/60">${t("adminNoCustom")}</div>`
      : `<div class="space-y-2.5">
          ${customProducts.map(item => {
            const sh = getShopById(item.shopId);
            return `
              <div class="p-3 rounded-2xl bg-ivory border border-[#E6DDD0] flex items-center gap-3">
                <img src="${item.image}" alt="${item.name}" class="w-14 h-14 rounded-xl object-cover shrink-0 bg-sand" />
                <div class="min-w-0 flex-1">
                  <div class="text-[11px] font-semibold text-gold-600">${sh.name}</div>
                  <div class="text-sm font-bold text-obsidian truncate">${item.brand} — ${item.name}</div>
                  <div class="text-xs font-bold text-obsidian/80">${formatPrice(item.price)}</div>
                </div>
                <button type="button" data-del-prod="${item.id}" class="adm-del-btn px-3 py-2 rounded-xl bg-white border border-rose-200 hover:bg-rose-600 hover:text-white text-rose-600 text-xs font-semibold transition-colors cursor-pointer">
                  ${t("adminDeleteBtn")}
                </button>
              </div>
            `;
          }).join("")}
        </div>`
    );

    body.querySelectorAll(".adm-del-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.delProd;
        const remaining = loadCustomProducts().filter(p => p.id !== id);
        saveCustomProducts(remaining);
        const idx = PRODUCTS.findIndex(p => p.id === id);
        if (idx >= 0) PRODUCTS.splice(idx, 1);
        updateDynamicProductCounts();
        renderShopFilterPills();
        renderProducts();
        renderShopsDirectory();
        updateMapPopups();
        showToast(t("adminDeletedOk"));
        renderAdminBody();
      });
    });
  }

  body.querySelectorAll(".admin-tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      adminActiveTab = btn.dataset.adminTab;
      renderAdminBody();
    });
  });

  renderAdminPinChanger(body);
  if (typeof lucide !== "undefined") lucide.createIcons();
}

function initScrollReveal() {
  const els = document.querySelectorAll(".reveal-item");
  if (!("IntersectionObserver" in window)) {
    els.forEach(el => el.classList.add("is-visible"));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08 });
  els.forEach(el => observer.observe(el));
}

function updateMapPopups() {
  SHOPS.forEach(shop => {
    const marker = markersByShopId[shop.id];
    if (!marker) return;
    const shopProductCount = PRODUCTS.filter(p => p.shopId === shop.id).length;
    const catalogBtnHtml = shopProductCount > 0
      ? `<button type="button" onclick="window.filterByShopFromMap('${shop.id}')" style="margin-top:8px;width:100%;padding:7px 10px;border-radius:10px;background:#181512;color:#FAF7F2;font-size:12px;font-weight:600;border:none;cursor:pointer;">${t("mapViewPerfumes")(shopProductCount)}</button>`
      : "";
    marker.setPopupContent(`
      <div style="min-width:210px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <strong style="font-size:14px;color:#181512;">${shop.name}</strong>
          <span style="font-size:11px;font-weight:600;color:#9A7430;">★ ${shop.rating.toFixed(1)}</span>
        </div>
        <div style="font-size:11px;color:#6B6258;margin-top:4px;">${shop.address}</div>
        <div style="font-size:11px;color:#181512;margin-top:4px;font-weight:500;">${shop.phone}</div>
        <a href="${shop.url}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:6px;font-size:12px;color:#9A7430;font-weight:600;text-decoration:underline;">${shop.domain} ↗</a>
        ${catalogBtnHtml}
      </div>
    `);
  });
}

function applyLanguage(newLang, notify = false) {
  if (!I18N[newLang]) return;
  state.lang = newLang;
  try { localStorage.setItem("atirmap_lang_v1", newLang); } catch (e) {}
  document.documentElement.lang = newLang;
  document.title = t("pageTitle");

  document.querySelectorAll("[data-i18n]").forEach(el => {
    const val = t(el.dataset.i18n);
    if (typeof val === "string") el.textContent = val;
  });
  document.querySelectorAll("[data-i18n-html]").forEach(el => {
    const val = t(el.dataset.i18nHtml);
    if (typeof val === "string") el.innerHTML = val;
  });

  const searchEl = document.getElementById("search-input");
  if (searchEl) searchEl.placeholder = t("searchPlaceholder");
  const mapSearchEl = document.getElementById("map-shop-search");
  if (mapSearchEl) mapSearchEl.placeholder = t("mapSearchPlaceholder");
  const statShops = document.getElementById("stat-shops-count");
  if (statShops) statShops.textContent = t("statShopsVal");
  const updatedNote = document.getElementById("data-updated-note");
  if (updatedNote && typeof DATA_UPDATED !== "undefined") {
    const latest = typeof CATALOG_UPDATED !== "undefined" && CATALOG_UPDATED > DATA_UPDATED ? CATALOG_UPDATED : DATA_UPDATED;
    const d = new Date(latest + "T00:00:00");
    const locale = { uz: "uz-UZ", ru: "ru-RU", en: "en-GB" }[newLang] || "uz-UZ";
    let pretty = DATA_UPDATED;
    if (newLang === "uz") {
      const months = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentyabr", "oktyabr", "noyabr", "dekabr"];
      pretty = `${d.getFullYear()}-yil ${d.getDate()}-${months[d.getMonth()]}`;
    } else {
      try { pretty = d.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" }); } catch (e) {}
    }
    updatedNote.textContent = t("dataUpdated")(pretty);
  }
  updateDynamicProductCounts();

  document.querySelectorAll(".lang-btn").forEach(btn => {
    const active = btn.dataset.lang === newLang;
    btn.className = active
      ? "lang-btn px-2 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer bg-obsidian text-ivory"
      : "lang-btn px-2 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer text-obsidian/65 hover:bg-sand";
  });

  renderShopFilterPills();
  renderProducts();
  renderMapShopsList();
  renderShopsDirectory();
  renderFavDrawer();
  renderPerfumeLab();
  updateMapPopups();
  updateAuthButton();
  if (notify) showToast(t("langToast"));
}

window.addEventListener("DOMContentLoaded", () => {
  hydrateCustomProducts();
  trackMetric("visits");
  initSwiper();
  initMap();
  bindEvents();
  document.querySelectorAll(".lang-btn").forEach(btn => {
    btn.addEventListener("click", () => applyLanguage(btn.dataset.lang, true));
  });
  applyLanguage(state.lang, false);
  updateFavBadge();
  initSeasonalEffects();
  initScrollReveal();
  if (typeof lucide !== "undefined") lucide.createIcons();
});
