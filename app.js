import {
  EXAMPLE,
  FORMAT_EXAMPLES,
  analyze,
  computeStats,
  summarize,
  formatNumber,
  formatR2,
  unitFromLabel,
  isNumericAxis,
  figureCaption,
  reportParagraph,
  sheetCsvUrls,
  dataTable,
  parseBound,
  axisBounds,
  categoryIndices,
  inXRange,
  logHiddenCount,
  logHiddenMessage,
  trendlinePoints,
  toTSV,
  toHTML,
} from "./src/lab.mjs";

const NAMED_COLORS = {
  red: "#c4473d",
  blue: "#3b6ea5",
  green: "#3d7a4c",
  yellow: "#c49a2e",
  orange: "#d97838",
  purple: "#7a4d8f",
  pink: "#c44a6e",
  brown: "#7a5648",
  black: "#2c241c",
  white: "#a3988e",
  gray: "#6e655c",
  grey: "#6e655c",
  cyan: "#2a7a80",
  magenta: "#b04a6a",
  teal: "#2d6f64",
  indigo: "#4a5490",
  violet: "#7a4a8c",
  gold: "#b08a2a",
  silver: "#a3988e",
  dark: "#5a524a",
};

const FALLBACK_COLORS = [
  "#8a4e9a",
  "#2e8a7a",
  "#d05a32",
  "#4a5a9a",
  "#2a7a80",
  "#d4683a",
  "#6a5048",
  "#5a6a72",
];

const COLOR_KEYS = Object.keys(NAMED_COLORS).sort((a, b) => b.length - a.length);
const SETTINGS_KEY = "lab-helper-chart-v1";
const SAVES_KEY = "lab-helper-saves-v1";
const VIEWS = ["line", "bar", "scatter", "rate"];
const X_TICK_FORMAT = { mode: "dp", digits: 6 };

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
    xMin: "",
    xMax: "",
    xLog: false,
    yMin: "",
    yMax: "",
    startAtZero: false,
    yLog: false,
    grid: true,
    legend: "bottom",
    smooth: false,
    points: true,
    lineWidth: 2,
    pointSize: 3,
    fontSize: 12,
    errorBars: "off",
    trend: false,
    xUnit: "",
    yUnit: "",
    roundMode: "dp",
    digits: 2,
  };
}

function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function clampDigits(mode, value) {
  return clampInt(value, mode === "sf" ? 1 : 0, 8, mode === "sf" ? 3 : 2);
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
  if (typeof saved.xMin === "string" || typeof saved.xMin === "number") settings.xMin = String(saved.xMin);
  if (typeof saved.xMax === "string" || typeof saved.xMax === "number") settings.xMax = String(saved.xMax);
  if (typeof saved.xLog === "boolean") settings.xLog = saved.xLog;
  if (typeof saved.yMin === "string" || typeof saved.yMin === "number") settings.yMin = String(saved.yMin);
  if (typeof saved.yMax === "string" || typeof saved.yMax === "number") settings.yMax = String(saved.yMax);
  if (typeof saved.startAtZero === "boolean") settings.startAtZero = saved.startAtZero;
  if (typeof saved.yLog === "boolean") settings.yLog = saved.yLog;
  if (typeof saved.grid === "boolean") settings.grid = saved.grid;
  if (["top", "bottom", "right", "off"].includes(saved.legend)) settings.legend = saved.legend;
  if (typeof saved.smooth === "boolean") settings.smooth = saved.smooth;
  if (typeof saved.points === "boolean") settings.points = saved.points;
  if (["off", "sd", "se"].includes(saved.errorBars)) settings.errorBars = saved.errorBars;
  if (typeof saved.trend === "boolean") settings.trend = saved.trend;
  if (typeof saved.xUnit === "string") settings.xUnit = saved.xUnit.trim().slice(0, 24);
  if (typeof saved.yUnit === "string") settings.yUnit = saved.yUnit.trim().slice(0, 24);
  if (saved.roundMode === "sf") settings.roundMode = "sf";
  settings.digits = clampDigits(settings.roundMode, saved.digits ?? settings.digits);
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
  typeScatter: document.getElementById("type-scatter"),
  typeRate: document.getElementById("type-rate"),
  download: document.getElementById("download"),
  canvas: document.getElementById("chart"),
  seriesOpts: document.getElementById("series-opts"),
  xMin: document.getElementById("x-min"),
  xMax: document.getElementById("x-max"),
  xLog: document.getElementById("x-log"),
  yMin: document.getElementById("y-min"),
  yMax: document.getElementById("y-max"),
  yZero: document.getElementById("y-zero"),
  yLog: document.getElementById("y-log"),
  axisNote: document.getElementById("axis-note"),
  grid: document.getElementById("grid"),
  legend: document.getElementById("legend"),
  smooth: document.getElementById("smooth"),
  points: document.getElementById("points"),
  lineWidth: document.getElementById("line-width"),
  pointSize: document.getElementById("point-size"),
  fontSize: document.getElementById("font-size"),
  errorBars: document.getElementById("error-bars"),
  trend: document.getElementById("trend"),
  xUnit: document.getElementById("x-unit"),
  yUnit: document.getElementById("y-unit"),
  roundMode: document.getElementById("round-mode"),
  digits: document.getElementById("digits"),
  importUrl: document.getElementById("import-url"),
  importBtn: document.getElementById("import-btn"),
  importStatus: document.getElementById("import-status"),
  resetChart: document.getElementById("reset-chart"),
  statsHead: document.getElementById("stats-head"),
  statsBody: document.querySelector("#stats tbody"),
  copyTable: document.getElementById("copy-table"),
  summary: document.getElementById("summary"),
  copy: document.getElementById("copy"),
  caption: document.getElementById("caption"),
  analysis: document.getElementById("analysis"),
  copyCaption: document.getElementById("copy-caption"),
  copyAnalysis: document.getElementById("copy-analysis"),
};

const viewButtons = { line: els.typeLine, bar: els.typeBar, scatter: els.typeScatter, rate: els.typeRate };

let chart = null;
let view = "line";
let currentSummary = "";
let currentCaption = "";
let currentAnalysis = "";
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

// A blank unit setting falls back to the "(unit)" at the end of the axis label.
function effectiveUnits(dataset) {
  const xLabel = labels.chart.x || (dataset ? dataset.xLabel : "");
  return {
    xUnit: settings.xUnit.trim() || unitFromLabel(xLabel),
    yUnit: settings.yUnit.trim() || unitFromLabel(labels.chart.y),
  };
}

function textOptions(dataset) {
  return { format: { mode: settings.roundMode, digits: settings.digits }, ...effectiveUnits(dataset) };
}

function roundValue(v) {
  return formatNumber(v, { mode: settings.roundMode, digits: settings.digits });
}

function rateLabel({ xUnit, yUnit }) {
  return `${yUnit}/${xUnit || "unit"}`;
}

function applyLabelDefaults(dataset) {
  if (!labels.chart.xTouched) labels.chart.x = dataset.xLabel;
  if (!labels.rate.xTouched) labels.rate.x = "Condition";
  if (!labels.rate.yTouched) labels.rate.y = `Rate (${rateLabel(effectiveUnits(dataset))})`;
}

function seriesColor(name, index) {
  if (Object.hasOwn(settings.colors, name)) return settings.colors[name];
  return colorFor(name, index);
}

function fillOptionInputs() {
  els.xMin.value = settings.xMin;
  els.xMax.value = settings.xMax;
  els.xLog.checked = settings.xLog;
  els.yMin.value = settings.yMin;
  els.yMax.value = settings.yMax;
  els.yZero.checked = settings.startAtZero;
  els.yLog.checked = settings.yLog;
  syncAxisControls();
  els.grid.checked = settings.grid;
  els.legend.value = settings.legend;
  els.smooth.checked = settings.smooth;
  els.points.checked = settings.points;
  els.lineWidth.value = String(settings.lineWidth);
  els.pointSize.value = String(settings.pointSize);
  els.fontSize.value = String(settings.fontSize);
  els.errorBars.value = settings.errorBars;
  els.trend.checked = settings.trend;
  els.xUnit.value = settings.xUnit;
  els.yUnit.value = settings.yUnit;
  els.roundMode.value = settings.roundMode;
  els.digits.value = String(settings.digits);
  syncDigitsBounds();
}

function syncDigitsBounds() {
  els.digits.min = settings.roundMode === "sf" ? "1" : "0";
}

function readOptionInputs() {
  settings.xMin = els.xMin.value.trim();
  settings.xMax = els.xMax.value.trim();
  settings.xLog = els.xLog.checked;
  settings.yMin = els.yMin.value.trim();
  settings.yMax = els.yMax.value.trim();
  settings.startAtZero = els.yZero.checked;
  settings.yLog = els.yLog.checked;
  settings.grid = els.grid.checked;
  settings.legend = els.legend.value;
  settings.smooth = els.smooth.checked;
  settings.points = els.points.checked;
  settings.lineWidth = clampInt(els.lineWidth.value, 1, 8, 2);
  settings.pointSize = clampInt(els.pointSize.value, 0, 16, 3);
  settings.fontSize = clampInt(els.fontSize.value, 8, 24, 12);
  settings.errorBars = els.errorBars.value;
  settings.trend = els.trend.checked;
  settings.xUnit = els.xUnit.value.trim().slice(0, 24);
  settings.yUnit = els.yUnit.value.trim().slice(0, 24);
  settings.roundMode = els.roundMode.value === "sf" ? "sf" : "dp";
  settings.digits = clampDigits(settings.roundMode, els.digits.value);
  syncDigitsBounds();
  els.lineWidth.value = String(settings.lineWidth);
  els.pointSize.value = String(settings.pointSize);
  els.fontSize.value = String(settings.fontSize);
  saveSettings();
}

function showUnitHints(dataset) {
  const { xUnit, yUnit } = effectiveUnits(dataset);
  els.xUnit.placeholder = unitFromLabel(labels.chart.x || (dataset ? dataset.xLabel : "")) || "none";
  els.yUnit.placeholder = unitFromLabel(labels.chart.y) || "none";
  return { xUnit, yUnit };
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
  els.points.disabled = view === "scatter";
  els.smooth.disabled = view === "scatter";
  syncAxisControls();
  showLabels();
}

function xLogAllowed() {
  return view === "line" || view === "scatter";
}

function xRangeAllowed() {
  return view !== "rate";
}

function yLogOn() {
  return settings.yLog;
}

function xLogOn() {
  return settings.xLog && xLogAllowed();
}

function syncAxisControls() {
  const xRange = xRangeAllowed();
  const xLog = xLogAllowed();
  els.xMin.disabled = !xRange;
  els.xMax.disabled = !xRange;
  els.xLog.disabled = !xLog;
  els.yZero.disabled = yLogOn();
}

function resolvedXBounds() {
  if (!xRangeAllowed()) return { min: NaN, max: NaN, error: "" };
  return axisBounds(settings.xMin, settings.xMax, { log: xLogOn() });
}

function resolvedYBounds() {
  if (view === "rate") return axisBounds("", "", { log: yLogOn() });
  return axisBounds(settings.yMin, settings.yMax, { log: yLogOn() });
}

function setAxisNote(text) {
  els.axisNote.textContent = text;
  els.axisNote.hidden = !text;
}

function updateAxisNote(dataset) {
  const parts = [];
  const xBounds = resolvedXBounds();
  const yBounds = resolvedYBounds();
  if (xBounds.error) parts.push(xBounds.error);
  if (yBounds.error && yBounds.error !== xBounds.error) parts.push(yBounds.error);
  if (dataset) {
    let hidden = 0;
    if (view === "rate") {
      const stats = computeStats(dataset);
      hidden = logHiddenCount(
        visibleSeries(dataset).map(() => 1),
        [visibleSeries(dataset).map(({ i }) => stats[i].rate)],
        { yLog: yLogOn() },
      );
    } else {
      const { min, max } = resolvedXBounds();
      const idx = barIndexList(dataset).filter((i) => !usesNumericX(dataset) || inXRange(dataset.x[i], min, max));
      hidden = logHiddenCount(
        idx.map((i) => dataset.x[i]),
        visibleSeries(dataset).map(({ s }) => idx.map((i) => s.values[i])),
        { xLog: xLogOn(), yLog: yLogOn() },
      );
    }
    const msg = logHiddenMessage(hidden);
    if (msg) parts.push(msg);
  }
  setAxisNote(parts.join(" "));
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
  currentCaption = "";
  currentAnalysis = "";
  els.summary.textContent = "";
  els.caption.textContent = "";
  els.analysis.textContent = "";
  setAxisNote("");
}

function chartTheme() {
  const s = getComputedStyle(document.documentElement);
  return {
    ink: s.getPropertyValue("--chart-ink").trim() || "#2c241c",
    grid: s.getPropertyValue("--chart-grid").trim() || "rgba(70, 45, 25, 0.08)",
    font: s.getPropertyValue("--font").trim() || 'ui-rounded, "Segoe UI", system-ui, sans-serif',
  };
}

function applyChartDefaults() {
  const theme = chartTheme();
  window.Chart.defaults.font.family = theme.font;
}

function waitForChart() {
  if (window.Chart) {
    applyChartDefaults();
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      if (window.Chart) {
        applyChartDefaults();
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
      ctx.strokeStyle = isBar ? chartTheme().ink : ds.borderColor;
      ctx.lineWidth = 1.5;
      ctx.lineCap = "round";
      meta.data.forEach((el, i) => {
        const err = ds.errorBars[i];
        const raw = ds.data[i];
        const v = raw !== null && typeof raw === "object" ? raw.y : raw;
        if (!Number.isFinite(err) || !Number.isFinite(v) || err <= 0) return;
        const yLog = yScale.type === "logarithmic";
        if (yLog && v <= 0) return;
        const hi = v + err;
        const lo = v - err;
        const drawHi = !yLog || hi > 0;
        const drawLo = !yLog || lo > 0;
        if (!drawHi && !drawLo) return;
        const half = isBar ? Math.min(6, (el.width || 12) / 3) : 4;
        const mid = yScale.getPixelForValue(v);
        ctx.beginPath();
        if (drawHi) {
          const top = yScale.getPixelForValue(hi);
          ctx.moveTo(el.x, mid);
          ctx.lineTo(el.x, top);
          ctx.moveTo(el.x - half, top);
          ctx.lineTo(el.x + half, top);
        }
        if (drawLo) {
          const bottom = yScale.getPixelForValue(lo);
          ctx.moveTo(el.x, mid);
          ctx.lineTo(el.x, bottom);
          ctx.moveTo(el.x - half, bottom);
          ctx.lineTo(el.x + half, bottom);
        }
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

// Line and scatter views use a numeric x axis when every x-value is a number.
function usesNumericX(dataset) {
  return (view === "line" || view === "scatter") && isNumericAxis(dataset.x);
}

function chartKind(numericX) {
  if (view === "bar" || view === "rate") return "bar";
  return view === "scatter" && numericX ? "scatter" : "line";
}

function chartOptions(dataset, linear) {
  const rate = view === "rate";
  const { xUnit, yUnit } = effectiveUnits(dataset);
  const slot = labelSlot();
  const title = slot.title.trim();
  const xText = slot.x.trim();
  const yText = slot.y.trim();
  const fontSize = settings.fontSize;
  const { ink, grid: gridColor } = chartTheme();
  const yLog = yLogOn();
  const xLog = Boolean(linear) && xLogOn();
  const yBounds = resolvedYBounds();
  const xBounds = linear || view === "bar" ? resolvedXBounds() : { min: NaN, max: NaN, error: "" };
  const yMin = yBounds.min;
  const yMax = yBounds.max;
  const yScale = {
    type: yLog ? "logarithmic" : "linear",
    title: { display: Boolean(yText), text: yText, color: ink, font: { size: fontSize } },
    ticks: { color: ink, font: { size: fontSize }, callback: (v) => roundValue(v) },
    grid: { display: settings.grid, color: gridColor },
    beginAtZero: !yLog && (rate || (settings.startAtZero && !Number.isFinite(yMin))),
  };
  if (Number.isFinite(yMin)) yScale.min = yMin;
  if (Number.isFinite(yMax)) yScale.max = yMax;
  const extent = !rate && !yLog && dataset ? errorExtent(dataset) : null;
  if (extent) {
    if (!Number.isFinite(yMax)) yScale.suggestedMax = extent.max;
    if (!Number.isFinite(yMin)) yScale.suggestedMin = extent.min;
  }

  const xScale = {
    title: { display: Boolean(xText), text: xText, color: ink, font: { size: fontSize } },
    ticks: { color: ink, font: { size: fontSize } },
    grid: { display: settings.grid, color: gridColor },
  };
  if (linear) {
    xScale.type = xLog ? "logarithmic" : "linear";
    xScale.ticks.callback = (v) => formatNumber(v, X_TICK_FORMAT);
    if (Number.isFinite(xBounds.min)) xScale.min = xBounds.min;
    if (Number.isFinite(xBounds.max)) xScale.max = xBounds.max;
  }

  const withUnit = (text, unit) => (unit ? `${text} ${unit}` : text);
  const tooltip = {
    filter: (item) => !item.dataset.isTrend,
    callbacks: {
      label: (item) =>
        rate
          ? `${item.label}: ${withUnit(roundValue(item.parsed.y), yUnit)} per ${xUnit || "unit"}`
          : `${item.dataset.label}: ${withUnit(roundValue(item.parsed.y), yUnit)}`,
    },
  };
  if (linear) {
    tooltip.callbacks.title = (items) => withUnit(formatNumber(items[0].parsed.x, X_TICK_FORMAT), xUnit);
  }

  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 200 },
    plugins: {
      tooltip,
      legend: {
        display: settings.legend !== "off" && !rate,
        position: settings.legend === "off" ? "bottom" : settings.legend,
        labels: {
          boxWidth: 12,
          padding: Math.max(8, fontSize),
          color: ink,
          font: { size: fontSize },
          filter: (item, data) => !data.datasets[item.datasetIndex].isTrend,
        },
      },
      title: {
        display: Boolean(title),
        text: title,
        color: ink,
        font: { size: fontSize + 2, weight: "600" },
        padding: { bottom: 8 },
      },
    },
    scales: { x: xScale, y: yScale },
  };
}

function hexAlpha(hex, alpha) {
  const n = hex.replace("#", "");
  const r = Number.parseInt(n.slice(0, 2), 16);
  const g = Number.parseInt(n.slice(2, 4), 16);
  const b = Number.parseInt(n.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function barIndexList(dataset) {
  if (view !== "bar") return dataset.x.map((_, i) => i);
  const { min, max } = resolvedXBounds();
  return categoryIndices(dataset.x, min, max);
}

function chartLabels(dataset, linear) {
  if (view === "rate") return visibleSeries(dataset).map(({ s }) => s.label);
  if (linear) return undefined;
  return barIndexList(dataset).map((i) => formatNumber(dataset.x[i]));
}

function plottable(x, y) {
  if (!Number.isFinite(y)) return false;
  if (xLogOn() && !(Number.isFinite(x) && x > 0)) return false;
  if (yLogOn() && y <= 0) return false;
  return true;
}

function seriesDatasets(dataset, linear) {
  const visible = visibleSeries(dataset);
  if (view === "rate") {
    const stats = computeStats(dataset);
    const colors = visible.map(({ color }) => color);
    return [
      {
        label: "Rate",
        data: visible.map(({ i }) => {
          const v = stats[i].rate;
          return Number.isFinite(v) && plottable(1, v) ? v : null;
        }),
        backgroundColor: colors,
        borderColor: colors,
        borderWidth: 0,
        borderRadius: 8,
      },
    ];
  }

  const isBar = view === "bar";
  const scatter = view === "scatter";
  const pointRadius = scatter ? Math.max(settings.pointSize, 3) : settings.points ? settings.pointSize : 0;
  // On a numeric axis, points are sorted by x so lines run left to right.
  const order = (isBar ? barIndexList(dataset) : dataset.x.map((_, i) => i)).slice();
  if (linear) order.sort((a, b) => dataset.x[a] - dataset.x[b] || a - b);
  const xb = resolvedXBounds();
  const keep = (values) =>
    order.filter((i) => {
      if (!plottable(dataset.x[i], values[i])) return false;
      if (linear && !inXRange(dataset.x[i], xb.min, xb.max)) return false;
      return true;
    });
  const points = (values) => {
    const idx = keep(values);
    if (linear) return idx.map((i) => ({ x: dataset.x[i], y: values[i] }));
    return order.map((i) => (idx.includes(i) ? values[i] : null));
  };
  const sets = visible.map(({ s, color }) => ({
    label: s.label,
    data: points(s.values),
    errorBars: (() => {
      const err = errorValues(s);
      if (!err) return null;
      if (linear) return keep(s.values).map((i) => err[i]);
      return order.map((i) => (plottable(dataset.x[i], s.values[i]) ? err[i] : null));
    })(),
    showLine: !scatter,
    borderColor: color,
    backgroundColor: isBar ? color : hexAlpha(color, 0.15),
    pointBackgroundColor: color,
    pointBorderColor: color,
    borderWidth: settings.lineWidth,
    borderCapStyle: "round",
    borderJoinStyle: "round",
    borderRadius: isBar ? 8 : 0,
    pointRadius,
    pointHoverRadius: pointRadius > 0 ? Math.max(pointRadius + 2, 4) : 0,
    tension: settings.smooth && !scatter ? 0.35 : 0,
  }));

  if (settings.trend) {
    const stats = computeStats(dataset);
    for (const { i, s, color } of visible) {
      const st = stats[i];
      if (!Number.isFinite(st.slope)) continue;
      const xb = resolvedXBounds();
      const xs = dataset.x.filter((x) => Number.isFinite(x) && (!xLogOn() || x > 0));
      const spanMin = Number.isFinite(xb.min) ? xb.min : Math.min(...xs);
      const spanMax = Number.isFinite(xb.max) ? xb.max : Math.max(...xs);
      const trendData = linear
        ? trendlinePoints(st.slope, st.intercept, spanMin, spanMax, { xLog: xLogOn(), yLog: yLogOn() })
        : points(dataset.x.map((x) => st.slope * x + st.intercept));
      if (!trendData.length) continue;
      sets.push({
        type: "line",
        label: `${s.label} trend`,
        isTrend: true,
        data: trendData,
        borderColor: color,
        backgroundColor: color,
        borderWidth: Math.max(1, settings.lineWidth - 0.5),
        borderCapStyle: "round",
        borderJoinStyle: "round",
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
  updateAxisNote(dataset);
  const linear = usesNumericX(dataset);
  const kind = chartKind(linear);
  const key = `${kind}:${linear}:${xLogOn()}:${yLogOn()}`;
  const data = { labels: chartLabels(dataset, linear), datasets: seriesDatasets(dataset, linear) };
  if (chart && chart.$key !== key) {
    chart.destroy();
    chart = null;
  }
  if (chart) {
    chart.data = data;
    chart.options = chartOptions(dataset, linear);
    chart.update();
    return;
  }
  chart = new window.Chart(els.canvas, {
    type: kind,
    data,
    options: chartOptions(dataset, linear),
    plugins: [errorBarPlugin],
  });
  chart.$key = key;
  chart.$linear = linear;
}

function renderStats(dataset, stats) {
  const showN = dataset.series.some((s) => s.n > 1);
  const units = effectiveUnits(dataset);
  const withUnit = (name) => (units.yUnit ? `${name} (${units.yUnit})` : name);
  const heads = ["Condition"];
  if (showN) heads.push("n");
  heads.push(withUnit("Mean"), withUnit("Min"), withUnit("Max"), withUnit("Range"), `Rate (${rateLabel(units)})`);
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
      roundValue(row.mean),
      roundValue(row.min),
      roundValue(row.max),
      roundValue(row.range),
      roundValue(row.rate),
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

// Everything computed from the data and the label, unit and rounding settings.
function renderDerived(dataset) {
  const stats = computeStats(dataset);
  const opts = showUnitHints(dataset);
  const textOpts = textOptions(dataset);
  currentSummary = summarize(dataset, stats, textOpts);
  currentCaption = figureCaption(labels.chart.y, labels.chart.x);
  currentAnalysis = reportParagraph(dataset, stats, {
    ...textOpts,
    xLabel: labels.chart.x,
    yLabel: labels.chart.y,
  });
  els.summary.textContent = currentSummary;
  els.caption.textContent = currentCaption;
  els.analysis.textContent = currentAnalysis;
  renderStats(dataset, stats);
  updateAxisNote(dataset);
  return opts;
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

  els.errorBars.disabled = !dataset.series.some((s) => s.n > 1);
  renderDerived(dataset);
  renderSeriesOptions(dataset);
  await drawChart(dataset);
}

function refreshChartStyle() {
  if (!chart) return;
  const parsed = analyze(els.data.value);
  if (!parsed.ok) {
    chart.options = chartOptions(null, chart.$linear);
    chart.update();
    return;
  }
  const linear = chart.$linear;
  chart.data = { labels: chartLabels(parsed.dataset, linear), datasets: seriesDatasets(parsed.dataset, linear) };
  chart.options = chartOptions(parsed.dataset, linear);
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

async function copyText(text, button) {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    legacyCopy(text);
  }
  flash(button, "Copy");
}

async function copyTable() {
  const parsed = analyze(els.data.value);
  if (!parsed.ok) return;
  const rows = dataTable(parsed.dataset, textOptions(parsed.dataset).format);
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
    renderDerived(parsed.dataset);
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
  copyText(currentSummary, els.copy);
});
els.copyCaption.addEventListener("click", () => {
  copyText(currentCaption, els.copyCaption);
});
els.copyAnalysis.addEventListener("click", () => {
  copyText(currentAnalysis, els.copyAnalysis);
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
  els.xMin,
  els.xMax,
  els.xLog,
  els.yMin,
  els.yMax,
  els.yZero,
  els.yLog,
  els.grid,
  els.legend,
  els.smooth,
  els.points,
  els.lineWidth,
  els.pointSize,
  els.fontSize,
  els.errorBars,
  els.trend,
  els.xUnit,
  els.yUnit,
  els.roundMode,
  els.digits,
]) {
  const apply = () => {
    readOptionInputs();
    const parsed = analyze(els.data.value);
    if (parsed.ok) {
      applyLabelDefaults(parsed.dataset);
      renderDerived(parsed.dataset);
    } else {
      setAxisNote([resolvedXBounds().error, resolvedYBounds().error].filter(Boolean).join(" "));
    }
    syncAxisControls();
    refreshChartStyle();
  };
  input.addEventListener("change", apply);
  input.addEventListener("input", apply);
}
els.resetChart.addEventListener("click", () => {
  resetChartSettings();
});

const SHARE_HINT =
  "The sheet could not be loaded. Share it as Anyone with the link, or publish it to the web, then try again.";

function setImportStatus(text, isError) {
  els.importStatus.textContent = text;
  els.importStatus.classList.toggle("error", isError);
  els.importStatus.hidden = !text;
}

async function fetchCsv(url) {
  let res;
  try {
    res = await fetch(url, { cache: "no-store", credentials: "omit" });
  } catch {
    throw new Error(navigator.onLine ? SHARE_HINT : "The device is offline.");
  }
  if (!res.ok) {
    throw new Error(
      res.status === 401 || res.status === 403 || res.status === 404
        ? SHARE_HINT
        : `The link returned an error (${res.status}).`,
    );
  }
  const text = await res.text();
  if (/^\s*<(!doctype|html)/i.test(text)) throw new Error(SHARE_HINT);
  if (!text.trim()) throw new Error("The link returned no data.");
  return text;
}

async function importFromLink() {
  const plan = sheetCsvUrls(els.importUrl.value);
  if (!plan.ok) {
    setImportStatus(plan.error, true);
    return;
  }
  els.importBtn.disabled = true;
  setImportStatus("Loading…", false);
  let failure = null;
  for (const url of plan.urls) {
    try {
      const text = await fetchCsv(url);
      els.data.value = text.replace(/\r\n?/g, "\n").replace(/^\uFEFF/, "");
      els.data.dispatchEvent(new Event("input", { bubbles: true }));
      setImportStatus("Loaded.", false);
      failure = null;
      break;
    } catch (err) {
      failure = err;
    }
  }
  if (failure) setImportStatus(failure.message, true);
  els.importBtn.disabled = false;
}

els.importBtn.addEventListener("click", importFromLink);
els.importUrl.addEventListener("keydown", (event) => {
  if (event.key === "Enter") importFromLink();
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

if ("serviceWorker" in navigator && window.isSecureContext) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}
