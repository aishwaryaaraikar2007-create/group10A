window.OpenShelfCharts = (function () {
  const { escapeHtml } = window.OpenShelfAPI;

  function renderDonutChart(items, centerLabel = "Books") {
    const total = items.reduce((sum, item) => sum + (item.count || 0), 0);
    if (!total) {
      return `<div class="empty-state"><h4>No catalogue data yet</h4><p>Charts will appear automatically as books enter the library.</p></div>`;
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
          <span class="legend-left"><span class="legend-swatch" style="background:${escapeHtml(item.color)}"></span>${escapeHtml(item.label)}</span>
          <span class="legend-val">${item.count}</span>
        </div>`
      )
      .join("");

    return `<div class="chart-wrap">
      <svg width="152" height="152" viewBox="0 0 152 152" role="img" aria-label="${escapeHtml(centerLabel)} breakdown chart">
        <circle cx="76" cy="76" r="${radius}" fill="none" stroke="#f1f5f9" stroke-width="18" />
        ${segments}
        <text x="76" y="72" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="22" font-weight="700" fill="#0f172a">${total}</text>
        <text x="76" y="90" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="11" fill="#64748b">${escapeHtml(centerLabel)}</text>
      </svg>
      <div class="chart-legend">${legend}</div>
    </div>`;
  }

  function renderBarChart(items, emptyTitle = "No activity recorded yet") {
    if (!items || !items.length || items.every(i => !i.count)) {
      return `<div class="empty-state"><h4>${escapeHtml(emptyTitle)}</h4><p>Values update automatically as real library transactions occur.</p></div>`;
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
            <span class="bar-val">${item.count || 0}</span>
          </div>`;
        })
        .join("")}
    </div>`;
  }

  return { renderDonutChart, renderBarChart };
})();
