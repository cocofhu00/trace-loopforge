/* global echarts */
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

const PALETTES = {
  dark: {
    violet: '#8b5cf6', violet2: '#a78bfa', cyan: '#22d3ee', amber: '#fbbf24', rose: '#fb7185', emerald: '#34d399', blue: '#60a5fa',
    slate: '#3b3f55', text: '#eceef6', muted: '#8a8fa6', faint: '#5b6078', label: '#aeb2c6', axis: '#6b7089',
    ink: '255,255,255', cell: '#0b0c13', tooltip: 'rgba(12,14,22,.94)', heatTop: '#fde68a', calTop: '#a5f3fc',
  },
  light: {
    violet: '#7c3aed', violet2: '#8b5cf6', cyan: '#0891b2', amber: '#f59e0b', rose: '#e11d48', emerald: '#10b981', blue: '#3b82f6',
    slate: '#c7cad8', text: '#11142a', muted: '#5d6279', faint: '#8c91a7', label: '#464b63', axis: '#8c91a7',
    ink: '17,20,42', cell: '#ffffff', tooltip: 'rgba(255,255,255,.97)', heatTop: '#b45309', calTop: '#0e7490',
  },
};
const C = {};
const ink = (a) => `rgba(${C.ink},${a})`;
const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

// ---------- formatting ----------
const fmt = (n) => (n == null ? '—' : Number(n).toLocaleString('en-US'));
const pct = (r, d = 0) => (r == null || !Number.isFinite(r) ? '—' : `${(r * 100).toFixed(d)}%`);
const signed = (n) => (n == null ? null : `${n > 0 ? '+' : n < 0 ? '−' : '±'}${fmt(Math.abs(n))}`);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const short = (n) => (Math.abs(n) >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : Math.abs(n) >= 1e4 ? `${(n / 1e3).toFixed(1)}k` : fmt(n));
function duration(h) {
  if (h == null) return ['—', ''];
  if (h < 1) return [Math.max(1, Math.round(h * 60)), '分钟'];
  if (h < 48) return [h.toFixed(1), '小时'];
  return [(h / 24).toFixed(1), '天'];
}
const durText = (h) => duration(h).join(' ');
const dateCN = (iso) => {
  const d = new Date(Date.parse(iso) + 8 * 3600e3);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
};
const dateTimeCN = (iso) => {
  const d = new Date(Date.parse(iso) + 8 * 3600e3);
  return `${dateCN(iso)} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
};
function ago(iso) {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60e3);
  if (m < 1) return '刚刚';
  if (m < 60) return `${m} 分钟前`;
  if (m < 48 * 60) return `${Math.round(m / 60)} 小时前`;
  return `${Math.round(m / 1440)} 天前`;
}
const grad = (from, to, horizontal = false) => new echarts.graphic.LinearGradient(0, 0, horizontal ? 1 : 0, horizontal ? 0 : 1, [{ offset: 0, color: from }, { offset: 1, color: to }]);
const alpha = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

// ---------- data ----------
async function load(name, fallback) {
  try {
    const res = await fetch(`data/${name}?v=${Math.floor(Date.now() / 300e3)}`);
    if (!res.ok) throw new Error(res.status);
    return await res.json();
  } catch {
    return fallback;
  }
}

function trackerRepo() {
  const { hostname, pathname } = location;
  if (hostname.endsWith('.github.io')) return `${hostname.split('.')[0]}/${pathname.split('/').filter(Boolean)[0] ?? ''}`;
  return 'cocofhu00/trace-loopforge';
}

function weekly(days, ...arrays) {
  const labels = [];
  const out = arrays.map(() => []);
  days.forEach((d, i) => {
    const dt = new Date(`${d}T00:00:00Z`);
    const monday = new Date(dt.getTime() - ((dt.getUTCDay() + 6) % 7) * 86400e3).toISOString().slice(0, 10);
    if (labels.at(-1) !== monday) {
      labels.push(monday);
      out.forEach((o) => o.push(0));
    }
    arrays.forEach((arr, k) => { out[k][out[k].length - 1] += arr[i] ?? 0; });
  });
  return { labels: labels.map((l) => l.slice(5).replace('-', '/')), full: labels, values: out };
}

// ---------- charts ----------
let AXIS;
let AXIS_TIP;
function applyTheme(name) {
  Object.assign(C, PALETTES[name]);
  AXIS = {
    axisLine: { lineStyle: { color: ink(0.08) } },
    axisTick: { show: false },
    axisLabel: { color: C.axis, fontSize: 11 },
    splitLine: { lineStyle: { color: ink(0.05) } },
    nameTextStyle: { color: C.axis },
  };
  AXIS_TIP = { trigger: 'axis', axisPointer: { type: 'line', lineStyle: { color: ink(0.18) } } };
  echarts.registerTheme('pulse', {
    backgroundColor: 'transparent',
    textStyle: { fontFamily: getComputedStyle(document.body).fontFamily },
    color: [C.violet, C.cyan, C.amber, C.emerald, C.rose, C.blue],
    categoryAxis: { ...AXIS, splitLine: { show: false } },
    valueAxis: AXIS,
    timeAxis: { ...AXIS, splitLine: { show: false } },
    legend: { textStyle: { color: C.muted, fontSize: 12 }, icon: 'roundRect', itemWidth: 10, itemHeight: 10, itemGap: 16 },
    tooltip: {
      backgroundColor: C.tooltip, borderColor: ink(0.1), borderWidth: 1, padding: [10, 14],
      textStyle: { color: C.text, fontSize: 12 },
      extraCssText: `backdrop-filter: blur(10px); border-radius: 12px; box-shadow: 0 16px 40px ${name === 'light' ? 'rgba(17,20,42,.14)' : 'rgba(0,0,0,.55)'};`,
    },
  });
}
applyTheme(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

const GRID = { left: 6, right: 14, top: 36, bottom: 6, containLabel: true };
const TOUCH = matchMedia('(pointer: coarse)').matches;
const ZOOM_GRID_BOTTOM = 46;
// filterMode 'none' keeps the y-axis fixed while panning, so the chart doesn't jump on every drag.
// Wheel zoom needs Ctrl/⌘ so page scrolling is never hijacked; touch devices use the slider only.
const ZOOM = (start = 0) => [
  {
    type: 'inside', start, end: 100, filterMode: 'none', disabled: TOUCH,
    zoomOnMouseWheel: 'ctrl', moveOnMouseWheel: false, moveOnMouseMove: true, preventDefaultMouseMove: false,
  },
  {
    type: 'slider', start, end: 100, filterMode: 'none', brushSelect: false, realtime: true, throttle: 16,
    height: 26, bottom: 4, left: 36, right: 36,
    borderColor: 'transparent', borderRadius: 8, backgroundColor: ink(0.04),
    fillerColor: alpha(C.violet, 0.16),
    handleIcon: 'path://M-2.5,-10h5a3,3 0 0 1 3,3v14a3,3 0 0 1 -3,3h-5a3,3 0 0 1 -3,-3v-14a3,3 0 0 1 3,-3zM-1,-4v8M1,-4v8',
    handleSize: '115%',
    handleStyle: { color: C.cell, borderColor: C.violet, borderWidth: 1.5, shadowBlur: 8, shadowColor: ink(0.18) },
    moveHandleSize: 0,
    emphasis: { handleStyle: { borderColor: C.violet2, borderWidth: 2 } },
    showDetail: true, textStyle: { color: C.muted, fontSize: 11 },
    dataBackground: { lineStyle: { color: alpha(C.violet, 0.35) }, areaStyle: { color: alpha(C.violet, 0.08) } },
    selectedDataBackground: { lineStyle: { color: C.violet }, areaStyle: { color: alpha(C.violet, 0.2) } },
  },
];
const RANGES = [['7', '7 天'], ['30', '30 天'], ['90', '90 天'], ['all', '全部']];
const rangeStart = (range, span) => (range === 'all' || !span ? 0 : Math.max(0, 100 - (Number(range) / span) * 100));

// Quick range presets: pan the existing chart smoothly instead of re-rendering it.
function rangeControl(el, chartName, spanDays, onChange) {
  el.innerHTML = RANGES.map(([v, label]) => `<button data-v="${v}" class="${v === 'all' ? 'on' : ''}">${label}</button>`).join('');
  el.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    $$('button', el).forEach((b) => b.classList.toggle('on', b === btn));
    onChange(btn.dataset.v);
    instances[chartName]?.dispatchAction({ type: 'dataZoom', start: rangeStart(btn.dataset.v, spanDays()), end: 100 });
  });
}
const emptyOption = (text) => ({
  graphic: { type: 'text', left: 'center', top: 'middle', style: { text, fill: C.faint, fontSize: 13, align: 'center', lineHeight: 22 } },
});

const renderers = {};
const instances = {};
function draw(name) {
  const el = $(`[data-chart="${name}"]`);
  if (!el || !renderers[name] || !el.dataset.visible) return;
  instances[name] ??= echarts.init(el, 'pulse');
  instances[name].setOption(renderers[name](), true);
}
const redraw = (...names) => names.forEach(draw);

function hbar(items, { color = C.violet, highlight, labelWidth = 120 } = {}) {
  const rows = [...items].reverse();
  return {
    grid: { left: 4, right: 44, top: 6, bottom: 4, containLabel: true },
    tooltip: { trigger: 'item', formatter: (p) => `${esc(p.name)}<br/><b>${fmt(p.value)}</b>` },
    xAxis: { type: 'value', show: false },
    yAxis: {
      type: 'category', data: rows.map((r) => r.label), axisLine: { show: false },
      axisLabel: { color: C.label, fontSize: 12, width: labelWidth, overflow: 'truncate' },
    },
    series: [{
      type: 'bar', barWidth: 12, showBackground: true, backgroundStyle: { color: ink(0.035), borderRadius: 6 },
      data: rows.map((r) => ({
        value: r.value,
        itemStyle: { borderRadius: 6, color: typeof color === 'function' ? color(r) : highlight?.(r) ? grad(alpha(C.amber, 0.6), C.amber, true) : grad(alpha(color, 0.35), color, true) },
      })),
      label: { show: true, position: 'right', color: C.muted, fontSize: 11, formatter: (p) => fmt(p.value) },
    }],
  };
}

function vbar(items, { colors, highlight } = {}) {
  return {
    grid: { ...GRID, top: 24 },
    tooltip: { trigger: 'item', formatter: (p) => `${esc(p.name)}<br/><b>${fmt(p.value)}</b>` },
    xAxis: { type: 'category', data: items.map((i) => i.label) },
    yAxis: { type: 'value', splitNumber: 3 },
    series: [{
      type: 'bar', barMaxWidth: 34,
      data: items.map((it, i) => {
        const c = colors?.[i] ?? (highlight?.(it) ? C.rose : C.violet);
        return { value: it.value, itemStyle: { borderRadius: [6, 6, 2, 2], color: grad(c, alpha(c, 0.25)) } };
      }),
      label: { show: true, position: 'top', color: C.muted, fontSize: 11, formatter: (p) => (p.value ? short(p.value) : '') },
    }],
  };
}

function heatmap(grid, color = C.violet) {
  const data = [];
  let max = 1;
  grid.forEach((row, d) => row.forEach((v, h) => { data.push([h, d, v]); max = Math.max(max, v); }));
  if (data.every((d) => d[2] === 0)) return emptyOption('样本不足，数据积累中');
  return {
    grid: { left: 4, right: 8, top: 8, bottom: 34, containLabel: true },
    tooltip: { formatter: (p) => `${WEEKDAYS[p.value[1]]} ${p.value[0]}:00–${p.value[0] + 1}:00<br/><b>${fmt(p.value[2])}</b>` },
    xAxis: { type: 'category', data: Array.from({ length: 24 }, (_, i) => `${i}`), splitArea: { show: false }, axisLine: { show: false } },
    yAxis: { type: 'category', data: WEEKDAYS, inverse: true, axisLine: { show: false } },
    visualMap: {
      min: 0, max, orient: 'horizontal', left: 'center', bottom: 0, itemHeight: 120, itemWidth: 10, calculable: false,
      textStyle: { color: C.faint, fontSize: 10 }, inRange: { color: [ink(0.04), alpha(color, 0.45), color, C.heatTop] },
    },
    series: [{ type: 'heatmap', data, itemStyle: { borderColor: C.cell, borderWidth: 3, borderRadius: 5 }, emphasis: { itemStyle: { borderColor: C.text, borderWidth: 1 } } }],
  };
}

function donut(items, center, colors) {
  const total = items.reduce((a, b) => a + b.value, 0);
  if (!total) return emptyOption('样本不足，数据积累中');
  return {
    tooltip: { trigger: 'item', formatter: (p) => `${esc(p.name)}<br/><b>${fmt(p.value)}</b>（${p.percent}%）` },
    legend: { orient: 'vertical', right: 4, top: 'middle', textStyle: { color: C.muted, fontSize: 12 } },
    color: colors,
    series: [{
      type: 'pie', radius: ['56%', '80%'], center: ['36%', '50%'], padAngle: 2, itemStyle: { borderRadius: 6, borderColor: C.cell, borderWidth: 2 },
      label: {
        show: true, position: 'center', formatter: () => center, color: C.text, fontSize: 18, fontWeight: 600, lineHeight: 24,
        rich: { s: { fontSize: 11, color: C.muted, fontWeight: 400, lineHeight: 18 } },
      },
      emphasis: { scale: true, scaleSize: 4, label: { show: true } },
      labelLine: { show: false },
      data: items.map((i) => ({ name: i.label, value: i.value })),
    }],
  };
}

// ---------- UI helpers ----------
function spark(values, color) {
  const v = values.filter((x) => x != null);
  if (v.length < 2) return '<svg class="spark"></svg>';
  const w = 200;
  const h = 46;
  const min = Math.min(...v);
  const max = Math.max(...v);
  const span = max - min || 1;
  const pts = v.map((x, i) => [(i / (v.length - 1)) * w, h - 6 - ((x - min) / span) * (h - 14)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
  const id = `g${Math.random().toString(36).slice(2, 8)}`;
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".35"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    <path d="${line}L${w},${h}L0,${h}Z" fill="url(#${id})"/>
    <path d="${line}" fill="none" stroke="${color}" stroke-width="1.6" vector-effect="non-scaling-stroke"/>
  </svg>`;
}

function countUp(el, to, duration = 1600) {
  const start = performance.now();
  const step = (t) => {
    const p = Math.min(1, (t - start) / duration);
    el.textContent = fmt(Math.round(to * (1 - 2 ** (-10 * p))));
    if (p < 1) requestAnimationFrame(step);
    else el.textContent = fmt(to);
  };
  requestAnimationFrame(step);
}

function deltaBadge(label, n, { invert = false } = {}) {
  if (n == null) return `<span class="delta">${label} <b class="na">积累中</b></span>`;
  const cls = n < 0 ? (invert ? '' : 'neg') : invert && n > 0 ? 'neg' : '';
  return `<span class="delta">${label} <b class="${cls}">${signed(n)}</b></span>`;
}

function tabs(id, onChange) {
  const root = $(id);
  root.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    $$('button', root).forEach((b) => b.classList.toggle('on', b === btn));
    onChange(btn.dataset.v);
  });
}

// ---------- sections ----------
function renderHero(S) {
  const r = S.repo;
  const k = S.kpis.stars;
  const h = S.highlights;
  $('#repo-name').textContent = r.nameWithOwner.replace('/', ' / ');
  $('#repo-desc').textContent = r.description ?? '';
  $('#repo-link').href = r.url;
  document.title = `${fmt(k.value)} ★ · LoopForge Pulse`;
  const chips = [
    r.language && `<span class="chip"><i style="background:${r.language.color}"></i>${esc(r.language.name)}</span>`,
    r.license && r.license !== 'NOASSERTION' && `<span class="chip">${esc(r.license)}</span>`,
    `<span class="chip">创建于 <b>${dateCN(r.createdAt)}</b> · 第 ${h.ageDays} 天</span>`,
    r.latestRelease && `<a class="chip" href="${esc(r.latestRelease.url)}" target="_blank" rel="noopener">最新版本 <b>${esc(r.latestRelease.tagName)}</b></a>`,
    `<span class="chip">Watchers <b>${fmt(S.kpis.watchers.value)}</b></span>`,
  ];
  $('#repo-chips').innerHTML = chips.filter(Boolean).join('');

  countUp($('#star-count'), k.value);
  $('#star-deltas').innerHTML = [
    deltaBadge('24 小时', k.d1), deltaBadge('7 天', k.d7), deltaBadge('30 天', k.d30),
    `<span class="delta">全周期日均 <b>${fmt(h.lifetimeAvg)}</b></span>`,
  ].join('');

  const step = h.nextMilestone <= 1000 ? 100 : h.nextMilestone <= 10000 ? 1000 : h.nextMilestone <= 50000 ? 5000 : 10000;
  const prev = h.nextMilestone - step;
  $('#ms-label').textContent = `下一个里程碑 · ${fmt(h.nextMilestone)} ★`;
  $('#ms-eta').textContent = h.etaDate ? `预计 ${h.etaDate}（约 ${h.etaDays} 天）` : '估算中';
  $('#ms-range').textContent = `${fmt(prev)} → ${fmt(h.nextMilestone)}，还差 ${fmt(h.nextMilestone - k.value)}`;
  $('#ms-basis').textContent = h.rate != null ? `按${h.rateBasis}日均 ${fmt(h.rate)} 推算` : '';
  requestAnimationFrame(() => { $('#ms-bar').style.width = `${Math.max(2, ((k.value - prev) / step) * 100)}%`; });

  const el = $('#hero-spark');
  if (S.starLine.length < 2) {
    el.remove();
    return;
  }
  renderers.heroSpark = () => ({
    grid: { left: 0, right: 0, top: 10, bottom: 0 },
    xAxis: { type: 'time', show: false },
    yAxis: { type: 'value', show: false, scale: true },
    tooltip: { ...AXIS_TIP, formatter: (p) => `${dateTimeCN(new Date(p[0].value[0]).toISOString())}<br/><b>${fmt(p[0].value[1])}</b> Stars` },
    series: [{
      type: 'line', data: S.starLine, smooth: S.starLine.length >= 20 ? 0.35 : false, showSymbol: false, lineStyle: { width: 2, color: C.amber },
      areaStyle: { color: grad(alpha(C.amber, 0.28), alpha(C.amber, 0)) },
    }],
  });
}

function timeLabel(value) {
  const iso = new Date(value).toISOString();
  const [date, time] = dateTimeCN(iso).split(' ');
  return time === '00:00' ? date.slice(5) : `${time}\n{d|${date.slice(5)}}`;
}

function renderKpis(S, snapshots, { animate = true } = {}) {
  const k = S.kpis;
  const snapSpark = (key) => snapshots.map((s) => s[key]);
  const snapDelta = (key, days) => {
    if (snapshots.length <= days) return null;
    return snapshots.at(-1)[key] - snapshots.at(-1 - days)[key];
  };
  const cards = [
    { label: 'Forks', color: C.cyan, value: k.forks.value, d: k.forks.d7, spark: k.forks.spark },
    { label: 'Watchers', color: C.blue, value: k.watchers.value, d: snapDelta('watchers', 7), spark: snapSpark('watchers') },
    { label: '未关闭 Issue', color: C.amber, value: k.openIssues.value, d: k.openIssues.d7, spark: k.openIssues.spark, invert: true },
    { label: '未关闭 PR', color: C.rose, value: k.openPrs.value, d: k.openPrs.d7, spark: k.openPrs.spark, invert: true },
    { label: 'Commits', color: C.violet, value: k.commits.value, d: k.commits.d7, spark: k.commits.spark },
    { label: '贡献者', color: C.emerald, value: k.contributors.value, d: snapDelta('contributors', 7), spark: snapSpark('contributors') },
  ];
  $('#kpis').innerHTML = cards.map((c) => {
    const cls = c.d == null ? '' : c.invert ? (c.d > 0 ? 'neg' : '') : c.d < 0 ? 'neg' : '';
    return `<div class="card kpi reveal${animate ? '' : ' in'}">
      <div class="kpi-label"><i style="background:${c.color};box-shadow:0 0 10px ${c.color}"></i>${c.label}</div>
      <div class="kpi-value" data-to="${c.value}">${animate ? 0 : fmt(c.value)}</div>
      <div class="kpi-delta">${c.d == null ? '7 天变化积累中' : `<b class="${cls}">${signed(c.d)}</b> 近 7 天`}</div>
      ${spark(c.spark ?? [], c.color)}
    </div>`;
  }).join('');
  if (animate) $$('.kpi-value').forEach((el) => countUp(el, Number(el.dataset.to), 1300));
}

function renderGrowth(S) {
  const s = S.series;
  const h = S.highlights;
  const t = S.tracking;
  $('#growth-note').innerHTML = `Star 总数自 <b>${dateTimeCN(t.since)}</b> 起每 30 分钟精确记录（GitHub 已不再开放历史 stargazer 列表）；Fork 历史完整可查。`;

  let mode = 'stars';
  let range = 'all';
  const titles = { stars: 'Star 总数', forks: 'Fork 累计与每日新增', daily: '每日新增' };
  const span = () => (mode === 'stars' && S.starLine.length >= 2
    ? (Date.parse(S.starLine.at(-1)[0]) - Date.parse(S.starLine[0][0])) / 86400e3
    : s.days.length);
  renderers.growth = () => {
    if (mode === 'stars') {
      if (S.starLine.length < 2) return emptyOption('Star 曲线从现在开始记录，每 30 分钟新增一个数据点');
      return {
        grid: { ...GRID, bottom: ZOOM_GRID_BOTTOM },
        tooltip: { ...AXIS_TIP, formatter: (p) => `${dateTimeCN(new Date(p[0].value[0]).toISOString())}<br/><b>${fmt(p[0].value[1])}</b> Stars` },
        xAxis: { type: 'time', axisLabel: { ...AXIS.axisLabel, formatter: timeLabel, rich: { d: { color: C.faint, fontSize: 10 } } } },
        yAxis: { type: 'value', scale: true, splitNumber: 4, minInterval: 1 },
        dataZoom: ZOOM(rangeStart(range, span())),
        series: [{
          name: 'Stars', type: 'line', data: S.starLine, smooth: S.starLine.length >= 20 ? 0.3 : false, showSymbol: S.starLine.length < 40, symbolSize: 6,
          lineStyle: { width: 2.5, color: grad(C.amber, '#f59e0b', true), shadowColor: alpha(C.amber, 0.4), shadowBlur: 12 },
          itemStyle: { color: C.amber }, areaStyle: { color: grad(alpha(C.amber, 0.3), alpha(C.amber, 0)) },
        }],
      };
    }
    if (mode === 'forks') {
      return {
        grid: { ...GRID, bottom: ZOOM_GRID_BOTTOM },
        tooltip: AXIS_TIP,
        legend: { top: 0, right: 0 },
        xAxis: { type: 'category', data: s.days, boundaryGap: false },
        yAxis: [{ type: 'value', splitNumber: 4 }, { type: 'value', splitLine: { show: false }, splitNumber: 4 }],
        dataZoom: ZOOM(rangeStart(range, span())),
        series: [
          { name: 'Fork 累计', type: 'line', data: s.forksCum, smooth: 0.3, showSymbol: false, lineStyle: { width: 2.5, color: C.cyan }, itemStyle: { color: C.cyan }, areaStyle: { color: grad(alpha(C.cyan, 0.28), alpha(C.cyan, 0)) } },
          { name: '每日新增', type: 'bar', yAxisIndex: 1, data: s.forks, barMaxWidth: 8, itemStyle: { color: alpha(C.violet, 0.65), borderRadius: [3, 3, 0, 0] } },
        ],
      };
    }
    return {
      grid: { ...GRID, bottom: ZOOM_GRID_BOTTOM },
      tooltip: AXIS_TIP,
      legend: { top: 0, right: 0 },
      xAxis: { type: 'category', data: s.days },
      yAxis: { type: 'value', splitNumber: 4 },
      dataZoom: ZOOM(rangeStart(range, span())),
      series: [
        { name: 'Star 净增', type: 'bar', data: s.stars, barMaxWidth: 14, itemStyle: { color: grad(C.amber, alpha(C.amber, 0.3)), borderRadius: [4, 4, 0, 0] } },
        { name: 'Fork 新增', type: 'bar', data: s.forks, barMaxWidth: 14, itemStyle: { color: grad(C.cyan, alpha(C.cyan, 0.3)), borderRadius: [4, 4, 0, 0] } },
      ],
    };
  };
  tabs('#growth-tabs', (v) => {
    mode = v;
    $('#growth-title').textContent = titles[v];
    draw('growth');
  });
  rangeControl($('#growth-range'), 'growth', span, (v) => { range = v; });

  const peak = h.peakDay ? `${fmt(h.peakDay.value)}` : '积累中';
  $('#growth-stats').innerHTML = [
    ['全周期日均 Star', fmt(h.lifetimeAvg), `${h.ageDays} 天累计 ${fmt(S.kpis.stars.value)}`],
    ['近期日速', h.rate != null ? fmt(h.rate) : '估算中', h.rateBasis ?? '需要更多数据点'],
    ['单日峰值（跟踪期）', peak, h.peakDay?.date ?? '至少需要 2 个完整日'],
    ['Fork 转化率', pct(S.kpis.forks.value / S.kpis.stars.value, 1), '每 100 个 Star 对应的 Fork'],
    ['已跟踪', `${t.hours < 48 ? `${Math.max(0, Math.round(t.hours))} 小时` : `${Math.round(t.hours / 24)} 天`}`, `采样 ${fmt(t.polls)} 次 · 新 Star 捕获率 ${pct(t.captureRate)}`],
  ].map(([a, b, c]) => `<div class="stat"><span>${a}</span><b>${b}</b><small>${esc(c)}</small></div>`).join('');

  const wk = weekly(s.days, s.forks);
  // Forks rarely collect stars of their own; fall back to recent activity until some stand out.
  const byStars = S.forks.top.some((f) => f.stars >= 3);
  const forkList = byStars ? S.forks.top : S.forks.recent ?? [];
  $('#forks-title').textContent = byStars ? '热门 Fork' : '近期活跃 Fork';
  $('#forks-hint').textContent = byStars ? '按 Fork 自身 Star 排序' : '按最近推送时间';
  $('#top-forks').innerHTML = forkList.length
    ? forkList.map((f) => `<li><div class="name"><img src="https://github.com/${esc(f.name.split('/')[0])}.png?size=52" alt="" loading="lazy" /><a href="https://github.com/${esc(f.name)}" target="_blank" rel="noopener"><span>${esc(f.name)}</span></a></div>
        <div class="val">${byStars ? `<b>${fmt(f.stars)}</b> ★` : `${ago(f.pushedAt)}推送`}</div></li>`).join('')
    : '<li class="empty">暂无活跃 Fork</li>';
  renderers.forkActive = () => ({
    grid: { ...GRID, top: 56 },
    title: {
      text: `{a|${fmt(S.forks.active)}} {b|/ ${fmt(S.forks.total)} 个 Fork 有后续推送 · 活跃率 ${pct(S.forks.activeRatio, 1)}}`,
      left: 0, top: 0, textStyle: { rich: { a: { fontSize: 20, fontWeight: 700, color: C.text }, b: { fontSize: 12, color: C.muted } } },
    },
    tooltip: { ...AXIS_TIP, formatter: (p) => `${wk.full[p[0].dataIndex]} 当周<br/><b>${fmt(p[0].value)}</b> 个新 Fork` },
    xAxis: { type: 'category', data: wk.labels },
    yAxis: { type: 'value', splitNumber: 3 },
    series: [{ type: 'bar', data: wk.values[0], barMaxWidth: 22, itemStyle: { borderRadius: [6, 6, 2, 2], color: grad(C.cyan, alpha(C.violet, 0.35)) } }],
  });
}

function renderAudience(S) {
  const A = S.audiences;
  const t = S.tracking;
  let key = A.stargazers.total >= 100 ? 'stargazers' : 'forkers';
  const btns = $$('#audience-tabs button');
  btns[0].textContent = `新 Star 用户 · ${fmt(A.stargazers.total)}`;
  btns[1].textContent = `Fork 用户 · ${fmt(A.forkers.total)}`;
  btns.forEach((b) => b.classList.toggle('on', b.dataset.v === key));

  const update = () => {
    const a = A[key];
    $('#audience-note').innerHTML = key === 'stargazers'
      ? `基于事件流捕获的 <b>${fmt(a.total)}</b> 位新 Star 用户（自 ${dateTimeCN(t.since)} 起，捕获率 ${pct(t.captureRate)}）。GitHub 已不再开放完整 stargazer 列表，样本会随时间持续增长。`
      : `基于全部 <b>${fmt(a.total)}</b> 位个人账号 Fork 用户的公开资料。Fork 用户通常是更深度的使用者与潜在贡献者。`;
    $('#audience-sample').textContent = `样本 ${fmt(a.total)} 人`;
    $('#company-hint').textContent = `${fmt(a.companyFilled)} 人填写（${pct(a.companyFilled / a.total)}）`;
    $('#region-hint').textContent = `${fmt(a.regionFilled)} 人填写（${pct(a.regionFilled / a.total)}）`;
    $('#audience-facts').innerHTML = [
      ['样本量', fmt(a.total), key === 'stargazers' ? '事件流捕获' : '个人账号 Fork'],
      ['中位粉丝数', fmt(a.medianFollowers), `1000+ 粉丝 ${fmt(a.followers.at(-1)?.value)} 人`],
      ['账号年龄中位', a.medianAccountYears != null ? `${a.medianAccountYears} 年` : '—', '操作时的 GitHub 账号年龄'],
      ['国内用户占比', pct(a.chinaCount / a.regionFilled), `填写地区者中 ${fmt(a.chinaCount)} 人`],
      ['腾讯同事', fmt(a.tencentCount), `占填写公司者 ${pct(a.tencentCount / a.companyFilled, 1)}`],
      ['低活跃账号', fmt(a.lowSignal), `占比 ${pct(a.lowSignal / a.total, 1)}`],
    ].map(([l, v, s]) => `<div class="fact"><span>${l}</span><b>${v}</b><small>${esc(s)}</small></div>`).join('');
    $('#influencers').innerHTML = a.influencers.length
      ? a.influencers.map((u) => `<li><a href="https://github.com/${esc(u.login)}" target="_blank" rel="noopener">
          <img src="${esc(u.avatarUrl)}" alt="" loading="lazy" />
          <div class="who"><b>${esc(u.login)}</b><span>${esc(u.company ?? '')}${u.company ? ' · ' : ''}${dateCN(u.at)}</span></div>
          <span class="num">${short(u.followers)}</span></a></li>`).join('')
      : '<li class="empty">样本中暂无粉丝 ≥ 300 的用户</li>';
    redraw('trust', 'companies', 'regions', 'accountAge', 'followers', 'signupYears', 'audienceHeat');
  };

  renderers.trust = () => {
    const a = A[key];
    if (!a.total) return emptyOption('样本不足');
    const v = a.trustScore;
    const color = v >= 90 ? C.emerald : v >= 75 ? C.amber : C.rose;
    return {
      series: [{
        type: 'gauge', startAngle: 215, endAngle: -35, min: 0, max: 100, radius: '92%', center: ['50%', '56%'],
        progress: { show: true, width: 14, roundCap: true, itemStyle: { color: grad(alpha(color, 0.6), color, true), shadowColor: alpha(color, 0.5), shadowBlur: 16 } },
        axisLine: { roundCap: true, lineStyle: { width: 14, color: [[1, ink(0.07)]] } },
        axisTick: { show: false }, splitLine: { show: false }, axisLabel: { show: false }, pointer: { show: false }, anchor: { show: false },
        title: { show: true, offsetCenter: [0, '34%'], color: C.muted, fontSize: 12 },
        detail: { offsetCenter: [0, '-2%'], fontSize: 44, fontWeight: 700, color: C.text, formatter: '{value}' },
        data: [{ value: v, name: v >= 90 ? '健康 · 自然增长' : v >= 75 ? '一般 · 值得关注' : '偏低 · 疑似异常' }],
      }],
    };
  };
  renderers.companies = () => {
    const a = A[key];
    return a.companies.length ? hbar(a.companies, { color: C.violet, highlight: (r) => r.label === 'Tencent' }) : emptyOption('暂无填写公司的用户');
  };
  renderers.regions = () => {
    const a = A[key];
    return a.regions.length
      ? hbar(a.regions, { color: (r) => (r.label === '其他' ? ink(0.16) : r.label.startsWith('中国') ? grad(alpha(C.rose, 0.35), C.rose, true) : grad(alpha(C.cyan, 0.35), C.cyan, true)), labelWidth: 80 })
      : emptyOption('暂无填写地区的用户');
  };
  renderers.accountAge = () => {
    const a = A[key];
    return donut(a.accountAge, `${a.medianAccountYears ?? '—'} 年\n{s|中位}`, [C.rose, C.amber, C.cyan, C.blue, C.violet, C.violet2]);
  };
  renderers.followers = () => vbar(A[key].followers, { colors: [C.slate, C.violet, C.violet2, C.cyan, C.amber] });
  renderers.signupYears = () => {
    const years = A[key].signupYears;
    const thisYear = String(new Date().getFullYear());
    return years.length ? vbar(years, { highlight: (y) => y.label === thisYear }) : emptyOption('样本不足');
  };
  renderers.audienceHeat = () => heatmap(A[key].hourOfWeek, C.violet);

  tabs('#audience-tabs', (v) => { key = v; update(); });
  update();
}

function renderHealth(S) {
  const I = S.issues;
  const P = S.prs;
  const s = S.series;
  const metric = (label, h, small, meter) => {
    const [n, unit] = Array.isArray(h) ? h : duration(h);
    return `<div class="card metric reveal"><span>${label}</span><b>${n}<small style="font-size:14px;color:var(--muted);margin-left:4px">${unit}</small></b><small>${small}</small>${meter ? `<div class="meter"><i style="width:${Math.round(meter[0] * 100)}%;background:${meter[1]}"></i></div>` : ''}</div>`;
  };
  $('#health-metrics').innerHTML = [
    metric('Issue 首次响应（中位）', I.firstResponseMedianH, `P90 ${durText(I.firstResponseP90H)} · 响应率 ${pct(I.respondedRatio)}`),
    metric('Issue 关闭耗时（中位）', I.closeMedianH, `已关闭 ${fmt(I.closed)} / ${fmt(I.total)} · 待回复 ${fmt(I.openNoResponse)}`),
    metric('PR 合并率', [P.mergeRate != null ? (P.mergeRate * 100).toFixed(0) : '—', '%'], `已合并 ${fmt(P.merged)} · 关闭未合并 ${fmt(P.closedUnmerged)}`, [P.mergeRate ?? 0, `linear-gradient(90deg, ${C.violet}, ${C.emerald})`]),
    metric('PR 合并耗时（中位）', P.mergeMedianH, `首次评审中位 ${durText(P.firstResponseMedianH)}`),
    metric('外部贡献 PR 占比', [P.externalShare != null ? (P.externalShare * 100).toFixed(0) : '—', '%'], `外部 PR 已合并 ${fmt(P.externalMerged)} 个`, [P.externalShare ?? 0, `linear-gradient(90deg, ${C.cyan}, ${C.violet})`]),
  ].join('');

  let backlogRange = 'all';
  rangeControl($('#backlog-range'), 'backlog', () => s.days.length, (v) => { backlogRange = v; });
  renderers.backlog = () => ({
    grid: { ...GRID, bottom: ZOOM_GRID_BOTTOM },
    tooltip: AXIS_TIP,
    legend: { top: 0, left: 0 },
    xAxis: { type: 'category', data: s.days, boundaryGap: false },
    yAxis: { type: 'value', splitNumber: 4 },
    dataZoom: ZOOM(rangeStart(backlogRange, s.days.length)),
    series: [
      { name: '未关闭 PR', type: 'line', data: s.openPrs, smooth: 0.3, showSymbol: false, lineStyle: { width: 2.5, color: C.rose }, itemStyle: { color: C.rose }, areaStyle: { color: grad(alpha(C.rose, 0.25), alpha(C.rose, 0)) } },
      { name: '未关闭 Issue', type: 'line', data: s.openIssues, smooth: 0.3, showSymbol: false, lineStyle: { width: 2.5, color: C.amber }, itemStyle: { color: C.amber }, areaStyle: { color: grad(alpha(C.amber, 0.18), alpha(C.amber, 0)) } },
    ],
  });
  renderers.openAge = () => ({
    grid: { ...GRID, top: 36 },
    tooltip: { ...AXIS_TIP, axisPointer: { type: 'shadow' } },
    legend: { top: 0, right: 0 },
    xAxis: { type: 'category', data: I.openAge.map((b) => b.label) },
    yAxis: { type: 'value', splitNumber: 4 },
    series: [
      { name: 'Issue', type: 'bar', data: I.openAge.map((b) => b.value), barMaxWidth: 22, itemStyle: { borderRadius: [6, 6, 2, 2], color: grad(C.amber, alpha(C.amber, 0.25)) } },
      { name: 'PR', type: 'bar', data: P.openAge.map((b) => b.value), barMaxWidth: 22, itemStyle: { borderRadius: [6, 6, 2, 2], color: grad(C.rose, alpha(C.rose, 0.25)) } },
    ],
  });

  let flow = 'prs';
  renderers.flow = () => {
    const wk = flow === 'prs' ? weekly(s.days, s.prsOpened, s.prsMerged, s.prsClosed) : weekly(s.days, s.issuesOpened, s.issuesClosed);
    const names = flow === 'prs' ? ['新建', '合并', '关闭未合并'] : ['新建', '关闭'];
    const colors = flow === 'prs' ? [C.violet, C.emerald, C.slate] : [C.amber, C.emerald];
    return {
      grid: GRID,
      tooltip: { ...AXIS_TIP, axisPointer: { type: 'shadow' } },
      legend: { top: 0, right: 0 },
      xAxis: { type: 'category', data: wk.labels },
      yAxis: { type: 'value', splitNumber: 4 },
      series: names.map((name, i) => ({ name, type: 'bar', data: wk.values[i], barMaxWidth: 14, itemStyle: { borderRadius: [4, 4, 0, 0], color: grad(colors[i], alpha(colors[i], 0.3)) } })),
    };
  };
  tabs('#flow-tabs', (v) => { flow = v; draw('flow'); });

  renderers.prSize = () => vbar(P.size, { colors: [C.emerald, C.cyan, C.violet, C.amber, C.rose] });
  renderers.labels = () => (I.labels.length ? hbar(I.labels, { color: (r) => grad(alpha(r.color, 0.35), r.color, true) }) : emptyOption('暂无标签'));
  $('#pr-authors').innerHTML = P.topAuthors.map((a) => `<li>
    <div class="name"><img src="${esc(a.avatarUrl)}" alt="" loading="lazy" /><a href="https://github.com/${esc(a.login)}" target="_blank" rel="noopener"><span>${esc(a.login)}</span></a>${a.external ? '<span class="tag">外部</span>' : ''}</div>
    <div class="val"><b>${fmt(a.prs)}</b> PR · 合并 ${fmt(a.merged)}</div></li>`).join('');
}

function renderCode(S) {
  const K = S.code;
  const s = S.series;
  $('#code-note').innerHTML = `默认分支 <b>${esc(S.repo.defaultBranch)}</b> 共 <b>${fmt(K.totalCommits)}</b> 个 commit，<b>${fmt(K.contributors)}</b> 位提交者，累计 <span class="add">+${short(K.additions)}</span> / <span class="del">−${short(K.deletions)}</span> 行。`;

  renderers.calendar = () => {
    const el = $('[data-chart="calendar"]');
    const cell = Math.max(10, Math.min(20, Math.floor((el.clientWidth - 60) / 54)));
    const max = Math.max(1, ...K.calendar.map((d) => d[1]));
    return {
      tooltip: { formatter: (p) => `${p.value[0]}<br/><b>${fmt(p.value[1])}</b> commits` },
      visualMap: {
        show: false, min: 0, max,
        inRange: { color: [alpha(C.violet, 0.22), C.violet, C.cyan, C.calTop] },
      },
      calendar: {
        range: K.calendarRange, cellSize: [cell, cell], top: 28, left: 34, right: 8,
        itemStyle: { color: ink(0.04), borderColor: C.cell, borderWidth: 3 },
        splitLine: { show: false },
        dayLabel: { firstDay: 1, nameMap: ['日', '一', '二', '三', '四', '五', '六'], color: C.faint, fontSize: 10 },
        monthLabel: { nameMap: 'ZH', color: C.muted, fontSize: 11 },
        yearLabel: { show: false },
      },
      series: [{ type: 'heatmap', coordinateSystem: 'calendar', data: K.calendar, itemStyle: { borderRadius: 3, borderColor: C.cell, borderWidth: 3 } }],
    };
  };
  const wk = weekly(s.days, s.commits, s.additions, s.deletions);
  renderers.weeklyCode = () => ({
    grid: GRID,
    tooltip: { ...AXIS_TIP, axisPointer: { type: 'shadow' } },
    legend: { top: 0, right: 0 },
    xAxis: { type: 'category', data: wk.labels },
    yAxis: [{ type: 'value', splitNumber: 4 }, { type: 'value', splitLine: { show: false }, splitNumber: 4, axisLabel: { ...AXIS.axisLabel, formatter: short } }],
    series: [
      { name: 'Commits', type: 'bar', data: wk.values[0], barMaxWidth: 18, itemStyle: { borderRadius: [5, 5, 1, 1], color: grad(C.violet, alpha(C.violet, 0.3)) } },
      { name: '新增行', type: 'line', yAxisIndex: 1, data: wk.values[1], smooth: 0.3, smoothMonotone: 'x', showSymbol: false, lineStyle: { color: C.emerald, width: 2 }, itemStyle: { color: C.emerald } },
      { name: '删除行', type: 'line', yAxisIndex: 1, data: wk.values[2], smooth: 0.3, smoothMonotone: 'x', showSymbol: false, lineStyle: { color: C.rose, width: 2, type: 'dashed' }, itemStyle: { color: C.rose } },
    ],
  });
  renderers.codeHeat = () => heatmap(K.hourOfWeek, C.cyan);

  const max = Math.max(1, ...K.top.map((c) => c.commits));
  $('#contributors').innerHTML = `<thead><tr><th>贡献者</th><th class="bar-cell"></th><th style="text-align:right">Commits</th><th style="text-align:right">变更</th></tr></thead><tbody>${K.top.map((c) => {
    const name = c.login ?? c.name ?? '未知';
    const img = c.avatarUrl ? `<img src="${esc(c.avatarUrl)}" alt="" loading="lazy" />` : `<span class="ph">${esc(name[0]?.toUpperCase())}</span>`;
    const who = c.login ? `<a href="https://github.com/${esc(c.login)}" target="_blank" rel="noopener">${esc(name)}</a>` : esc(name);
    return `<tr><td><div class="who">${img}${who}</div></td><td class="bar-cell"><div class="mini"><i style="width:${(c.commits / max) * 100}%"></i></div></td>
      <td class="num"><b>${fmt(c.commits)}</b></td><td class="num"><span class="add">+${short(c.additions)}</span> <span class="del">−${short(c.deletions)}</span></td></tr>`;
  }).join('')}</tbody>`;

  $('#new-contributors').innerHTML = K.newContributors.length
    ? K.newContributors.map((c) => {
      const name = c.login ?? c.name;
      const img = c.avatarUrl ? `<img src="${esc(c.avatarUrl)}" alt="" loading="lazy" />` : '<img alt="" />';
      return `<li><a ${c.login ? `href="https://github.com/${esc(c.login)}" target="_blank" rel="noopener"` : ''}>${img}
        <div class="who"><b>${esc(name)}</b><span>首次提交 ${dateCN(c.firstAt)}</span></div><span class="num">${fmt(c.commits)}</span></a></li>`;
    }).join('')
    : '<li class="empty">近 30 天没有新的提交者</li>';
}

function renderSignals(S, reports, alertsSent) {
  const issueUrl = new Map((alertsSent.issues ?? []).map((i) => [i.id, i.url]));
  const tracker = trackerRepo();
  $('#alert-count').textContent = S.alerts.length ? `共 ${S.alerts.length} 条` : '';
  $('#alert-list').innerHTML = S.alerts.length
    ? S.alerts.map((a) => `<li class="alert ${a.level}"><div><b>${esc(a.title)}</b><p>${esc(a.detail)}</p>
        <div class="meta">${a.date} · ${a.level === 'warning' ? '需关注' : '提示'}${issueUrl.get(a.id) ? ` · <a href="${esc(issueUrl.get(a.id))}" target="_blank" rel="noopener">查看 issue →</a>` : ''}</div></div></li>`).join('')
    : '<li class="empty">一切正常，暂无告警</li>';
  $('#reports-link').href = `https://github.com/${tracker}/issues?q=label%3Aweekly-report`;
  $('#report-list').innerHTML = reports.length
    ? reports.map((r) => `<li><a href="${esc(r.url)}" target="_blank" rel="noopener"><div><b>${esc(r.week)}</b><br/><span>${esc(r.from)} ~ ${esc(r.to)}</span></div>
        <span>Star ${signed(r.stats?.stars) ?? '—'} · 合并 PR ${fmt(r.stats?.prsMerged)}</span></a></li>`).join('')
    : '<li class="empty">首份周报将在下周一 09:00（北京时间）自动发布</li>';
  $('#footer-repo').href = `https://github.com/${tracker}`;
  $('#footer-tracking').textContent = `自 ${dateTimeCN(S.tracking.since)} 起持续跟踪，数据生成于 ${dateTimeCN(S.generatedAt)}（北京时间）。`;
}

// ---------- boot ----------
function observe() {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('in');
      io.unobserve(e.target);
    }
  }, { rootMargin: '0px 0px -8% 0px' });
  $$('.reveal').forEach((el) => io.observe(el));

  const chartIo = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.dataset.visible = '1';
      draw(e.target.dataset.chart);
      chartIo.unobserve(e.target);
    }
  }, { rootMargin: '120px' });
  $$('[data-chart]').forEach((el) => chartIo.observe(el));

  const links = $$('.links a');
  const navIo = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) links.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#${e.target.id}`));
  }, { rootMargin: '-45% 0px -50% 0px' });
  $$('main section[id]').forEach((s) => navIo.observe(s));

  let raf = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      Object.values(instances).forEach((c) => c.resize());
      draw('calendar');
    });
  });
  document.addEventListener('pointermove', (e) => {
    const card = e.target.closest?.('.card');
    if (!card) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${e.clientX - r.left}px`);
    card.style.setProperty('--my', `${e.clientY - r.top}px`);
  });
  $('#method-toggle').addEventListener('click', (e) => {
    e.preventDefault();
    const m = $('#method');
    m.hidden = !m.hidden;
    if (!m.hidden) m.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
}

async function main() {
  const [S, snapshots, reports, alertsSent] = await Promise.all([
    load('summary.json', null), load('snapshots.json', []), load('reports.json', []), load('alerts-sent.json', { issues: [] }),
  ]);
  if (!S) {
    $('#updated').textContent = '数据加载失败';
    $('#repo-desc').textContent = '暂未找到 data/summary.json，请先运行数据采集工作流。';
    $$('.reveal').forEach((el) => el.classList.add('in'));
    return;
  }
  const updated = $('#updated');
  const tick = () => { updated.textContent = `${ago(S.generatedAt)}更新`; };
  updated.title = `${dateTimeCN(S.generatedAt)}（北京时间）`;
  tick();
  setInterval(tick, 60e3);

  renderHero(S);
  renderKpis(S, snapshots);
  renderGrowth(S);
  renderAudience(S);
  renderHealth(S);
  renderCode(S);
  renderSignals(S, reports, alertsSent);
  observe();
  setupTheme(() => renderKpis(S, snapshots, { animate: false }));
}

function setupTheme(onChange) {
  const root = document.documentElement;
  const apply = (name, persist) => {
    if (persist) localStorage.setItem('theme', name);
    root.dataset.theme = name;
    $('meta[name="theme-color"]').content = name === 'light' ? '#f5f6fb' : '#05060a';
    applyTheme(name);
    for (const [key, chart] of Object.entries(instances)) {
      chart.dispose();
      delete instances[key];
    }
    $$('[data-chart]').forEach((el) => draw(el.dataset.chart));
    onChange();
  };
  $('#theme-toggle').addEventListener('click', () => apply(root.dataset.theme === 'light' ? 'dark' : 'light', true));
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', (e) => {
    if (!localStorage.getItem('theme')) apply(e.matches ? 'light' : 'dark', false);
  });
}

main();
