/** Parse lab tables, compute stats, and write a rule-based results summary. */

export const EXAMPLE = [
  "Time (min)\t5\t10\t15\t20\t25\t30",
  "Dark\t0\t0\t0\t0\t0\t0",
  "Yellow\t1\t6.3\t8.6\t8.6\t9\t10",
  "Red\t1.3\t3.6\t7.7\t8.3\t8.3\t8.3",
  "Green\t0.6\t3.3\t6.6\t7\t7.3\t7.6",
  "Blue\t3\t5\t8\t9\t9.6\t9.6",
].join("\n");

export const FORMAT_EXAMPLES = {
  single: [
    "Time (min)\t5\t10\t15\t20",
    "Dark\t0\t0\t0\t0",
    "Red\t1.3\t3.6\t7.7\t8.3",
    "Blue\t3\t5\t8\t9",
  ].join("\n"),
  trials: [
    "Time (min)\t5\t10\t15",
    "Red T1\t1\t4\t7",
    "Red T2\t2\t5\t8",
    "Red T3\t3\t6\t9",
    "Blue\t0\t2\t4",
  ].join("\n"),
  csv: [
    "Time (min),5,10,15,20",
    "Dark,0,0,0,0",
    "Light Blue,3,5,8,9",
  ].join("\n"),
};

const TINY = 1e-9;
const LEVEL_FRAC = 0.01;
const LEVEL_ABS = 0.05;
const SLOW_FRAC = 0.05;

export function parseNumber(raw) {
  const s = String(raw).trim();
  if (s === "") return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

export function isNumericCell(raw) {
  return Number.isFinite(parseNumber(raw));
}

export const DEFAULT_FORMAT = { mode: "dp", digits: 2 };

/**
 * Round for display. Mode "dp" keeps up to `digits` decimals and drops
 * trailing zeros. Mode "sf" keeps `digits` significant figures.
 */
export function formatNumber(n, format = DEFAULT_FORMAT) {
  if (!Number.isFinite(n)) return "—";
  if (format.mode === "sf") {
    const digits = Math.min(21, Math.max(1, Math.round(format.digits)));
    const v = Number(n.toPrecision(digits));
    return String(Object.is(v, -0) ? 0 : v);
  }
  const digits = Math.min(10, Math.max(0, Math.round(format.digits)));
  const scale = 10 ** digits;
  const abs = Math.round((Math.abs(n) + Number.EPSILON) * scale) / scale;
  const signed = n < 0 ? -abs : abs;
  const v = Object.is(signed, -0) ? 0 : signed;
  const fixed = v.toFixed(digits);
  return digits === 0 ? fixed : fixed.replace(/\.?0+$/, "");
}

/** Unit written in parentheses at the end of a label, or "" when there is none. */
export function unitFromLabel(label) {
  const m = String(label ?? "").match(/\(([^)]+)\)\s*$/);
  return m && m[1].trim() ? m[1].trim() : "";
}

/** True when every x-value is a finite number, so a linear axis can be used. */

/** Parse a blankable numeric field. An empty string is NaN, not 0. */
export function parseBound(raw) {
  const s = String(raw ?? "").trim();
  if (s === "") return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

/**
 * Resolve min and max for an axis. A blank field means auto. When log is on,
 * a bound must be greater than 0. When both are set, min must be less than max.
 * Invalid bounds are dropped and explained in `error`.
 */
export function axisBounds(minRaw, maxRaw, { log = false } = {}) {
  let min = parseBound(minRaw);
  let max = parseBound(maxRaw);
  let error = "";
  if (Number.isFinite(min) && Number.isFinite(max) && min >= max) {
    return { min: NaN, max: NaN, error: "Min must be less than max." };
  }
  if (log && Number.isFinite(min) && min <= 0) {
    error = "Log scale needs a min greater than 0.";
    min = NaN;
  }
  if (log && Number.isFinite(max) && max <= 0) {
    error = error || "Log scale needs a max greater than 0.";
    max = NaN;
  }
  return { min, max, error };
}

export function inXRange(x, min, max) {
  if (Number.isFinite(min) && !(Number.isFinite(x) && x >= min)) return false;
  if (Number.isFinite(max) && !(Number.isFinite(x) && x <= max)) return false;
  return true;
}

/** Indices of x-values that fall inside an optional min and max. */
export function categoryIndices(xs, min, max) {
  return xs.map((_, i) => i).filter((i) => inXRange(xs[i], min, max));
}

/**
 * How many plotted values would be hidden because a log axis cannot show
 * 0 or a negative number. Each point is counted at most once.
 */
export function logHiddenCount(xs, seriesList, { xLog = false, yLog = false } = {}) {
  if (!xLog && !yLog) return 0;
  let n = 0;
  for (const values of seriesList) {
    for (let i = 0; i < values.length; i++) {
      const y = values[i];
      if (!Number.isFinite(y)) continue;
      const x = xs[i];
      if (xLog && !(Number.isFinite(x) && x > 0)) n += 1;
      else if (yLog && y <= 0) n += 1;
    }
  }
  return n;
}

export function logHiddenMessage(count) {
  if (!count) return "";
  return `Log scale hides ${count} value${count === 1 ? "" : "s"} at or below 0.`;
}

/**
 * Sample a linear fit y = slope * x + intercept across [x0, x1] so it can be
 * drawn as a curve on a log axis. Points that a log axis cannot show are skipped.
 */
export function trendlinePoints(slope, intercept, x0, x1, { xLog = false, yLog = false, samples = 48 } = {}) {
  if (![slope, intercept, x0, x1].every(Number.isFinite)) return [];
  let lo = Math.min(x0, x1);
  let hi = Math.max(x0, x1);
  if (xLog) {
    if (hi <= 0) return [];
    if (lo <= 0) lo = hi / 1000;
  }
  if (lo === hi) {
    const y = slope * lo + intercept;
    if (xLog && lo <= 0) return [];
    if (yLog && y <= 0) return [];
    return [{ x: lo, y }];
  }
  const n = Math.max(2, Math.round(samples));
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const x = xLog ? Math.exp(Math.log(lo) + (Math.log(hi) - Math.log(lo)) * t) : lo + (hi - lo) * t;
    if (xLog && x <= 0) continue;
    const y = slope * x + intercept;
    if (yLog && y <= 0) continue;
    pts.push({ x, y });
  }
  return pts;
}

export function isNumericAxis(x) {
  return Array.isArray(x) && x.length > 0 && x.every((v) => typeof v === "number" && Number.isFinite(v));
}

/**
 * Label text without its trailing "(unit)". With lowerFirst, the first letter
 * is lowercased unless the label starts like an acronym, such as "DNA" or "pH".
 */
export function plainLabel(label, lowerFirst = false) {
  let s = String(label ?? "").replace(/\s*\([^)]*\)\s*$/, "").trim();
  if (lowerFirst && s.length > 0 && !/^[A-Z][A-Z0-9]/.test(s)) s = s[0].toLowerCase() + s.slice(1);
  return s;
}

function capitalFirst(s) {
  if (!s || /^[a-z][A-Z]/.test(s)) return s;
  return s[0].toUpperCase() + s.slice(1);
}

/** Figure caption built from the y and x labels. */
export function figureCaption(yLabel, xLabel, number = 1) {
  const y = plainLabel(yLabel);
  const x = plainLabel(xLabel, true);
  let body;
  if (y && x) body = `${y} over ${x} by condition`;
  else if (y) body = `${y} by condition`;
  else if (x) body = `Measured values over ${x} by condition`;
  else body = "Measured values by condition";
  return `Figure ${number}. ${capitalFirst(body)}.`;
}

function gidOf(u) {
  const fromQuery = u.searchParams.get("gid");
  if (fromQuery !== null && /^\d+$/.test(fromQuery)) return fromQuery;
  const fromHash = new URLSearchParams(u.hash.replace(/^#/, "")).get("gid");
  return fromHash !== null && /^\d+$/.test(fromHash) ? fromHash : "";
}

/**
 * CSV URLs to try for a pasted link, in order. A normal Google Sheets link
 * becomes an export URL, with a gviz URL as a fallback. A published link is
 * rewritten to output=csv. Any other http or https link is used as given.
 */
export function sheetCsvUrls(input) {
  const raw = String(input ?? "").trim();
  if (!raw) return { ok: false, error: "Enter a link." };
  let u;
  try {
    u = new URL(raw);
  } catch {
    return { ok: false, error: "Enter a full link that starts with https://." };
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") {
    return { ok: false, error: "Enter a full link that starts with https://." };
  }
  if (u.hostname !== "docs.google.com") return { ok: true, urls: [u.href] };
  const m = u.pathname.match(/^\/spreadsheets\/d\/(e\/)?([^/]+)(\/.*)?$/);
  if (!m) return { ok: true, urls: [u.href] };

  const published = Boolean(m[1]);
  const id = m[2];
  const rest = m[3] || "";
  const gid = gidOf(u);

  if (published || rest.startsWith("/pub")) {
    const out = new URL(`https://docs.google.com/spreadsheets/d/${published ? "e/" : ""}${id}/pub`);
    out.searchParams.set("output", "csv");
    for (const key of ["gid", "single", "range"]) {
      const value = key === "gid" ? gid : u.searchParams.get(key);
      if (value) out.searchParams.set(key, value);
    }
    return { ok: true, urls: [out.href] };
  }

  const suffix = gid ? `&gid=${gid}` : "";
  return {
    ok: true,
    urls: [
      `https://docs.google.com/spreadsheets/d/${id}/export?format=csv${suffix}`,
      `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv${suffix}`,
    ],
  };
}

function detectDelimiter(text) {
  if (text.includes("\t")) return "tab";
  if (text.includes(",")) return "csv";
  return "space";
}

function splitCsvLine(line) {
  const cells = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQuotes) {
      if (c === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cur += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      cells.push(cur.trim());
      cur = "";
    } else {
      cur += c;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function splitLine(line, delimiter) {
  if (delimiter === "tab") return line.split("\t").map((c) => c.trim());
  return splitCsvLine(line);
}

function tokens(line) {
  return line.trim().split(/\s+/).filter(Boolean);
}

function trimTrailingEmpty(cells) {
  const next = cells.slice();
  while (next.length && next[next.length - 1] === "") next.pop();
  return next;
}

/**
 * @param {string} text
 * @returns {{ ok: true, dataset: { xLabel: string, x: number[], series: { label: string, values: number[] }[] }, errors: { line: number, message: string }[] } | { ok: false, errors: { line: number, message: string }[] }}
 */
export function parseData(text) {
  const errors = [];
  if (text == null || String(text).trim() === "") {
    return { ok: false, errors: [{ line: 0, message: "Paste a data table to begin." }] };
  }

  const rawLines = String(text).replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const delimiter = detectDelimiter(String(text));
  const nonempty = [];
  for (let i = 0; i < rawLines.length; i++) {
    if (rawLines[i].trim() !== "") nonempty.push({ line: i + 1, text: rawLines[i] });
  }

  if (nonempty.length === 0) {
    return { ok: false, errors: [{ line: 0, message: "Paste a data table to begin." }] };
  }

  const header = parseHeader(nonempty[0], delimiter, errors);
  if (!header) return { ok: false, errors };

  const series = [];
  for (const row of nonempty.slice(1)) {
    const parsed = parseSeriesRow(row, delimiter, header.x.length, errors);
    if (parsed) series.push(parsed);
  }

  if (series.length === 0) {
    errors.push({ line: 0, message: "No valid condition rows were found." });
    return { ok: false, errors };
  }

  return { ok: true, dataset: { xLabel: header.xLabel, x: header.x, series }, errors };
}

function parseHeader(row, delimiter, errors) {
  let label = "";
  let valueCells;

  if (delimiter === "space") {
    const parts = tokens(row.text);
    let i = 0;
    while (i < parts.length && !isNumericCell(parts[i])) i += 1;
    if (i === 0) {
      valueCells = parts;
    } else {
      label = parts.slice(0, i).join(" ");
      valueCells = parts.slice(i);
    }
  } else {
    const cells = trimTrailingEmpty(splitLine(row.text, delimiter));
    if (cells.length === 0) {
      errors.push({ line: row.line, message: "The first row has no x-values." });
      return null;
    }
    if (!isNumericCell(cells[0])) {
      label = cells[0];
      valueCells = cells.slice(1);
    } else {
      valueCells = cells;
    }
  }

  if (!valueCells || valueCells.length === 0) {
    errors.push({ line: row.line, message: "The first row has no x-values." });
    return null;
  }

  const x = [];
  for (const cell of valueCells) {
    const n = parseNumber(cell);
    if (!Number.isFinite(n)) {
      errors.push({
        line: row.line,
        message: `The first row has a non-numeric x-value: "${cell || "blank"}".`,
      });
      return null;
    }
    x.push(n);
  }
  return { xLabel: label, x };
}

function parseSeriesRow(row, delimiter, expected, errors) {
  let label = "";
  let valueCells;

  if (delimiter === "space") {
    const parts = tokens(row.text);
    let i = 0;
    while (i < parts.length && !isNumericCell(parts[i])) i += 1;
    if (i === 0) {
      errors.push({ line: row.line, message: "This row is missing a condition name." });
      return null;
    }
    label = parts.slice(0, i).join(" ");
    valueCells = parts.slice(i);
  } else {
    const cells = trimTrailingEmpty(splitLine(row.text, delimiter));
    if (cells.length === 0) return null;
    label = cells[0];
    valueCells = cells.slice(1);
    if (!label) {
      errors.push({ line: row.line, message: "This row is missing a condition name." });
      return null;
    }
  }

  if (valueCells.length !== expected) {
    errors.push({
      line: row.line,
      message: `"${label}" has ${valueCells.length} value${valueCells.length === 1 ? "" : "s"}, but the first row has ${expected} x-value${expected === 1 ? "" : "s"}.`,
    });
    return null;
  }

  const values = [];
  for (const cell of valueCells) {
    const n = parseNumber(cell);
    if (!Number.isFinite(n)) {
      errors.push({
        line: row.line,
        message: `"${label}" has a non-numeric value: "${cell || "blank"}".`,
      });
      return null;
    }
    values.push(n);
  }
  return { label, values };
}

export function mean(values) {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/** Sample standard deviation (n - 1). Returns NaN for fewer than 2 values. */
export function sampleSd(values) {
  const n = values.length;
  if (n < 2) return NaN;
  const m = mean(values);
  const ss = values.reduce((a, v) => a + (v - m) * (v - m), 0);
  return Math.sqrt(ss / (n - 1));
}

/** Standard error of the mean: SD divided by the square root of n. */
export function standardError(values) {
  return sampleSd(values) / Math.sqrt(values.length);
}

/**
 * Trial rule: a trailing marker is removed from a condition name when it is
 * set off by a space or one of - _ : , ( and reads T, Trial, Rep, Replicate,
 * or Run followed by a number. "Red T1", "Red - Trial 2", "Red (Rep 3)", and
 * "Red_run4" all become "Red". Identical names (ignoring case) also group.
 * A name that would be stripped to nothing is kept as written.
 */
export function trialBase(label) {
  const base = String(label)
    .replace(/(?:\s+|\s*[-_:,(]\s*)\(?(?:trial|replicate|rep|run|t)\s*#?\d+\)?\s*$/i, "")
    .trim();
  return base || String(label).trim();
}

/**
 * Average repeated rows per x. Rows group by trialBase(label), ignoring case.
 * A condition with one row keeps its original label and values, with n = 1
 * and no sd or se. A condition with 2 or more rows gets values (the means),
 * n, sd, se, and the raw trials.
 */
export function groupTrials(dataset) {
  const groups = new Map();
  for (const s of dataset.series) {
    const base = trialBase(s.label);
    const key = base.toLowerCase();
    if (!groups.has(key)) groups.set(key, { base, rows: [] });
    groups.get(key).rows.push(s);
  }
  const series = [...groups.values()].map(({ base, rows }) => {
    if (rows.length === 1) {
      return { label: rows[0].label, values: rows[0].values, n: 1, sd: null, se: null, trials: [rows[0].values] };
    }
    const columns = dataset.x.map((_, i) => rows.map((r) => r.values[i]));
    return {
      label: base,
      values: columns.map(mean),
      n: rows.length,
      sd: columns.map(sampleSd),
      se: columns.map(standardError),
      trials: rows.map((r) => r.values),
    };
  });
  return { ...dataset, series };
}

/** Parse pasted text and average repeated trials. */
export function analyze(text) {
  const result = parseData(text);
  if (!result.ok) return result;
  return { ...result, dataset: groupTrials(result.dataset) };
}

/** Least-squares line. Returns null when there are fewer than 2 points or no x spread. */
export function linearFit(xs, ys) {
  const n = xs.length;
  if (n < 2 || ys.length !== n) return null;
  const mx = mean(xs);
  const my = mean(ys);
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }
  if (sxx <= TINY) return null;
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  const r2 = syy <= TINY ? NaN : (sxy * sxy) / (sxx * syy);
  return { slope, intercept, r2 };
}

export function formatCoef(n) {
  if (!Number.isFinite(n) || Math.abs(n) < TINY) return "0";
  return String(Number(n.toPrecision(3)));
}

export function formatEquation({ slope, intercept }) {
  const m = formatCoef(slope);
  const b = formatCoef(intercept);
  if (m === "0") return `y = ${b}`;
  const mPart = `y = ${m}x`;
  if (b === "0") return mPart;
  return b.startsWith("-") ? `${mPart} - ${b.slice(1)}` : `${mPart} + ${b}`;
}

export function formatR2(r2) {
  if (!Number.isFinite(r2)) return "—";
  return String(Number(r2.toFixed(3)));
}

export function formatPercent(p) {
  const abs = Math.abs(p);
  if (abs < 0.1) return "less than 0.1%";
  if (abs >= 10) return `${Math.round(p)}%`;
  return `${Number(p.toFixed(1))}%`;
}

function cell(n, format) {
  return Number.isFinite(n) ? formatNumber(n, format) : "";
}

/**
 * Rows of strings for the averaged data, with an SD row after each condition
 * that has trials. Measured values use `format`. The x-values are not rounded.
 */
export function dataTable(dataset, format = DEFAULT_FORMAT) {
  const rows = [[dataset.xLabel || "x", ...dataset.x.map((v) => cell(v, DEFAULT_FORMAT))]];
  for (const s of dataset.series) {
    rows.push([s.label, ...s.values.map((v) => cell(v, format))]);
    if (s.sd) rows.push([`${s.label} SD`, ...s.sd.map((v) => cell(v, format))]);
  }
  return rows;
}

export function toTSV(rows) {
  return rows.map((r) => r.join("\t")).join("\n");
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function toHTML(rows) {
  const style = "border:1px solid #999;padding:2px 6px";
  const body = rows
    .map((r, ri) => {
      const cells = r
        .map((c, ci) => {
          const tag = ri === 0 || ci === 0 ? "th" : "td";
          return `<${tag} style="${style}">${escapeHtml(c)}</${tag}>`;
        })
        .join("");
      return `<tr>${cells}</tr>`;
    })
    .join("");
  return `<table style="border-collapse:collapse">${body}</table>`;
}

export function computeStats(dataset) {
  const { x, series } = dataset;
  const xSpan = x.length >= 2 ? x[x.length - 1] - x[0] : NaN;
  return series.map((s) => {
    const values = s.values;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const sum = values.reduce((a, b) => a + b, 0);
    const mean = sum / values.length;
    const range = max - min;
    const rate =
      Number.isFinite(xSpan) && xSpan !== 0
        ? (values[values.length - 1] - values[0]) / xSpan
        : NaN;
    const fit = linearFit(x, values);
    return {
      label: s.label,
      n: s.n ?? 1,
      mean,
      min,
      max,
      range,
      rate,
      final: values[values.length - 1],
      slope: fit ? fit.slope : NaN,
      intercept: fit ? fit.intercept : NaN,
      r2: fit ? fit.r2 : NaN,
      equation: fit ? formatEquation(fit) : "",
    };
  });
}

function nearlyEqual(a, b) {
  return Math.abs(a - b) <= TINY;
}

function isConstant(values) {
  return values.every((v) => nearlyEqual(v, values[0]));
}

function listNames(names) {
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

/**
 * Tolerance for an interval change that is treated as essentially zero:
 * the smaller of 1% of the condition's range and 0.05, but never zero.
 */
export function levelTolerance(range) {
  if (!(range > 0)) return TINY;
  return Math.min(LEVEL_FRAC * range, LEVEL_ABS);
}

/**
 * Earliest x-value from which every remaining interval change is
 * essentially zero. Returns null when the series is constant or never
 * levels off.
 */
export function levelOffX(dataset, series) {
  const values = series.values;
  const xs = dataset.x;
  if (values.length < 2) return null;
  const range = Math.max(...values) - Math.min(...values);
  if (range <= TINY) return null;
  const thresh = levelTolerance(range);
  for (let i = 0; i <= values.length - 2; i++) {
    let flat = true;
    for (let j = i; j < values.length - 1; j++) {
      if (Math.abs(values[j + 1] - values[j]) > thresh) {
        flat = false;
        break;
      }
    }
    if (flat) return xs[i];
  }
  return null;
}

/**
 * Earliest x-value after which remaining increases are all small relative
 * to the condition's range (at most 5%), but the series is still rising
 * and has not leveled off. Returns null when that does not apply.
 */
export function increaseSlowdown(dataset, series) {
  const values = series.values;
  const xs = dataset.x;
  if (values.length < 3) return null;
  if (isConstant(values)) return null;
  if (levelOffX(dataset, series) != null) return null;
  const range = Math.max(...values) - Math.min(...values);
  const flat = levelTolerance(range);
  const slow = Math.max(SLOW_FRAC * range, flat);
  const last = values[values.length - 1];
  const xLast = xs[xs.length - 1];

  for (let i = 1; i <= values.length - 2; i++) {
    let allSlow = true;
    for (let j = i; j < values.length - 1; j++) {
      if (Math.abs(values[j + 1] - values[j]) > slow) {
        allSlow = false;
        break;
      }
    }
    if (!allSlow) continue;
    if (last - values[i] <= flat) continue;
    let earlierMax = 0;
    for (let j = 0; j < i; j++) {
      earlierMax = Math.max(earlierMax, values[j + 1] - values[j]);
    }
    if (earlierMax <= slow) continue;
    return { after: xs[i], last: xLast };
  }
  return null;
}

function makeFormat(dataset, opts = {}) {
  const format = opts.format || DEFAULT_FORMAT;
  const xUnit = opts.xUnit !== undefined ? opts.xUnit : unitFromLabel(dataset.xLabel);
  const yUnit = opts.yUnit || "";
  const n = (v) => formatNumber(v, format);
  const y = (v) => (yUnit ? `${n(v)} ${yUnit}` : n(v));
  const x = (v) => (xUnit ? `${formatNumber(v)} ${xUnit}` : formatNumber(v));
  const xPair = (a, b) =>
    xUnit ? `${formatNumber(a)} and ${formatNumber(b)} ${xUnit}` : `${formatNumber(a)} and ${formatNumber(b)}`;
  return { n, y, x, xPair, xUnit, yUnit, per: xUnit || "unit" };
}

/**
 * Percent comparisons of final values. Compares the highest condition with the
 * second highest and with the lowest nonzero one. Skipped when the highest is
 * tied or not positive, when a comparison side is tied, and when the other
 * value is zero or negative (no percent is computed against those).
 */
export function comparisonSentences(stats, opts = {}) {
  const rows = stats.filter((s) => Number.isFinite(s.final));
  if (rows.length < 2) return [];
  const f = makeFormat({ xLabel: "" }, opts);
  const hi = Math.max(...rows.map((s) => s.final));
  const top = rows.filter((s) => nearlyEqual(s.final, hi));
  if (top.length !== 1 || hi <= 0) return [];
  const rest = rows.filter((s) => s.final > TINY && !nearlyEqual(s.final, hi));
  if (!rest.length) return [];
  const second = Math.max(...rest.map((s) => s.final));
  const low = Math.min(...rest.map((s) => s.final));
  const secondRows = rest.filter((s) => nearlyEqual(s.final, second));
  const lowRows = rest.filter((s) => nearlyEqual(s.final, low));
  const sentence = (a, b) => {
    const p = ((a.final - b.final) / b.final) * 100;
    return `${a.label}'s final value of ${f.y(a.final)} was ${formatPercent(p)} higher than ${b.label}'s final value of ${f.y(b.final)}.`;
  };
  const out = [];
  if (secondRows.length === 1) out.push(sentence(top[0], secondRows[0]));
  const sameRow = secondRows.length === 1 && lowRows.length === 1 && secondRows[0] === lowRows[0];
  if (lowRows.length === 1 && !sameRow) out.push(sentence(top[0], lowRows[0]));
  return out;
}

function trialSentence(dataset) {
  const multi = dataset.series.filter((s) => (s.n ?? 1) > 1);
  if (!multi.length) return "";
  const n = multi[0].n;
  if (multi.length === dataset.series.length && multi.every((s) => s.n === n)) {
    return `Each value is the mean of ${n} trials.`;
  }
  return `Values for ${listNames(multi.map((s) => s.label))} are means of repeated trials.`;
}

/**
 * Summary sentences grouped by fact. opts: { format, xUnit, yUnit }. Without
 * opts, values use two decimals and the x unit comes from the x label.
 */
export function summaryParts(dataset, stats, opts = {}) {
  const parts = {
    trials: trialSentence(dataset),
    finals: [],
    comparisons: [],
    mean: "",
    rate: "",
    increase: "",
    constant: "",
    leveled: [],
    slowed: [],
  };
  if (!dataset.series.length || !stats.length) return parts;
  const f = makeFormat(dataset, opts);

  const hiF = Math.max(...stats.map((s) => s.final));
  const loF = Math.min(...stats.map((s) => s.final));
  const hiNames = stats.filter((s) => nearlyEqual(s.final, hiF)).map((s) => s.label);
  const loNames = stats.filter((s) => nearlyEqual(s.final, loF)).map((s) => s.label);
  if (nearlyEqual(hiF, loF)) {
    parts.finals.push(
      stats.length === 1
        ? `The final value for ${stats[0].label} was ${f.y(hiF)}.`
        : `All conditions had the same final value, ${f.y(hiF)}.`,
    );
  } else {
    parts.finals.push(
      `${listNames(hiNames)} had the highest final value, at ${f.y(hiF)}.`,
      `${listNames(loNames)} had the lowest final value, at ${f.y(loF)}.`,
    );
    parts.comparisons = comparisonSentences(stats, opts);
  }

  const hiMean = Math.max(...stats.map((s) => s.mean));
  const hiMeanNames = stats.filter((s) => nearlyEqual(s.mean, hiMean)).map((s) => s.label);
  parts.mean = `${listNames(hiMeanNames)} had the highest mean, at ${f.y(hiMean)}.`;

  const rateRows = stats.filter((s) => Number.isFinite(s.rate));
  if (rateRows.length) {
    const hiRate = Math.max(...rateRows.map((s) => s.rate));
    const hiRateNames = rateRows.filter((s) => nearlyEqual(s.rate, hiRate)).map((s) => s.label);
    parts.rate = `${listNames(hiRateNames)} had the fastest overall rate of change, at ${f.y(hiRate)} per ${f.per}.`;
  }

  const increases = [];
  for (const s of dataset.series) {
    for (let i = 0; i < s.values.length - 1; i++) {
      const delta = s.values[i + 1] - s.values[i];
      if (delta > TINY) {
        increases.push({ label: s.label, delta, x0: dataset.x[i], x1: dataset.x[i + 1] });
      }
    }
  }
  if (dataset.series.every((s) => s.values.length < 2)) {
    // no intervals to compare
  } else if (increases.length === 0) {
    if (dataset.series.some((s) => !isConstant(s.values))) {
      parts.increase = "No condition increased between consecutive points.";
    }
  } else {
    const bestDelta = Math.max(...increases.map((d) => d.delta));
    const winners = increases.filter((d) => nearlyEqual(d.delta, bestDelta));
    if (winners.length === 1) {
      const w = winners[0];
      parts.increase = `${w.label} had the fastest single-interval increase, rising by ${f.y(w.delta)} between ${f.xPair(w.x0, w.x1)}.`;
    } else {
      const items = winners.map((w) => `${w.label} between ${f.xPair(w.x0, w.x1)}`);
      parts.increase = `The fastest single-interval increase was ${f.y(bestDelta)}, for ${listNames(items)}.`;
    }
  }

  const constants = dataset.series.filter((s) => isConstant(s.values)).map((s) => s.label);
  if (constants.length) parts.constant = `${listNames(constants)} stayed constant.`;

  const byX = [];
  for (const s of dataset.series) {
    if (isConstant(s.values)) continue;
    const at = levelOffX(dataset, s);
    if (at == null) continue;
    const existing = byX.find((g) => nearlyEqual(g.at, at));
    if (existing) existing.names.push(s.label);
    else byX.push({ at, names: [s.label] });
  }
  for (const group of byX) parts.leveled.push(`${listNames(group.names)} leveled off at ${f.x(group.at)}.`);

  const bySlow = [];
  for (const s of dataset.series) {
    const point = increaseSlowdown(dataset, s);
    if (!point) continue;
    const existing = bySlow.find((g) => nearlyEqual(g.after, point.after) && nearlyEqual(g.last, point.last));
    if (existing) existing.names.push(s.label);
    else bySlow.push({ after: point.after, last: point.last, names: [s.label] });
  }
  for (const group of bySlow) {
    const after = f.x(group.after);
    const last = f.x(group.last);
    parts.slowed.push(
      group.names.length === 1
        ? `${group.names[0]}'s increase slowed after ${after} but was still rising at ${last}.`
        : `${listNames(group.names)} had increases that slowed after ${after} but were still rising at ${last}.`,
    );
  }
  return parts;
}

export function summarize(dataset, stats, opts = {}) {
  const p = summaryParts(dataset, stats, opts);
  return [p.trials, ...p.finals, ...p.comparisons, p.mean, p.rate, p.increase, p.constant, ...p.leveled, ...p.slowed]
    .filter(Boolean)
    .join(" ");
}

/**
 * Short Data and Analysis paragraph. opts adds xLabel and yLabel to the
 * summary options. It reuses the summary sentences for finals, the first
 * percent comparison, the rate, constant conditions, and leveling off.
 */
export function reportParagraph(dataset, stats, opts = {}) {
  if (!dataset.series.length || !stats.length) return "";
  const f = makeFormat(dataset, opts);
  const p = summaryParts(dataset, stats, opts);
  const y = plainLabel(opts.yLabel, true);
  const x = plainLabel(opts.xLabel, true);
  const names = listNames(dataset.series.map((s) => s.label));
  const m = dataset.x.length;
  const where =
    m === 1
      ? ` at ${f.x(dataset.x[0])}`
      : ` at ${m} ${x ? `values of ${x}` : "x-values"}, between ${f.xPair(Math.min(...dataset.x), Math.max(...dataset.x))}`;
  const intro = `Measurements${y ? ` of ${y}` : ""} were recorded for ${names}${where}.`;
  return [intro, p.trials, ...p.finals, p.comparisons[0], p.rate, p.constant, ...p.leveled, ...p.slowed]
    .filter(Boolean)
    .join(" ");
}
