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
  async isAdmin(client) {
    const {data, error} = await client.rpc('kenko_is_admin');
    return !error && data === true;
  }
};
