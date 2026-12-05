import { EXAMPLE, parseData, computeStats, summarize, formatNumber, rateUnit } from "./src/lab.mjs";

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
const STORAGE_KEY = "lab-helper-chart-v1";

function colorFor(name, index) {
  const lower = name.trim().toLowerCase();
  if (NAMED_COLORS[lower]) return NAMED_COLORS[lower];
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
  };
}

function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function loadSettings() {
  const settings = defaultSettings();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return settings;
    const saved = JSON.parse(raw);
    if (saved && typeof saved.colors === "object" && saved.colors) {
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
    settings.lineWidth = clampInt(saved.lineWidth, 1, 8, 2);
    settings.pointSize = clampInt(saved.pointSize, 0, 16, 3);
    settings.fontSize = clampInt(saved.fontSize, 8, 24, 12);
  } catch {
    return defaultSettings();
  }
  return settings;
}

function saveSettings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage may be blocked; keep using in-memory settings.
  }
}

const els = {
  data: document.getElementById("data"),
  errors: document.getElementById("errors"),
  title: document.getElementById("title"),
  xlabel: document.getElementById("xlabel"),
  ylabel: document.getElementById("ylabel"),
  typeLine: document.getElementById("type-line"),
  typeBar: document.getElementById("type-bar"),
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
  resetChart: document.getElementById("reset-chart"),
  statsBody: document.querySelector("#stats tbody"),
  rateHead: document.getElementById("rate-head"),
  summary: document.getElementById("summary"),
  copy: document.getElementById("copy"),
};

let chart = null;
let chartType = "line";
let xLabelTouched = false;
let currentSummary = "";
let lastSeriesKey = "";
let settings = loadSettings();

function seriesColor(name, index) {
  return settings.colors[name] || colorFor(name, index);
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

function setChartType(type) {
  chartType = type;
  els.typeLine.setAttribute("aria-pressed", String(type === "line"));
  els.typeBar.setAttribute("aria-pressed", String(type === "bar"));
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
  els.statsBody.replaceChildren();
  els.rateHead.textContent = "Rate";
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

function chartOptions() {
  const title = els.title.value.trim();
  const fontSize = settings.fontSize;
  const gridColor = "rgba(17, 17, 17, 0.08)";
  const yMin = parseBound(settings.yMin);
  const yMax = parseBound(settings.yMax);
  const boundsOk = !(Number.isFinite(yMin) && Number.isFinite(yMax) && yMin >= yMax);
  const yScale = {
    title: {
      display: Boolean(els.ylabel.value.trim()),
      text: els.ylabel.value.trim(),
      color: "#111",
      font: { size: fontSize },
    },
    ticks: { color: "#111", font: { size: fontSize } },
    grid: { display: settings.grid, color: gridColor },
    beginAtZero: settings.startAtZero && !Number.isFinite(yMin),
  };
  if (boundsOk && Number.isFinite(yMin)) yScale.min = yMin;
  if (boundsOk && Number.isFinite(yMax)) yScale.max = yMax;

  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 200 },
    plugins: {
      legend: {
        display: settings.legend !== "off",
        position: settings.legend === "off" ? "bottom" : settings.legend,
        labels: { boxWidth: 12, padding: Math.max(8, fontSize), color: "#111", font: { size: fontSize } },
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
        title: {
          display: Boolean(els.xlabel.value.trim()),
          text: els.xlabel.value.trim(),
          color: "#111",
          font: { size: fontSize },
        },
        ticks: { color: "#111", font: { size: fontSize } },
        grid: { display: settings.grid, color: gridColor },
      },
      y: yScale,
    },
  };
}

function seriesDatasets(dataset) {
  const pointRadius = settings.points ? settings.pointSize : 0;
  return dataset.series
    .map((s, i) => ({ s, i, color: seriesColor(s.label, i) }))
    .filter(({ s }) => !settings.hidden.includes(s.label))
    .map(({ s, color }) => ({
      label: s.label,
      data: s.values,
      borderColor: color,
      backgroundColor: chartType === "bar" ? color : hexAlpha(color, 0.15),
      pointBackgroundColor: color,
      pointBorderColor: color,
      borderWidth: settings.lineWidth,
      pointRadius,
      pointHoverRadius: settings.points ? Math.max(pointRadius + 2, 4) : 0,
      tension: settings.smooth ? 0.35 : 0,
    }));
}

function hexAlpha(hex, alpha) {
  const n = hex.replace("#", "");
  const r = Number.parseInt(n.slice(0, 2), 16);
  const g = Number.parseInt(n.slice(2, 4), 16);
  const b = Number.parseInt(n.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

async function drawChart(dataset) {
  await waitForChart();
  const data = {
    labels: dataset.x.map((x) => formatNumber(x)),
    datasets: seriesDatasets(dataset),
  };
  if (chart && chart.config.type !== chartType) {
    chart.destroy();
    chart = null;
  }
  if (chart) {
    chart.data = data;
    chart.options = chartOptions();
    chart.update();
    return;
  }
  chart = new window.Chart(els.canvas, {
    type: chartType,
    data,
    options: chartOptions(),
  });
}

function renderStats(stats, unit) {
  els.rateHead.textContent = unit ? `Rate (/${unit})` : "Rate";
  els.statsBody.replaceChildren();
  for (const row of stats) {
    const tr = document.createElement("tr");
    const cells = [
      row.label,
      formatNumber(row.mean),
      formatNumber(row.min),
      formatNumber(row.max),
      formatNumber(row.range),
      formatNumber(row.rate),
    ];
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
  const result = parseData(els.data.value);
  renderErrors(result.ok ? result.errors : result.errors);

  if (!result.ok) {
    clearResults();
    return;
  }

  if (!xLabelTouched) els.xlabel.value = result.dataset.xLabel;

  const stats = computeStats(result.dataset);
  currentSummary = summarize(result.dataset, stats);
  els.summary.textContent = currentSummary;
  renderStats(stats, rateUnit(els.xlabel.value || result.dataset.xLabel));
  renderSeriesOptions(result.dataset);
  await drawChart(result.dataset);
}

function refreshChartStyle() {
  if (!chart) return;
  const parsed = parseData(els.data.value);
  if (!parsed.ok) {
    chart.options = chartOptions();
    chart.update();
    return;
  }
  chart.data.datasets = seriesDatasets(parsed.dataset);
  chart.options = chartOptions();
  chart.update();
}

function resetChartSettings() {
  settings = defaultSettings();
  lastSeriesKey = "";
  fillOptionInputs();
  saveSettings();
  const parsed = parseData(els.data.value);
  if (parsed.ok) {
    renderSeriesOptions(parsed.dataset);
    refreshChartStyle();
  }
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
  a.download = "lab-graph.png";
  a.click();
}

async function copySummary() {
  if (!currentSummary) return;
  try {
    await navigator.clipboard.writeText(currentSummary);
  } catch {
    const scratch = document.createElement("textarea");
    scratch.value = currentSummary;
    scratch.setAttribute("readonly", "");
    scratch.style.position = "fixed";
    scratch.style.left = "-9999px";
    document.body.append(scratch);
    scratch.select();
    document.execCommand("copy");
    scratch.remove();
  }
  els.copy.textContent = "Copied";
  window.setTimeout(() => {
    els.copy.textContent = "Copy";
  }, 1500);
}

els.data.addEventListener("input", () => {
  refresh();
});
els.title.addEventListener("input", refreshChartStyle);
els.xlabel.addEventListener("input", () => {
  xLabelTouched = true;
  const parsed = parseData(els.data.value);
  if (parsed.ok) {
    const stats = computeStats(parsed.dataset);
    renderStats(stats, rateUnit(els.xlabel.value || parsed.dataset.xLabel));
  }
  refreshChartStyle();
});
els.ylabel.addEventListener("input", refreshChartStyle);
els.typeLine.addEventListener("click", async () => {
  setChartType("line");
  const parsed = parseData(els.data.value);
  if (parsed.ok) await drawChart(parsed.dataset);
  else refreshChartStyle();
});
els.typeBar.addEventListener("click", async () => {
  setChartType("bar");
  const parsed = parseData(els.data.value);
  if (parsed.ok) await drawChart(parsed.dataset);
  else refreshChartStyle();
});
els.download.addEventListener("click", () => {
  downloadPng();
});
els.copy.addEventListener("click", () => {
  copySummary();
});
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
]) {
  input.addEventListener("change", () => {
    readOptionInputs();
    refreshChartStyle();
  });
  input.addEventListener("input", () => {
    readOptionInputs();
    refreshChartStyle();
  });
}
els.resetChart.addEventListener("click", () => {
  resetChartSettings();
});

fillOptionInputs();
els.data.value = EXAMPLE;
refresh();
