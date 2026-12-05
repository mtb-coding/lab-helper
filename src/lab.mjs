/** Parse lab tables, compute stats, and write a rule-based results summary. */

export const EXAMPLE = [
  "Time (min)\t5\t10\t15\t20\t25\t30",
  "Dark\t0\t0\t0\t0\t0\t0",
  "Yellow\t1\t6.3\t8.6\t8.6\t9\t10",
  "Red\t1.3\t3.6\t7.7\t8.3\t8.3\t8.3",
  "Green\t0.6\t3.3\t6.6\t7\t7.3\t7.6",
  "Blue\t3\t5\t8\t9\t9.6\t9.6",
].join("\n");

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

export function formatNumber(n) {
  if (!Number.isFinite(n)) return "—";
  const abs = Math.round((Math.abs(n) + Number.EPSILON) * 100) / 100;
  const signed = n < 0 ? -abs : abs;
  const v = Object.is(signed, -0) ? 0 : signed;
  return v.toFixed(2).replace(/\.?0+$/, "");
}

export function rateUnit(xLabel) {
  if (!xLabel) return "unit";
  const m = String(xLabel).match(/\(([^)]+)\)\s*$/);
  if (m && m[1].trim()) return m[1].trim();
  return "unit";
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
  const seen = new Set();
  for (const row of nonempty.slice(1)) {
    const parsed = parseSeriesRow(row, delimiter, header.x.length, errors);
    if (!parsed) continue;
    const key = parsed.label.toLowerCase();
    if (seen.has(key)) {
      errors.push({ line: row.line, message: `Duplicate condition name "${parsed.label}".` });
      continue;
    }
    seen.add(key);
    series.push(parsed);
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
    return {
      label: s.label,
      mean,
      min,
      max,
      range,
      rate,
      final: values[values.length - 1],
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

export function summarize(dataset, stats) {
  if (!dataset.series.length || !stats.length) return "";
  const unit = rateUnit(dataset.xLabel);
  const sentences = [];

  const hiF = Math.max(...stats.map((s) => s.final));
  const loF = Math.min(...stats.map((s) => s.final));
  const hiNames = stats.filter((s) => nearlyEqual(s.final, hiF)).map((s) => s.label);
  const loNames = stats.filter((s) => nearlyEqual(s.final, loF)).map((s) => s.label);

  if (nearlyEqual(hiF, loF)) {
    if (stats.length === 1) {
      sentences.push(`The final value for ${stats[0].label} was ${formatNumber(hiF)}.`);
    } else {
      sentences.push(`All conditions had the same final value, ${formatNumber(hiF)}.`);
    }
  } else {
    sentences.push(
      `${listNames(hiNames)} had the highest final value, at ${formatNumber(hiF)}.`,
    );
    sentences.push(
      `${listNames(loNames)} had the lowest final value, at ${formatNumber(loF)}.`,
    );
  }

  const hiMean = Math.max(...stats.map((s) => s.mean));
  const hiMeanNames = stats.filter((s) => nearlyEqual(s.mean, hiMean)).map((s) => s.label);
  sentences.push(
    `${listNames(hiMeanNames)} had the highest mean, at ${formatNumber(hiMean)}.`,
  );

  const rateRows = stats.filter((s) => Number.isFinite(s.rate));
  if (rateRows.length) {
    const hiRate = Math.max(...rateRows.map((s) => s.rate));
    const hiRateNames = rateRows.filter((s) => nearlyEqual(s.rate, hiRate)).map((s) => s.label);
    sentences.push(
      `${listNames(hiRateNames)} had the fastest overall rate of change, at ${formatNumber(hiRate)} per ${unit}.`,
    );
  }

  const increases = [];
  for (const s of dataset.series) {
    for (let i = 0; i < s.values.length - 1; i++) {
      const delta = s.values[i + 1] - s.values[i];
      if (delta > TINY) {
        increases.push({
          label: s.label,
          delta,
          x0: dataset.x[i],
          x1: dataset.x[i + 1],
        });
      }
    }
  }
  if (dataset.series.every((s) => s.values.length < 2)) {
    // no intervals to compare
  } else if (increases.length === 0) {
    if (dataset.series.some((s) => !isConstant(s.values))) {
      sentences.push("No condition increased between consecutive points.");
    }
  } else {
    const bestDelta = Math.max(...increases.map((d) => d.delta));
    const winners = increases.filter((d) => nearlyEqual(d.delta, bestDelta));
    if (winners.length === 1) {
      const w = winners[0];
      sentences.push(
        `${w.label} had the fastest single-interval increase, rising by ${formatNumber(w.delta)} between ${formatNumber(w.x0)} and ${formatNumber(w.x1)}.`,
      );
    } else {
      const parts = winners.map(
        (w) => `${w.label} between ${formatNumber(w.x0)} and ${formatNumber(w.x1)}`,
      );
      let listed;
      if (parts.length === 1) listed = parts[0];
      else if (parts.length === 2) listed = `${parts[0]} and ${parts[1]}`;
      else listed = `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;
      sentences.push(
        `The fastest single-interval increase was ${formatNumber(bestDelta)}, for ${listed}.`,
      );
    }
  }

  const constants = dataset.series.filter((s) => isConstant(s.values)).map((s) => s.label);
  if (constants.length) {
    sentences.push(`${listNames(constants)} stayed constant.`);
  }

  const leveled = [];
  for (const s of dataset.series) {
    if (isConstant(s.values)) continue;
    const at = levelOffX(dataset, s);
    if (at != null) leveled.push({ label: s.label, at });
  }
  const byX = [];
  for (const item of leveled) {
    const existing = byX.find((g) => nearlyEqual(g.at, item.at));
    if (existing) existing.names.push(item.label);
    else byX.push({ at: item.at, names: [item.label] });
  }
  for (const group of byX) {
    sentences.push(
      `${listNames(group.names)} leveled off at ${formatNumber(group.at)}.`,
    );
  }

  const slowed = [];
  for (const s of dataset.series) {
    const point = increaseSlowdown(dataset, s);
    if (point) slowed.push({ label: s.label, ...point });
  }
  const bySlow = [];
  for (const item of slowed) {
    const existing = bySlow.find(
      (g) => nearlyEqual(g.after, item.after) && nearlyEqual(g.last, item.last),
    );
    if (existing) existing.names.push(item.label);
    else bySlow.push({ after: item.after, last: item.last, names: [item.label] });
  }
  for (const group of bySlow) {
    const after = formatNumber(group.after);
    const last = formatNumber(group.last);
    if (group.names.length === 1) {
      sentences.push(
        `${group.names[0]}'s increase slowed after ${after} but was still rising at ${last}.`,
      );
    } else {
      sentences.push(
        `${listNames(group.names)} had increases that slowed after ${after} but were still rising at ${last}.`,
      );
    }
  }

  return sentences.join(" ");
}
