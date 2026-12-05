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

function colorFor(name, index) {
  const lower = name.trim().toLowerCase();
  if (NAMED_COLORS[lower]) return NAMED_COLORS[lower];
  for (const key of COLOR_KEYS) {
    if (new RegExp(`\\b${key}\\b`, "i").test(name)) return NAMED_COLORS[key];
  }
  return FALLBACK_COLORS[index % FALLBACK_COLORS.length];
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
  statsBody: document.querySelector("#stats tbody"),
  rateHead: document.getElementById("rate-head"),
  summary: document.getElementById("summary"),
  copy: document.getElementById("copy"),
  copyLabel: document.getElementById("copy-label"),
};

let chart = null;
let chartType = "line";
let xLabelTouched = false;
let currentSummary = "";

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
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 200 },
    plugins: {
      legend: {
        position: "bottom",
        labels: { boxWidth: 12, padding: 16, color: "#1c1b19" },
      },
      title: {
        display: Boolean(title),
        text: title,
        color: "#1c1b19",
        font: { size: 16, weight: "600" },
        padding: { bottom: 8 },
      },
    },
    scales: {
      x: {
        title: {
          display: Boolean(els.xlabel.value.trim()),
          text: els.xlabel.value.trim(),
          color: "#1c1b19",
        },
        ticks: { color: "#1c1b19" },
        grid: { color: "rgba(28, 27, 25, 0.08)" },
      },
      y: {
        title: {
          display: Boolean(els.ylabel.value.trim()),
          text: els.ylabel.value.trim(),
          color: "#1c1b19",
        },
        ticks: { color: "#1c1b19" },
        grid: { color: "rgba(28, 27, 25, 0.08)" },
        beginAtZero: false,
      },
    },
  };
}

function seriesDatasets(dataset) {
  return dataset.series.map((s, i) => {
    const color = colorFor(s.label, i);
    return {
      label: s.label,
      data: s.values,
      borderColor: color,
      backgroundColor: chartType === "bar" ? color : hexAlpha(color, 0.15),
      pointBackgroundColor: color,
      pointBorderColor: color,
      borderWidth: 2,
      pointRadius: 3,
      pointHoverRadius: 5,
      tension: 0.15,
    };
  });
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
  els.copyLabel.hidden = false;
  window.setTimeout(() => {
    els.copyLabel.hidden = true;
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

els.data.value = EXAMPLE;
refresh();
