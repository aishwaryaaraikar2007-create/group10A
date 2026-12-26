window.OpenShelfCharts = (function () {
  const { escapeHtml } = window.OpenShelfAPI;

  function renderDonutChart(items, centerLabel = "Copies") {
    const total = items.reduce((sum, item) => sum + (item.count || 0), 0);
    if (!total) {
      return `<div class="empty-state"><h3>No catalogue data yet</h3><p>Charts update automatically as books are added.</p></div>`;
    }

    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;

    const segments = items
      .filter(i => i.count > 0)
      .map(item => {
        const fraction = item.count / total;
        const dash = fraction * circumference;
        const svg = `<circle cx="76" cy="76" r="${radius}" fill="none" stroke="${escapeHtml(item.color)}" stroke-width="18" stroke-dasharray="${dash} ${circumference - dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 76 76)" />`;
        offset += dash;
        return svg;
      })
      .join("");

    const legend = items
      .map(
        item => `<div class="legend-row">
          <span class="legend-key"><span class="legend-swatch" style="background:${escapeHtml(item.color)}"></span>${escapeHtml(item.label)}</span>
          <strong class="num">${item.count}</strong>
        </div>`
      )
      .join("");

    return `<div class="chart-wrap">
      <svg width="152" height="152" viewBox="0 0 152 152" role="img" aria-label="${escapeHtml(centerLabel)} breakdown chart">
        <circle cx="76" cy="76" r="${radius}" fill="none" stroke="#e1eae4" stroke-width="18" />
        ${segments}
        <text x="76" y="72" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="21" font-weight="700" fill="#101815">${total}</text>
        <text x="76" y="90" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="11" fill="#64746b">${escapeHtml(centerLabel)}</text>
      </svg>
      <div class="chart-legend">${legend}</div>
    </div>`;
  }

  function renderBarChart(items, emptyTitle = "No records yet") {
    if (!items || !items.length || items.every(i => !i.count)) {
      return `<div class="empty-state"><h3>${escapeHtml(emptyTitle)}</h3><p>Values update automatically as records are saved.</p></div>`;
    }
    const max = Math.max(...items.map(i => i.count || 0), 1);

    return `<div class="bar-chart">
      ${items
        .map(item => {
          const pct = Math.max(4, Math.round(((item.count || 0) / max) * 100));
          const color = item.color || "#15803d";
          return `<div class="bar-row">
            <span class="bar-label" title="${escapeHtml(item.label || item.category)}">${escapeHtml(item.label || item.category)}</span>
            <div class="bar-track"><div class="bar-fill" style="width:${item.count ? pct : 0}%;background:${escapeHtml(color)}"></div></div>
            <strong class="bar-val num">${item.count || 0}</strong>
          </div>`;
        })
        .join("")}
    </div>`;
  }

  return { renderDonutChart, renderBarChart };
})();
