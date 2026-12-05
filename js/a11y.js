/* AtirMap — modal oynalar uchun qulaylik (accessibility):
   - role="dialog" va aria-modal
   - Esc tugmasi bilan yopish
   - Tab fokusini ochiq oyna ichida ushlab turish
   - Oyna yopilganda fokusni oldingi tugmaga qaytarish */
(function () {
  // [oyna id, yopish tugmasi id]
  const DIALOGS = [
    ["product-modal", "close-modal-btn"],
    ["fav-drawer-overlay", "close-fav-btn"],
    ["quiz-modal", "close-quiz-btn"],
    ["roulette-modal", "close-roulette-btn"],
    ["battle-modal", "close-battle-btn"],
    ["auth-modal", "close-auth-btn"],
    ["admin-modal", "close-admin-btn"],
  ];
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const openStack = []; // ochiq oynalar ketma-ketligi
  const returnFocus = new Map();

  const isOpen = el => !el.classList.contains("hidden");

  function focusables(el) {
    return Array.from(el.querySelectorAll(FOCUSABLE)).filter(n => n.offsetParent !== null || n === document.activeElement);
  }

  function onOpen(el) {
    if (openStack.includes(el)) return;
    returnFocus.set(el, document.activeElement);
    openStack.push(el);
    document.body.style.overflow = "hidden";
    // Kontent render bo'lgach birinchi elementga fokus
    requestAnimationFrame(() => {
      const items = focusables(el);
      const target = items.find(n => n.tagName === "INPUT") || items[0];
      if (target) target.focus({ preventScroll: true });
    });
  }

  function onClose(el) {
    const i = openStack.indexOf(el);
    if (i === -1) return;
    openStack.splice(i, 1);
    if (openStack.length === 0) document.body.style.overflow = "";
    const prev = returnFocus.get(el);
    if (prev && document.contains(prev) && typeof prev.focus === "function") prev.focus({ preventScroll: true });
    returnFocus.delete(el);
  }

  function setup() {
    DIALOGS.forEach(([id, closeId]) => {
      const el = document.getElementById(id);
      if (!el) return;
      const panel = el.firstElementChild || el;
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-modal", "true");
      const heading = panel.querySelector("h2, h3");
      if (heading) {
        if (!heading.id) heading.id = `${id}-title`;
        panel.setAttribute("aria-labelledby", heading.id);
      }
      el.dataset.closeBtn = closeId;
      new MutationObserver(() => (isOpen(el) ? onOpen(el) : onClose(el)))
        .observe(el, { attributes: true, attributeFilter: ["class"] });
    });

    document.addEventListener("keydown", e => {
      const top = openStack[openStack.length - 1];
      if (!top) return;
      if (e.key === "Escape") {
        const btn = document.getElementById(top.dataset.closeBtn);
        if (btn) { e.preventDefault(); btn.click(); }
        return;
      }
      if (e.key === "Tab") {
        const items = focusables(top);
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (!top.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
        else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });

    // Ikonkali tugmalarga nom berish (ekran o'quvchilar uchun)
    const labels = { "open-admin-btn": "Admin panel" };
    Object.entries(labels).forEach(([id, label]) => {
      const b = document.getElementById(id);
      if (b && !b.getAttribute("aria-label")) b.setAttribute("aria-label", label);
    });
    const toast = document.getElementById("toast");
    if (toast) { toast.setAttribute("role", "status"); toast.setAttribute("aria-live", "polite"); }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setup);
  else setup();
})();
