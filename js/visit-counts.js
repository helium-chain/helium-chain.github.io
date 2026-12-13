(() => {
  const script = document.currentScript;
  const fields = ['site_pv', 'site_uv', 'page_pv'];
  const counters = fields
    .map(field => [field, document.getElementById('busuanzi_value_' + field)])
    .filter(([, element]) => element);

  if (!counters.length) return;

  const canonical = document.querySelector('link[rel="canonical"]');
  if (script.dataset.preview === 'true' || !canonical ||
      new URL(canonical.href).origin !== location.origin) {
    for (const [, element] of counters) {
      element.textContent = '—';
      element.title = '预览环境不计入访问统计';
    }
    return;
  }

  const url = new URL(canonical.href);
  const cacheKey = field => 'vercount:' + field + (field === 'page_pv' ? ':' + url.pathname : '');
  const validCount = value => Number.isSafeInteger(value) && value >= 0;

  for (const [, element] of counters) element.textContent = '…';

  // Use the same browser-level visitor marker as Vercount's official script.
  const visitorKey = 'vercount_uv_' + url.host.replace(/[^a-zA-Z0-9_-]/g, '_');
  const isNewUv = !document.cookie.split(';').some(cookie => cookie.trim() === visitorKey + '=1');

  async function updateCounts() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch('https://events.vercount.one/api/v2/log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.href, isNewUv }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);

      const result = await response.json();
      if (result.status !== 'success' || result.message !== 'Data updated successfully' ||
          !fields.every(field => validCount(result.data?.[field]))) {
        throw new Error('Invalid visit counts');
      }

      if (isNewUv) {
        document.cookie = visitorKey + '=1; Path=/; Max-Age=31536000; SameSite=Lax; Secure';
      }
      for (const [field, element] of counters) {
        const count = String(result.data[field]);
        element.textContent = count;
        element.title = 'Vercount 统计，旧版不蒜子历史数据尚未确认导入';
        try { localStorage.setItem(cacheKey(field), count); } catch {}
      }
    } catch {
      for (const [field, element] of counters) {
        let cached;
        let legacy;
        try {
          cached = localStorage.getItem(cacheKey(field));
          if (!/^\d+$/.test(cached)) {
            legacy = localStorage.getItem('bsz:' + field + (field === 'page_pv' ? url.pathname : ''));
          }
        } catch {}

        if (/^\d+$/.test(cached)) {
          element.textContent = cached + '*';
          element.title = '上次成功获取的 Vercount 统计值';
        } else if (/^\d+$/.test(legacy)) {
          element.textContent = legacy + '*';
          element.title = '本浏览器缓存的旧版不蒜子统计值';
        } else {
          element.textContent = '—';
          element.title = '统计服务暂时不可用';
        }
      }
    } finally {
      clearTimeout(timeout);
    }
  }

  updateCounts();
})();
