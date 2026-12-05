import {
  EXAMPLE,
  FORMAT_EXAMPLES,
  analyze,
  computeStats,
  summarize,
  formatNumber,
  formatR2,
  rateUnit,
  dataTable,
  toTSV,
  toHTML,
} from "./src/lab.mjs";

const NAMED_COLORS = {
  red: "#c62828",
  blue: "#1565c0",
  green: "#2e7d32",
  yellow: "#c4a000",
  orange: "#ef6c00",
  purple: "#6a1b9a",
  pink: "#c2185b",
  brown: "#6d4c41",
  black: "#212121",
  white: "#9e9e9e",
  gray: "#616161",
  grey: "#616161",
  cyan: "#00838f",
  magenta: "#ad1457",
  teal: "#00695c",
  indigo: "#283593",
  violet: "#7b1fa2",
  gold: "#b8860b",
  silver: "#9e9e9e",
  dark: "#424242",
};

const FALLBACK_COLORS = [
  "#8e24aa",
  "#00897b",
  "#d84315",
  "#3949ab",
  "#00838f",
  "#f4511e",
  "#5d4037",
  "#546e7a",
];

const COLOR_KEYS = Object.keys(NAMED_COLORS).sort((a, b) => b.length - a.length);
const SETTINGS_KEY = "lab-helper-chart-v1";
const SAVES_KEY = "lab-helper-saves-v1";
const VIEWS = ["line", "bar", "rate"];

function colorFor(name, index) {
  const lower = name.trim().toLowerCase();
  if (Object.hasOwn(NAMED_COLORS, lower)) return NAMED_COLORS[lower];
  for (const key of COLOR_KEYS) {
    if (new RegExp(`\\b${key}\\b`, "i").test(name)) return NAMED_COLORS[key];
  }
  return FALLBACK_COLORS[index % FALLBACK_COLORS.length];
}

function defaultSettings() {
  return {
    colors: {},
    hidden: [],
    yMin: "",
    yMax: "",
    startAtZero: false,
    grid: true,
    legend: "bottom",
    smooth: false,
    points: true,
    lineWidth: 2,
    pointSize: 3,
    fontSize: 12,
    errorBars: "off",
    trend: false,
  };
}

function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function sanitizeSettings(saved) {
  const settings = defaultSettings();
  if (!saved || typeof saved !== "object") return settings;
  if (saved.colors && typeof saved.colors === "object") {
    for (const [name, color] of Object.entries(saved.colors)) {
      if (typeof color === "string" && /^#[0-9a-fA-F]{6}$/.test(color)) {
        settings.colors[name] = color.toLowerCase();
      }
    }
  }
  if (Array.isArray(saved.hidden)) {
    settings.hidden = saved.hidden.filter((name) => typeof name === "string");
  }
  if (typeof saved.yMin === "string" || typeof saved.yMin === "number") settings.yMin = String(saved.yMin);
  if (typeof saved.yMax === "string" || typeof saved.yMax === "number") settings.yMax = String(saved.yMax);
  if (typeof saved.startAtZero === "boolean") settings.startAtZero = saved.startAtZero;
  if (typeof saved.grid === "boolean") settings.grid = saved.grid;
  if (["top", "bottom", "right", "off"].includes(saved.legend)) settings.legend = saved.legend;
  if (typeof saved.smooth === "boolean") settings.smooth = saved.smooth;
  if (typeof saved.points === "boolean") settings.points = saved.points;
  if (["off", "sd", "se"].includes(saved.errorBars)) settings.errorBars = saved.errorBars;
  if (typeof saved.trend === "boolean") settings.trend = saved.trend;
  settings.lineWidth = clampInt(saved.lineWidth, 1, 8, 2);
  settings.pointSize = clampInt(saved.pointSize, 0, 16, 3);
  settings.fontSize = clampInt(saved.fontSize, 8, 24, 12);
  return settings;
}

function loadSettings() {
  try {
    return sanitizeSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY)));
  } catch {
    return defaultSettings();
  }
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage may be blocked; keep using in-memory settings.
  }
}

const els = {
  data: document.getElementById("data"),
  errors: document.getElementById("errors"),
  saveName: document.getElementById("save-name"),
  saveBtn: document.getElementById("save-btn"),
  saveList: document.getElementById("save-list"),
  loadBtn: document.getElementById("load-btn"),
  deleteBtn: document.getElementById("delete-btn"),
  title: document.getElementById("title"),
  xlabel: document.getElementById("xlabel"),
  ylabel: document.getElementById("ylabel"),
  typeLine: document.getElementById("type-line"),
  typeBar: document.getElementById("type-bar"),
  typeRate: document.getElementById("type-rate"),
  download: document.getElementById("download"),
  canvas: document.getElementById("chart"),
  seriesOpts: document.getElementById("series-opts"),
  yMin: document.getElementById("y-min"),
  yMax: document.getElementById("y-max"),
  yZero: document.getElementById("y-zero"),
  grid: document.getElementById("grid"),
  legend: document.getElementById("legend"),
  smooth: document.getElementById("smooth"),
  points: document.getElementById("points"),
  lineWidth: document.getElementById("line-width"),
  pointSize: document.getElementById("point-size"),
  fontSize: document.getElementById("font-size"),
  errorBars: document.getElementById("error-bars"),
  trend: document.getElementById("trend"),
  resetChart: document.getElementById("reset-chart"),
  statsHead: document.getElementById("stats-head"),
  statsBody: document.querySelector("#stats tbody"),
  copyTable: document.getElementById("copy-table"),
  summary: document.getElementById("summary"),
  copy: document.getElementById("copy"),
};

const viewButtons = { line: els.typeLine, bar: els.typeBar, rate: els.typeRate };

let chart = null;
let view = "line";
let currentSummary = "";
let lastSeriesKey = "";
let settings = loadSettings();

function newLabels() {
  return {
    chart: { title: "", x: "", y: "", xTouched: false, yTouched: false },
    rate: { title: "", x: "", y: "", xTouched: false, yTouched: false },
  };
}

let labels = newLabels();

function labelSlot() {
  return view === "rate" ? labels.rate : labels.chart;
}

function showLabels() {
  const slot = labelSlot();
  els.title.value = slot.title;
  els.xlabel.value = slot.x;
  els.ylabel.value = slot.y;
}

function applyLabelDefaults(dataset) {
  if (!labels.chart.xTouched) labels.chart.x = dataset.xLabel;
  if (!labels.rate.xTouched) labels.rate.x = "Condition";
  if (!labels.rate.yTouched) labels.rate.y = `Rate (/${rateUnit(labels.chart.x || dataset.xLabel)})`;
}

function seriesColor(name, index) {
  if (Object.hasOwn(settings.colors, name)) return settings.colors[name];
  return colorFor(name, index);
}

function parseBound(raw) {
  const s = String(raw).trim();
  if (s === "") return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

function fillOptionInputs() {
  els.yMin.value = settings.yMin;
  els.yMax.value = settings.yMax;
  els.yZero.checked = settings.startAtZero;
  els.grid.checked = settings.grid;
  els.legend.value = settings.legend;
  els.smooth.checked = settings.smooth;
  els.points.checked = settings.points;
  els.lineWidth.value = String(settings.lineWidth);
  els.pointSize.value = String(settings.pointSize);
  els.fontSize.value = String(settings.fontSize);
  els.errorBars.value = settings.errorBars;
  els.trend.checked = settings.trend;
}

function readOptionInputs() {
  settings.yMin = els.yMin.value.trim();
  settings.yMax = els.yMax.value.trim();
  settings.startAtZero = els.yZero.checked;
  settings.grid = els.grid.checked;
  settings.legend = els.legend.value;
  settings.smooth = els.smooth.checked;
  settings.points = els.points.checked;
  settings.lineWidth = clampInt(els.lineWidth.value, 1, 8, 2);
  settings.pointSize = clampInt(els.pointSize.value, 0, 16, 3);
  settings.fontSize = clampInt(els.fontSize.value, 8, 24, 12);
  settings.errorBars = els.errorBars.value;
  settings.trend = els.trend.checked;
  els.lineWidth.value = String(settings.lineWidth);
  els.pointSize.value = String(settings.pointSize);
  els.fontSize.value = String(settings.fontSize);
  saveSettings();
}

function renderSeriesOptions(dataset) {
  const key = dataset.series.map((s) => s.label).join("\n");
  if (key === lastSeriesKey) return;
  lastSeriesKey = key;
  els.seriesOpts.replaceChildren();
  for (const [i, s] of dataset.series.entries()) {
    const row = document.createElement("div");
    row.className = "series-row";

    const color = document.createElement("input");
    color.type = "color";
    color.value = seriesColor(s.label, i);
    color.dataset.name = s.label;
    color.dataset.role = "color";
    color.setAttribute("aria-label", `${s.label} color`);

    const vis = document.createElement("input");
    vis.type = "checkbox";
    vis.checked = !settings.hidden.includes(s.label);
    vis.dataset.name = s.label;
    vis.dataset.role = "vis";
    vis.setAttribute("aria-label", `Show ${s.label}`);

    const name = document.createElement("span");
    name.textContent = s.label;

    row.append(color, vis, name);
    els.seriesOpts.append(row);
  }
}

function setView(next) {
  view = next;
  for (const [name, button] of Object.entries(viewButtons)) {
    button.setAttribute("aria-pressed", String(name === view));
  }
  showLabels();
}

function renderErrors(errors) {
  els.errors.replaceChildren();
  if (!errors.length) {
    els.errors.hidden = true;
    return;
  }
  for (const err of errors) {
    const li = document.createElement("li");
    li.textContent = err.line > 0 ? `Line ${err.line}: ${err.message}` : err.message;
    els.errors.append(li);
  }
  els.errors.hidden = false;
}

function clearResults() {
  if (chart) {
    chart.data.labels = [];
    chart.data.datasets = [];
    chart.update();
  }
  lastSeriesKey = "";
  els.seriesOpts.replaceChildren();
  els.statsHead.replaceChildren();
  els.statsBody.replaceChildren();
  currentSummary = "";
  els.summary.textContent = "";
}

function waitForChart() {
  if (window.Chart) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      if (window.Chart) {
        resolve();
        return;
      }
      if (Date.now() - started > 8000) {
        reject(new Error("Chart.js failed to load."));
        return;
      }
      requestAnimationFrame(tick);
    };
    tick();
  });
}

// Draws a vertical bar with caps at value +/- the per-point error on any
// dataset that carries an errorBars array. Runs on the canvas, so the PNG
// export includes it.
const errorBarPlugin = {
  id: "errorBars",
  afterDatasetsDraw(c) {
    const { ctx, chartArea, scales } = c;
    const yScale = scales.y;
    c.data.datasets.forEach((ds, di) => {
      if (!ds.errorBars || !c.isDatasetVisible(di)) return;
      const meta = c.getDatasetMeta(di);
      const isBar = meta.type === "bar";
      ctx.save();
      ctx.beginPath();
      ctx.rect(chartArea.left, chartArea.top, chartArea.right - chartArea.left, chartArea.bottom - chartArea.top);
      ctx.clip();
      ctx.strokeStyle = isBar ? "#111" : ds.borderColor;
      ctx.lineWidth = 1.5;
      meta.data.forEach((el, i) => {
        const err = ds.errorBars[i];
        const v = ds.data[i];
        if (!Number.isFinite(err) || !Number.isFinite(v) || err <= 0) return;
        const half = isBar ? Math.min(6, (el.width || 12) / 3) : 4;
        const top = yScale.getPixelForValue(v + err);
        const bottom = yScale.getPixelForValue(v - err);
        ctx.beginPath();
        ctx.moveTo(el.x, top);
        ctx.lineTo(el.x, bottom);
        ctx.moveTo(el.x - half, top);
        ctx.lineTo(el.x + half, top);
        ctx.moveTo(el.x - half, bottom);
        ctx.lineTo(el.x + half, bottom);
        ctx.stroke();
      });
      ctx.restore();
    });
  },
};

function visibleSeries(dataset) {
  return dataset.series
    .map((s, i) => ({ s, i, color: seriesColor(s.label, i) }))
    .filter(({ s }) => !settings.hidden.includes(s.label));
}

function errorValues(s) {
  return settings.errorBars !== "off" && s[settings.errorBars] ? s[settings.errorBars] : null;
}

function errorExtent(dataset) {
  let min = Infinity;
  let max = -Infinity;
  for (const { s } of visibleSeries(dataset)) {
    const err = errorValues(s);
    if (!err) continue;
    s.values.forEach((v, i) => {
      if (!Number.isFinite(err[i])) return;
      min = Math.min(min, v - err[i]);
      max = Math.max(max, v + err[i]);
    });
  }
  return Number.isFinite(min) ? { min, max } : null;
}

function chartOptions(dataset) {
  const rate = view === "rate";
  const slot = labelSlot();
  const title = slot.title.trim();
  const xText = slot.x.trim();
  const yText = slot.y.trim();
  const fontSize = settings.fontSize;
  const gridColor = "rgba(17, 17, 17, 0.08)";
  const yMin = rate ? NaN : parseBound(settings.yMin);
  const yMax = rate ? NaN : parseBound(settings.yMax);
  const boundsOk = !(Number.isFinite(yMin) && Number.isFinite(yMax) && yMin >= yMax);
  const yScale = {
    title: { display: Boolean(yText), text: yText, color: "#111", font: { size: fontSize } },
    ticks: { color: "#111", font: { size: fontSize } },
    grid: { display: settings.grid, color: gridColor },
    beginAtZero: rate || (settings.startAtZero && !Number.isFinite(yMin)),
  };
  if (boundsOk && Number.isFinite(yMin)) yScale.min = yMin;
  if (boundsOk && Number.isFinite(yMax)) yScale.max = yMax;
  const extent = !rate && dataset ? errorExtent(dataset) : null;
  if (extent) {
    if (!Number.isFinite(yMax)) yScale.suggestedMax = extent.max;
    if (!Number.isFinite(yMin)) yScale.suggestedMin = extent.min;
  }

  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 200 },
    plugins: {
      legend: {
        display: settings.legend !== "off" && !rate,
        position: settings.legend === "off" ? "bottom" : settings.legend,
        labels: {
          boxWidth: 12,
          padding: Math.max(8, fontSize),
          color: "#111",
          font: { size: fontSize },
          filter: (item, data) => !data.datasets[item.datasetIndex].isTrend,
        },
      },
      title: {
        display: Boolean(title),
        text: title,
        color: "#111",
        font: { size: fontSize + 2, weight: "600" },
        padding: { bottom: 8 },
      },
    },
    scales: {
      x: {
        title: { display: Boolean(xText), text: xText, color: "#111", font: { size: fontSize } },
        ticks: { color: "#111", font: { size: fontSize } },
        grid: { display: settings.grid, color: gridColor },
      },
      y: yScale,
    },
  };
}

function hexAlpha(hex, alpha) {
  const n = hex.replace("#", "");
  const r = Number.parseInt(n.slice(0, 2), 16);
  const g = Number.parseInt(n.slice(2, 4), 16);
  const b = Number.parseInt(n.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function chartLabels(dataset) {
  if (view === "rate") return visibleSeries(dataset).map(({ s }) => s.label);
  return dataset.x.map((x) => formatNumber(x));
}

function seriesDatasets(dataset) {
  const visible = visibleSeries(dataset);
  if (view === "rate") {
    const stats = computeStats(dataset);
    const colors = visible.map(({ color }) => color);
    return [
      {
        label: "Rate",
        data: visible.map(({ i }) => (Number.isFinite(stats[i].rate) ? stats[i].rate : null)),
        backgroundColor: colors,
        borderColor: colors,
        borderWidth: 0,
      },
    ];
  }

  const isBar = view === "bar";
  const pointRadius = settings.points ? settings.pointSize : 0;
  const sets = visible.map(({ s, color }) => ({
    label: s.label,
    data: s.values,
    errorBars: errorValues(s),
    borderColor: color,
    backgroundColor: isBar ? color : hexAlpha(color, 0.15),
    pointBackgroundColor: color,
    pointBorderColor: color,
    borderWidth: settings.lineWidth,
    pointRadius,
    pointHoverRadius: settings.points ? Math.max(pointRadius + 2, 4) : 0,
    tension: settings.smooth ? 0.35 : 0,
  }));

  if (settings.trend) {
    const stats = computeStats(dataset);
    for (const { i, s, color } of visible) {
      const st = stats[i];
      if (!Number.isFinite(st.slope)) continue;
      sets.push({
        type: "line",
        label: `${s.label} trend`,
        isTrend: true,
        data: dataset.x.map((x) => st.slope * x + st.intercept),
        borderColor: color,
        backgroundColor: color,
        borderWidth: Math.max(1, settings.lineWidth - 0.5),
        borderDash: [6, 4],
        pointRadius: 0,
        pointHoverRadius: 0,
        tension: 0,
        fill: false,
      });
    }
  }
  return sets;
}

async function drawChart(dataset) {
  await waitForChart();
  const kind = view === "line" ? "line" : "bar";
  const data = { labels: chartLabels(dataset), datasets: seriesDatasets(dataset) };
  if (chart && chart.config.type !== kind) {
    chart.destroy();
    chart = null;
  }
  if (chart) {
    chart.data = data;
    chart.options = chartOptions(dataset);
    chart.update();
    return;
  }
  chart = new window.Chart(els.canvas, {
    type: kind,
    data,
    options: chartOptions(dataset),
    plugins: [errorBarPlugin],
  });
}

function renderStats(dataset, stats) {
  const showN = dataset.series.some((s) => s.n > 1);
  const unit = rateUnit(labels.chart.x || dataset.xLabel);
  const heads = ["Condition"];
  if (showN) heads.push("n");
  heads.push("Mean", "Min", "Max", "Range", `Rate (/${unit})`);
  if (settings.trend) heads.push("Fit", "R²");

  els.statsHead.replaceChildren();
  for (const text of heads) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = text;
    els.statsHead.append(th);
  }

  els.statsBody.replaceChildren();
  for (const row of stats) {
    const tr = document.createElement("tr");
    const cells = [row.label];
    if (showN) cells.push(String(row.n));
    cells.push(
      formatNumber(row.mean),
      formatNumber(row.min),
      formatNumber(row.max),
      formatNumber(row.range),
      formatNumber(row.rate),
    );
    if (settings.trend) cells.push(row.equation || "—", formatR2(row.r2));
    cells.forEach((value, i) => {
      const cell = document.createElement(i === 0 ? "th" : "td");
      if (i === 0) cell.scope = "row";
      cell.textContent = value;
      tr.append(cell);
    });
    els.statsBody.append(tr);
  }
}

async function refresh() {
  const result = analyze(els.data.value);
  renderErrors(result.errors);

  if (!result.ok) {
    clearResults();
    return;
  }

  const { dataset } = result;
  applyLabelDefaults(dataset);
  showLabels();

  const stats = computeStats(dataset);
  currentSummary = summarize(dataset, stats);
  els.summary.textContent = currentSummary;
  els.errorBars.disabled = !dataset.series.some((s) => s.n > 1);
  renderStats(dataset, stats);
  renderSeriesOptions(dataset);
  await drawChart(dataset);
}

function refreshChartStyle() {
  if (!chart) return;
  const parsed = analyze(els.data.value);
  if (!parsed.ok) {
    chart.options = chartOptions(null);
    chart.update();
    return;
  }
  chart.data.labels = chartLabels(parsed.dataset);
  chart.data.datasets = seriesDatasets(parsed.dataset);
  chart.options = chartOptions(parsed.dataset);
  chart.update();
}

async function switchView(next) {
  setView(next);
  const parsed = analyze(els.data.value);
  if (parsed.ok) await drawChart(parsed.dataset);
  else refreshChartStyle();
}

function resetChartSettings() {
  settings = defaultSettings();
  lastSeriesKey = "";
  fillOptionInputs();
  saveSettings();
  refresh();
}

async function downloadPng() {
  if (!chart) return;
  const src = chart.canvas;
  const out = document.createElement("canvas");
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(src, 0, 0);
  const a = document.createElement("a");
  a.href = out.toDataURL("image/png");
  a.download = view === "rate" ? "lab-rate.png" : "lab-graph.png";
  a.click();
}

function legacyCopy(text) {
  const scratch = document.createElement("textarea");
  scratch.value = text;
  scratch.setAttribute("readonly", "");
  scratch.style.position = "fixed";
  scratch.style.left = "-9999px";
  document.body.append(scratch);
  scratch.select();
  document.execCommand("copy");
  scratch.remove();
}

function flash(button, original) {
  button.textContent = "Copied";
  window.setTimeout(() => {
    button.textContent = original;
  }, 1500);
}

async function copySummary() {
  if (!currentSummary) return;
  try {
    await navigator.clipboard.writeText(currentSummary);
  } catch {
    legacyCopy(currentSummary);
  }
  flash(els.copy, "Copy");
}

async function copyTable() {
  const parsed = analyze(els.data.value);
  if (!parsed.ok) return;
  const rows = dataTable(parsed.dataset);
  const tsv = toTSV(rows);
  try {
    if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
      await navigator.clipboard.write([
        new window.ClipboardItem({
          "text/plain": new Blob([tsv], { type: "text/plain" }),
          "text/html": new Blob([toHTML(rows)], { type: "text/html" }),
        }),
      ]);
    } else {
      await navigator.clipboard.writeText(tsv);
    }
  } catch {
    legacyCopy(tsv);
  }
  flash(els.copyTable, "Copy table");
}

// Saved datasets are an array of { name, data, labels, view, settings }.
function readSaves() {
  try {
    const list = JSON.parse(localStorage.getItem(SAVES_KEY));
    return Array.isArray(list)
      ? list.filter((e) => e && typeof e.name === "string" && typeof e.data === "string")
      : [];
  } catch {
    return [];
  }
}

function writeSaves(list) {
  try {
    localStorage.setItem(SAVES_KEY, JSON.stringify(list));
  } catch {
    // Storage may be blocked.
  }
}

function renderSaveList(selected) {
  const list = readSaves().sort((a, b) => a.name.localeCompare(b.name));
  els.saveList.replaceChildren();
  for (const entry of list) {
    const option = document.createElement("option");
    option.value = entry.name;
    option.textContent = entry.name;
    els.saveList.append(option);
  }
  if (selected && list.some((e) => e.name === selected)) els.saveList.value = selected;
  els.loadBtn.disabled = list.length === 0;
  els.deleteBtn.disabled = list.length === 0;
}

function saveCurrent() {
  const name = els.saveName.value.trim();
  if (!name) {
    els.saveName.focus();
    return;
  }
  const list = readSaves();
  const at = list.findIndex((e) => e.name === name);
  if (at >= 0 && !window.confirm(`Replace "${name}"?`)) return;
  const entry = {
    name,
    data: els.data.value,
    labels: JSON.parse(JSON.stringify(labels)),
    view,
    settings: JSON.parse(JSON.stringify(settings)),
  };
  if (at >= 0) list[at] = entry;
  else list.push(entry);
  writeSaves(list);
  renderSaveList(name);
}

function cleanSlot(raw) {
  const slot = { title: "", x: "", y: "", xTouched: false, yTouched: false };
  if (!raw || typeof raw !== "object") return slot;
  for (const key of ["title", "x", "y"]) if (typeof raw[key] === "string") slot[key] = raw[key];
  slot.xTouched = raw.xTouched === true;
  slot.yTouched = raw.yTouched === true;
  return slot;
}

async function loadSelected() {
  const entry = readSaves().find((e) => e.name === els.saveList.value);
  if (!entry) return;
  els.data.value = entry.data;
  labels = {
    chart: cleanSlot(entry.labels && entry.labels.chart),
    rate: cleanSlot(entry.labels && entry.labels.rate),
  };
  settings = sanitizeSettings(entry.settings);
  saveSettings();
  fillOptionInputs();
  lastSeriesKey = "";
  setView(VIEWS.includes(entry.view) ? entry.view : "line");
  els.saveName.value = entry.name;
  await refresh();
}

function deleteSelected() {
  const name = els.saveList.value;
  if (!name || !window.confirm(`Delete "${name}"?`)) return;
  writeSaves(readSaves().filter((e) => e.name !== name));
  renderSaveList();
}

function onLabelInput(key) {
  const slot = labelSlot();
  const input = { title: els.title, x: els.xlabel, y: els.ylabel }[key];
  slot[key] = input.value;
  if (key === "x") slot.xTouched = true;
  if (key === "y") slot.yTouched = true;
  const parsed = analyze(els.data.value);
  if (parsed.ok) {
    applyLabelDefaults(parsed.dataset);
    renderStats(parsed.dataset, computeStats(parsed.dataset));
  }
  refreshChartStyle();
}

els.data.addEventListener("input", () => {
  refresh();
});
els.title.addEventListener("input", () => onLabelInput("title"));
els.xlabel.addEventListener("input", () => onLabelInput("x"));
els.ylabel.addEventListener("input", () => onLabelInput("y"));
for (const [name, button] of Object.entries(viewButtons)) {
  button.addEventListener("click", () => {
    switchView(name);
  });
}
els.download.addEventListener("click", () => {
  downloadPng();
});
els.copy.addEventListener("click", () => {
  copySummary();
});
els.copyTable.addEventListener("click", () => {
  copyTable();
});
els.saveBtn.addEventListener("click", saveCurrent);
els.loadBtn.addEventListener("click", () => {
  loadSelected();
});
els.deleteBtn.addEventListener("click", deleteSelected);
els.seriesOpts.addEventListener("input", (event) => {
  const target = event.target;
  const name = target.dataset.name;
  if (!name) return;
  if (target.dataset.role === "color") {
    settings.colors[name] = target.value;
  } else if (target.dataset.role === "vis") {
    const hidden = new Set(settings.hidden);
    if (target.checked) hidden.delete(name);
    else hidden.add(name);
    settings.hidden = [...hidden];
  }
  saveSettings();
  refreshChartStyle();
});
for (const input of [
  els.yMin,
  els.yMax,
  els.yZero,
  els.grid,
  els.legend,
  els.smooth,
  els.points,
  els.lineWidth,
  els.pointSize,
  els.fontSize,
  els.errorBars,
  els.trend,
]) {
  const apply = () => {
    readOptionInputs();
    const parsed = analyze(els.data.value);
    if (parsed.ok) renderStats(parsed.dataset, computeStats(parsed.dataset));
    refreshChartStyle();
  };
  input.addEventListener("change", apply);
  input.addEventListener("input", apply);
}
els.resetChart.addEventListener("click", () => {
  resetChartSettings();
});

const FORMAT_TITLES = { single: "One trial", trials: "Several trials", csv: "CSV" };

function renderFormatExamples() {
  const root = document.getElementById("format-examples");
  if (!root) return;
  root.replaceChildren();
  for (const [key, text] of Object.entries(FORMAT_EXAMPLES)) {
    const wrap = document.createElement("div");
    wrap.className = "format-example";
    const cap = document.createElement("p");
    cap.className = "caption";
    cap.textContent = FORMAT_TITLES[key] || key;
    const pre = document.createElement("pre");
    pre.textContent = text;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn";
    btn.textContent = "Use example";
    btn.addEventListener("click", () => {
      els.data.value = text;
      els.data.dispatchEvent(new Event("input", { bubbles: true }));
    });
    wrap.append(cap, pre, btn);
    root.append(wrap);
  }
}

fillOptionInputs();
renderSaveList();
renderFormatExamples();
els.data.value = EXAMPLE;
refresh();
