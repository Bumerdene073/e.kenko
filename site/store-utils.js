// Shared input handling. Database authorization remains enforced by RLS.
window.Kenko = {
  escape(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  },
  url(value, fallback = '#shop') {
    const text = String(value ?? '').trim();
    if (!text) return fallback;
    try {
      const url = new URL(text, location.href);
      return ['http:', 'https:'].includes(url.protocol) ? text : fallback;
    } catch { return fallback; }
  },
  readCart() {
    try {
      const value = JSON.parse(localStorage.getItem('kenko_cart') || '[]');
      if (!Array.isArray(value)) return [];
      const result = new Map();
      for (const item of value) {
        if (!item || !/^\d+$/.test(String(item.id)) || !Number.isSafeInteger(item.qty) || item.qty < 1 || item.qty > 999) continue;
        const id = String(item.id);
        result.set(id, {id, qty: Math.min(999, (result.get(id)?.qty || 0) + item.qty)});
      }
      return [...result.values()];
    } catch { return []; }
  },
  // Shrink a photo in the browser before upload: long side <= maxSize px, WebP (JPEG fallback).
  // SVG/GIF are kept as-is; if the result is not smaller, the original file is returned.
  async compressImage(file, {maxSize = 1200, quality = 0.82} = {}) {
    if (!file || !/^image\/(jpeg|png|webp|bmp|heic|heif|avif)$/i.test(file.type || '')) return file;
    let bitmap;
    try { bitmap = await createImageBitmap(file); } catch { return file; }
    const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();
    const toBlob = type => new Promise(r => canvas.toBlob(r, type, quality));
    let blob = await toBlob('image/webp');
    if (!blob || blob.type !== 'image/webp') blob = await toBlob('image/jpeg');
    if (!blob || (blob.size >= file.size && scale === 1)) return file;
    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
    return new File([blob], (file.name || 'image').replace(/\.[^.]+$/, '') + '.' + ext, {type: blob.type});
  },
  // Image tag attributes: lazy-load everything except the first few cards on screen.
  imgAttrs(index = 99) {
    return index < 4 ? 'loading="eager" fetchpriority="high" decoding="async"' : 'loading="lazy" decoding="async"';
  },
  // Left slide-out category menu opened by the ☰ button in the header.
  // counts: Map(categoryName -> number). onPick(name) runs when a category is chosen ('' = all).
  categoryMenu({categories = [], counts = new Map(), total = 0, current = '', onPick}) {
    let menu = document.querySelector('#catMenu');
    if (!menu) {
      document.body.insertAdjacentHTML('beforeend',
        '<div class="cat-backdrop" data-cat-close></div>' +
        '<nav class="cat-menu" id="catMenu" aria-label="Ангилал" aria-hidden="true">' +
        '<div class="cat-menu-head"><strong>Ангилал</strong><button class="icon-btn" type="button" data-cat-close aria-label="Хаах">✕</button></div>' +
        '<div class="cat-menu-list"></div></nav>');
      menu = document.querySelector('#catMenu');
      document.querySelectorAll('[data-cat-close]').forEach(el => el.addEventListener('click', () => Kenko.closeCategoryMenu()));
      document.addEventListener('keydown', e => { if (e.key === 'Escape') Kenko.closeCategoryMenu(); });
    }
    const list = menu.querySelector('.cat-menu-list');
    const items = [['', 'Бүх бүтээгдэхүүн', total], ...categories.filter(c => counts.has(c.name)).map(c => [c.name, c.name, counts.get(c.name)])];
    list.replaceChildren(...items.map(([value, label, n]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cat-item' + (value === current ? ' active' : '');
      const t = document.createElement('span'); t.textContent = label;
      const c = document.createElement('small'); c.textContent = n ?? '';
      b.append(t, c);
      b.addEventListener('click', () => { Kenko.closeCategoryMenu(); onPick?.(value); });
      return b;
    }));
  },
  openCategoryMenu() {
    document.querySelector('#catMenu')?.setAttribute('aria-hidden', 'false');
    document.body.classList.add('cat-open');
  },
  closeCategoryMenu() {
    document.querySelector('#catMenu')?.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('cat-open');
  },
  async isAdmin(client) {
    const {data, error} = await client.rpc('kenko_is_admin');
    return !error && data === true;
  }
};
