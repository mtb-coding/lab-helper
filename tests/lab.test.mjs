import assert from "node:assert/strict";
import test from "node:test";
import {
  EXAMPLE,
  FORMAT_EXAMPLES,
  parseData,
  computeStats,
  summarize,
  formatNumber,
  levelOffX,
  levelTolerance,
  increaseSlowdown,
  mean,
  sampleSd,
  standardError,
  trialBase,
  groupTrials,
  analyze,
  linearFit,
  formatEquation,
  formatR2,
  formatPercent,
  comparisonSentences,
  dataTable,
  toTSV,
  toHTML,
  DEFAULT_FORMAT,
  unitFromLabel,
  isNumericAxis,
  plainLabel,
  figureCaption,
  sheetCsvUrls,
  summaryParts,
  reportParagraph,
  parseBound,
  axisBounds,
  inXRange,
  categoryIndices,
  logHiddenCount,
  logHiddenMessage,
  trendlinePoints,
} from "../src/lab.mjs";

const expectedX = [5, 10, 15, 20, 25, 30];
const expectedSeries = [
  { label: "Dark", values: [0, 0, 0, 0, 0, 0] },
  { label: "Yellow", values: [1, 6.3, 8.6, 8.6, 9, 10] },
  { label: "Red", values: [1.3, 3.6, 7.7, 8.3, 8.3, 8.3] },
  { label: "Green", values: [0.6, 3.3, 6.6, 7, 7.3, 7.6] },
  { label: "Blue", values: [3, 5, 8, 9, 9.6, 9.6] },
];

function assertExampleDataset(dataset) {
  assert.equal(dataset.xLabel, "Time (min)");
  assert.deepEqual(dataset.x, expectedX);
  assert.deepEqual(dataset.series, expectedSeries);
}

test("parses the example as tab-separated text", () => {
  const result = parseData(EXAMPLE);
  assert.equal(result.ok, true);
  assert.deepEqual(result.errors, []);
  assertExampleDataset(result.dataset);
});

test("parses the example as CSV", () => {
  const csv = [
    "Time (min),5,10,15,20,25,30",
    "Dark,0,0,0,0,0,0",
    "Yellow,1,6.3,8.6,8.6,9,10",
    "Red,1.3,3.6,7.7,8.3,8.3,8.3",
    "Green,0.6,3.3,6.6,7,7.3,7.6",
    "Blue,3,5,8,9,9.6,9.6",
  ].join("\n");
  const result = parseData(csv);
  assert.equal(result.ok, true);
  assert.deepEqual(result.errors, []);
  assertExampleDataset(result.dataset);
});

test("parses quoted CSV headers and tolerates extra spaces", () => {
  const csv = '"Time (min)", 5, 10, 15, 20, 25, 30\n"Light Blue", 1, 2, 3, 4, 5, 6';
  const result = parseData(csv);
  assert.equal(result.ok, true);
  assert.equal(result.dataset.xLabel, "Time (min)");
  assert.equal(result.dataset.series[0].label, "Light Blue");
  assert.deepEqual(result.dataset.series[0].values, [1, 2, 3, 4, 5, 6]);
});

test("parses space-separated rows, including multiple spaces and a labeled header", () => {
  const text = [
    "Time (min)   5  10  15  20  25  30",
    "Dark  0  0  0  0  0  0",
    "Yellow  1  6.3  8.6  8.6  9  10",
    "Red  1.3  3.6  7.7  8.3  8.3  8.3",
    "Green  0.6  3.3  6.6  7  7.3  7.6",
    "Blue  3  5  8  9  9.6  9.6",
  ].join("\n");
  const result = parseData(text);
  assert.equal(result.ok, true);
  assert.deepEqual(result.errors, []);
  assertExampleDataset(result.dataset);
});

test("parses a header with no leading label", () => {
  const result = parseData("5,10,15\nA,1,2,3");
  assert.equal(result.ok, true);
  assert.equal(result.dataset.xLabel, "");
  assert.deepEqual(result.dataset.x, [5, 10, 15]);
});

test("skips blank lines and reports bad rows without dropping valid ones", () => {
  const text = [
    "Time (min)\t5\t10\t15",
    "",
    "Good\t1\t2\t3",
    "Bad\t1\t2",
    "Also\t1\tx\t3",
    "\t1\t2\t3",
  ].join("\n");
  const result = parseData(text);
  assert.equal(result.ok, true);
  assert.deepEqual(
    result.dataset.series.map((s) => s.label),
    ["Good"],
  );
  assert.equal(result.errors.length, 3);
  assert.match(result.errors[0].message, /2 values, but the first row has 3 x-values/);
  assert.equal(result.errors[0].line, 4);
  assert.match(result.errors[1].message, /non-numeric value: "x"/);
  assert.equal(result.errors[1].line, 5);
  assert.match(result.errors[2].message, /missing a condition name/);
});

test("rejects an empty paste and a non-numeric header", () => {
  const empty = parseData("   \n  ");
  assert.equal(empty.ok, false);
  assert.match(empty.errors[0].message, /Paste a data table/);

  const badHeader = parseData("Time (min)\ta\t10\nDark\t0\t0");
  assert.equal(badHeader.ok, false);
  assert.match(badHeader.errors[0].message, /non-numeric x-value: "a"/);
});

test("computes stats on the example data", () => {
  const { dataset } = parseData(EXAMPLE);
  const stats = computeStats(dataset);
  const byLabel = Object.fromEntries(stats.map((s) => [s.label, s]));

  function closeTo(actual, expected) {
    assert.ok(
      Math.abs(actual - expected) < 1e-12,
      `${actual} is not close to ${expected}`,
    );
  }

  closeTo(byLabel.Dark.mean, 0);
  closeTo(byLabel.Dark.min, 0);
  closeTo(byLabel.Dark.max, 0);
  closeTo(byLabel.Dark.range, 0);
  closeTo(byLabel.Dark.rate, 0);

  closeTo(byLabel.Yellow.mean, 43.5 / 6);
  closeTo(byLabel.Yellow.min, 1);
  closeTo(byLabel.Yellow.max, 10);
  closeTo(byLabel.Yellow.range, 9);
  closeTo(byLabel.Yellow.rate, 9 / 25);

  closeTo(byLabel.Red.mean, 37.5 / 6);
  closeTo(byLabel.Red.min, 1.3);
  closeTo(byLabel.Red.max, 8.3);
  closeTo(byLabel.Red.range, 7);
  closeTo(byLabel.Red.rate, 7 / 25);

  closeTo(byLabel.Green.mean, 32.4 / 6);
  closeTo(byLabel.Green.min, 0.6);
  closeTo(byLabel.Green.max, 7.6);
  closeTo(byLabel.Green.range, 7);
  closeTo(byLabel.Green.rate, 7 / 25);

  closeTo(byLabel.Blue.mean, 44.2 / 6);
  closeTo(byLabel.Blue.min, 3);
  closeTo(byLabel.Blue.max, 9.6);
  closeTo(byLabel.Blue.range, 6.6);
  closeTo(byLabel.Blue.rate, 6.6 / 25);

  assert.equal(formatNumber(byLabel.Blue.mean), "7.37");
  assert.equal(formatNumber(byLabel.Yellow.rate), "0.36");
  assert.equal(formatNumber(byLabel.Blue.rate), "0.26");
  assert.equal(formatNumber(0), "0");
});

test("rate is omitted when there is no x span", () => {
  const { dataset } = parseData("x,5\nA,3");
  const [row] = computeStats(dataset);
  assert.equal(Number.isFinite(row.rate), false);
  assert.equal(formatNumber(row.rate), "—");
});

test("summary sentences for the example cover each required claim", () => {
  const { dataset } = parseData(EXAMPLE);
  const stats = computeStats(dataset);
  const text = summarize(dataset, stats);

  assert.equal(
    text,
    "Yellow had the highest final value, at 10. Dark had the lowest final value, at 0. Yellow's final value of 10 was 4.2% higher than Blue's final value of 9.6. Yellow's final value of 10 was 32% higher than Green's final value of 7.6. Blue had the highest mean, at 7.37. Yellow had the fastest overall rate of change, at 0.36 per min. Yellow had the fastest single-interval increase, rising by 5.3 between 5 and 10 min. Dark stayed constant. Red leveled off at 20 min. Blue leveled off at 25 min. Green's increase slowed after 20 min but was still rising at 30 min.",
  );

  const byLabel = Object.fromEntries(dataset.series.map((s) => [s.label, s]));
  assert.equal(levelOffX(dataset, byLabel.Yellow), null);
  assert.equal(levelOffX(dataset, byLabel.Red), 20);
  assert.equal(levelOffX(dataset, byLabel.Green), null);
  assert.equal(levelOffX(dataset, byLabel.Blue), 25);
  assert.equal(levelOffX(dataset, byLabel.Dark), null);
  assert.equal(increaseSlowdown(dataset, byLabel.Green).after, 20);
  assert.equal(increaseSlowdown(dataset, byLabel.Green).last, 30);
  assert.equal(increaseSlowdown(dataset, byLabel.Yellow), null);
  assert.equal(increaseSlowdown(dataset, byLabel.Red), null);
  assert.equal(increaseSlowdown(dataset, byLabel.Blue), null);
});

test("level-off treats only essentially zero remaining change as flat", () => {
  // 1% of a range of 7 is 0.07, and min(0.07, 0.05) is 0.05.
  assert.equal(levelTolerance(7), 0.05);
  assert.equal(levelTolerance(2), 0.02);

  // A 0.04 suffix is within 0.05 and counts as leveled off.
  const almostFlat = parseData("x,1,2,3,4\nA,0,10,10.04,10.04");
  assert.equal(almostFlat.ok, true);
  assert.equal(levelOffX(almostFlat.dataset, almostFlat.dataset.series[0]), 2);

  // A 0.06 suffix is above 0.05, so it has not leveled off.
  const stillUp = parseData("x,1,2,3,4\nA,0,10,10.06,10.12");
  assert.equal(stillUp.ok, true);
  assert.equal(levelOffX(stillUp.dataset, stillUp.dataset.series[0]), null);
  const slow = increaseSlowdown(stillUp.dataset, stillUp.dataset.series[0]);
  assert.equal(slow.after, 2);
  assert.equal(slow.last, 4);
  assert.match(
    summarize(stillUp.dataset, computeStats(stillUp.dataset)),
    /A's increase slowed after 2 but was still rising at 4/,
  );
});

test("summary handles ties, a single condition, and no increases", () => {
  const tied = parseData("t,1,2\nA,1,4\nB,0,3");
  assert.equal(tied.ok, true);
  const tiedText = summarize(tied.dataset, computeStats(tied.dataset));
  assert.match(tiedText, /A had the highest final value, at 4/);
  assert.match(tiedText, /B had the lowest final value, at 3/);
  assert.match(tiedText, /A and B had the fastest overall rate of change, at 3 per unit/);
  assert.match(
    tiedText,
    /The fastest single-interval increase was 3, for A between 1 and 2 and B between 1 and 2/,
  );

  const one = parseData("Time (s),0,10\nOnly,4,4");
  const oneText = summarize(one.dataset, computeStats(one.dataset));
  assert.equal(
    oneText,
    "The final value for Only was 4. Only had the highest mean, at 4. Only had the fastest overall rate of change, at 0 per s. Only stayed constant.",
  );

  const down = parseData("x,1,2\nA,5,3\nB,4,1");
  const downText = summarize(down.dataset, computeStats(down.dataset));
  assert.match(downText, /No condition increased between consecutive points/);
  assert.match(downText, /A had the fastest overall rate of change, at -2 per unit/);
});

const THREE_TRIALS = [
  "Time (min)\t5\t10\t15",
  "Red T1\t1\t4\t7",
  "Red T2\t2\t5\t8",
  "Red T3\t3\t6\t9",
  "Blue\t0\t2\t4",
].join("\n");

test("mean, sample SD, and SE", () => {
  assert.equal(mean([1, 2, 3]), 2);
  assert.equal(sampleSd([1, 2, 3]), 1);
  assert.ok(Math.abs(standardError([1, 2, 3]) - 1 / Math.sqrt(3)) < 1e-12);
  assert.ok(Math.abs(sampleSd([2, 4, 4, 4, 5, 5, 7, 9]) - Math.sqrt(32 / 7)) < 1e-12);
  assert.equal(Number.isNaN(sampleSd([5])), true);
});

test("trialBase strips documented suffixes and nothing else", () => {
  for (const name of ["Red T1", "Red - Trial 2", "Red (Rep 3)", "Red_run4", "red, trial #2", "Red Replicate 5"]) {
    assert.equal(trialBase(name).toLowerCase(), "red", name);
  }
  for (const name of ["Cat1", "Vitamin B12", "Test", "Red 1", "T1"]) {
    assert.equal(trialBase(name), name, name);
  }
});

test("groupTrials averages repeated rows and keeps single rows as they are", () => {
  const raw = parseData(THREE_TRIALS);
  assert.equal(raw.ok, true);
  assert.equal(raw.dataset.series.length, 4);
  const { series } = groupTrials(raw.dataset);
  assert.deepEqual(series.map((s) => s.label), ["Red", "Blue"]);
  const [red, blue] = series;
  assert.equal(red.n, 3);
  assert.deepEqual(red.values, [2, 5, 8]);
  assert.deepEqual(red.sd, [1, 1, 1]);
  assert.ok(Math.abs(red.se[0] - 1 / Math.sqrt(3)) < 1e-12);
  assert.deepEqual(red.trials, [[1, 4, 7], [2, 5, 8], [3, 6, 9]]);
  assert.equal(blue.n, 1);
  assert.equal(blue.sd, null);
  assert.equal(blue.se, null);
  assert.deepEqual(blue.values, [0, 2, 4]);
});

test("groupTrials groups identical names ignoring case and leaves a lone suffixed row alone", () => {
  const same = analyze("x\t1\t2\nRed\t1\t2\nred\t3\t4");
  assert.equal(same.ok, true);
  assert.equal(same.errors.length, 0);
  assert.equal(same.dataset.series.length, 1);
  assert.equal(same.dataset.series[0].label, "Red");
  assert.deepEqual(same.dataset.series[0].values, [2, 3]);

  const lone = analyze("x\t1\t2\nRed T1\t1\t2");
  assert.equal(lone.dataset.series[0].label, "Red T1");
  assert.equal(lone.dataset.series[0].n, 1);

  const example = analyze(EXAMPLE);
  assert.deepEqual(
    example.dataset.series.map((s) => ({ label: s.label, values: s.values })),
    expectedSeries,
  );
});

test("linear fit, equation, and R squared", () => {
  const perfect = linearFit([1, 2, 3, 4], [3, 5, 7, 9]);
  assert.ok(Math.abs(perfect.slope - 2) < 1e-12);
  assert.ok(Math.abs(perfect.intercept - 1) < 1e-12);
  assert.ok(Math.abs(perfect.r2 - 1) < 1e-12);
  assert.equal(formatEquation(perfect), "y = 2x + 1");

  const noisy = linearFit([1, 2, 3, 4], [1, 3, 2, 4]);
  assert.ok(Math.abs(noisy.slope - 0.8) < 1e-12);
  assert.ok(Math.abs(noisy.intercept - 0.5) < 1e-12);
  assert.ok(Math.abs(noisy.r2 - 0.64) < 1e-12);
  assert.equal(formatR2(noisy.r2), "0.64");

  assert.equal(formatEquation({ slope: 0.5, intercept: -1.234 }), "y = 0.5x - 1.23");
  assert.equal(formatEquation({ slope: 0.36, intercept: 0 }), "y = 0.36x");
  assert.equal(formatEquation({ slope: 1e-15, intercept: 4 }), "y = 4");

  const flat = linearFit([1, 2, 3], [4, 4, 4]);
  assert.equal(flat.slope, 0);
  assert.equal(Number.isNaN(flat.r2), true);
  assert.equal(formatR2(flat.r2), "—");

  assert.equal(linearFit([5], [1]), null);
  assert.equal(linearFit([2, 2], [1, 3]), null);
});

test("stats carry n and the linear fit per condition", () => {
  const { dataset } = analyze(THREE_TRIALS);
  const [red, blue] = computeStats(dataset);
  assert.equal(red.n, 3);
  assert.equal(red.mean, 5);
  assert.ok(Math.abs(red.slope - 0.6) < 1e-12);
  assert.equal(red.equation, "y = 0.6x - 1");
  assert.ok(Math.abs(red.r2 - 1) < 1e-12);
  assert.equal(blue.n, 1);
  assert.equal(blue.equation, "y = 0.4x - 2");
});

test("percent formatting and comparison sentences", () => {
  assert.equal(formatPercent(4.1666), "4.2%");
  assert.equal(formatPercent(31.58), "32%");
  assert.equal(formatPercent(10), "10%");
  assert.equal(formatPercent(0.04), "less than 0.1%");

  const { dataset } = analyze(EXAMPLE);
  assert.deepEqual(comparisonSentences(computeStats(dataset)), [
    "Yellow's final value of 10 was 4.2% higher than Blue's final value of 9.6.",
    "Yellow's final value of 10 was 32% higher than Green's final value of 7.6.",
  ]);

  const run = (text) => comparisonSentences(computeStats(analyze(text).dataset));
  // Second highest is also the lowest nonzero: one sentence only.
  assert.deepEqual(run("x,1,2\nA,0,10\nB,0,5\nC,0,0"), [
    "A's final value of 10 was 100% higher than B's final value of 5.",
  ]);
  // Every other value is zero: no divide by zero, no sentence.
  assert.deepEqual(run("x,1,2\nA,0,10\nB,0,0"), []);
  // Tied highest value: skipped.
  assert.deepEqual(run("x,1,2\nA,0,10\nB,0,10\nC,0,5"), []);
  // Tied second highest: skipped, lowest nonzero still compared.
  assert.deepEqual(run("x,1,2\nA,0,10\nB,0,6\nC,0,6\nD,0,4"), [
    "A's final value of 10 was 150% higher than D's final value of 4.",
  ]);
  // Single condition and negative values: nothing to compare.
  assert.deepEqual(run("x,1,2\nA,0,10"), []);
  assert.deepEqual(run("x,1,2\nA,0,-1\nB,0,-3"), []);
});

test("summary states how trials were averaged", () => {
  const all = analyze("x\t1\t2\nA\t1\t2\nA\t3\t4");
  assert.match(summarize(all.dataset, computeStats(all.dataset)), /^Each value is the mean of 2 trials\. /);

  const mixed = analyze(THREE_TRIALS);
  const text = summarize(mixed.dataset, computeStats(mixed.dataset));
  assert.match(text, /^Values for Red are means of repeated trials\. /);
  assert.match(text, /Red's final value of 8 was 100% higher than Blue's final value of 4\./);

  const none = analyze(EXAMPLE);
  assert.doesNotMatch(summarize(none.dataset, computeStats(none.dataset)), /trials/);
});

test("copy table rows, TSV, and HTML", () => {
  const { dataset } = analyze(THREE_TRIALS);
  const rows = dataTable(dataset);
  assert.deepEqual(rows, [
    ["Time (min)", "5", "10", "15"],
    ["Red", "2", "5", "8"],
    ["Red SD", "1", "1", "1"],
    ["Blue", "0", "2", "4"],
  ]);
  assert.equal(
    toTSV(rows),
    "Time (min)\t5\t10\t15\nRed\t2\t5\t8\nRed SD\t1\t1\t1\nBlue\t0\t2\t4",
  );
  const html = toHTML([["x", "1"], ["A & <B>", "2.5"]]);
  assert.match(html, /^<table /);
  assert.match(html, /<th [^>]*>A &amp; &lt;B&gt;<\/th>/);
  assert.match(html, /<td [^>]*>2\.5<\/td>/);
  assert.equal(html.includes("<B>"), false);
});

test("each format guide example parses without errors", () => {
  const keys = Object.keys(FORMAT_EXAMPLES);
  assert.deepEqual(keys, ["single", "trials", "csv"]);
  for (const key of keys) {
    const result = analyze(FORMAT_EXAMPLES[key]);
    assert.equal(result.ok, true, key);
    assert.deepEqual(result.errors, [], key);
    assert.ok(result.dataset.series.length > 0, key);
  }
  const single = analyze(FORMAT_EXAMPLES.single);
  assert.equal(single.dataset.xLabel, "Time (min)");
  assert.deepEqual(single.dataset.series.map((s) => s.label), ["Dark", "Red", "Blue"]);
  const trials = analyze(FORMAT_EXAMPLES.trials);
  assert.deepEqual(trials.dataset.series.map((s) => ({ label: s.label, n: s.n })), [
    { label: "Red", n: 3 },
    { label: "Blue", n: 1 },
  ]);
  const csv = analyze(FORMAT_EXAMPLES.csv);
  assert.equal(csv.dataset.series[1].label, "Light Blue");
});

test("rounding by decimals and by significant figures", () => {
  assert.equal(formatNumber(7.366666), "7.37");
  assert.equal(formatNumber(10), "10");
  assert.equal(formatNumber(100), "100");
  assert.equal(formatNumber(-0.001), "0");
  const dp = (digits) => ({ mode: "dp", digits });
  const sf = (digits) => ({ mode: "sf", digits });
  assert.equal(formatNumber(7.366666, dp(0)), "7");
  assert.equal(formatNumber(100, dp(0)), "100");
  assert.equal(formatNumber(7.366666, dp(3)), "7.367");
  assert.equal(formatNumber(7.3, dp(3)), "7.3");
  assert.equal(formatNumber(1234.5678, sf(3)), "1230");
  assert.equal(formatNumber(0.012345, sf(3)), "0.0123");
  assert.equal(formatNumber(9.96, sf(2)), "10");
  assert.equal(formatNumber(0, sf(3)), "0");
  assert.equal(formatNumber(NaN, sf(3)), "—");
  assert.deepEqual(DEFAULT_FORMAT, { mode: "dp", digits: 2 });
});

test("units come from parentheses in a label", () => {
  assert.equal(unitFromLabel("Time (min)"), "min");
  assert.equal(unitFromLabel("Mass (g) "), "g");
  assert.equal(unitFromLabel("Time"), "");
  assert.equal(unitFromLabel("Rate (disks) per run"), "");
  assert.equal(unitFromLabel(undefined), "");
  assert.equal(plainLabel("Time (min)"), "Time");
  assert.equal(plainLabel("Time (min)", true), "time");
  assert.equal(plainLabel("DNA yield (ng)", true), "DNA yield");
  assert.equal(plainLabel("pH", true), "pH");
});

test("numeric axis detection", () => {
  assert.equal(isNumericAxis([0, 5, 15, 30]), true);
  assert.equal(isNumericAxis([1.5]), true);
  assert.equal(isNumericAxis([]), false);
  assert.equal(isNumericAxis([1, NaN]), false);
  assert.equal(isNumericAxis([1, "2"]), false);
  assert.equal(isNumericAxis(null), false);
  assert.equal(isNumericAxis(analyze("t,0,5,15,30\nA,1,2,3,4").dataset.x), true);
});

test("sheet links are rewritten to CSV URLs", () => {
  const exportUrl = (id, gid) =>
    `https://docs.google.com/spreadsheets/d/${id}/export?format=csv${gid ? `&gid=${gid}` : ""}`;
  const gvizUrl = (id, gid) =>
    `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv${gid ? `&gid=${gid}` : ""}`;

  assert.deepEqual(sheetCsvUrls("https://docs.google.com/spreadsheets/d/ABC_1-x/edit#gid=456"), {
    ok: true,
    urls: [exportUrl("ABC_1-x", "456"), gvizUrl("ABC_1-x", "456")],
  });
  assert.deepEqual(sheetCsvUrls("  https://docs.google.com/spreadsheets/d/ABC/edit?usp=sharing&gid=7#gid=9 "), {
    ok: true,
    urls: [exportUrl("ABC", "7"), gvizUrl("ABC", "7")],
  });
  assert.deepEqual(sheetCsvUrls("https://docs.google.com/spreadsheets/d/ABC/edit?usp=sharing"), {
    ok: true,
    urls: [exportUrl("ABC", ""), gvizUrl("ABC", "")],
  });
  assert.deepEqual(sheetCsvUrls("https://docs.google.com/spreadsheets/d/ABC/export?format=xlsx&gid=3"), {
    ok: true,
    urls: [exportUrl("ABC", "3"), gvizUrl("ABC", "3")],
  });
  assert.deepEqual(
    sheetCsvUrls("https://docs.google.com/spreadsheets/d/e/2PACX-key/pub?output=csv"),
    { ok: true, urls: ["https://docs.google.com/spreadsheets/d/e/2PACX-key/pub?output=csv"] },
  );
  assert.deepEqual(
    sheetCsvUrls("https://docs.google.com/spreadsheets/d/e/2PACX-key/pubhtml?gid=12&single=true"),
    { ok: true, urls: ["https://docs.google.com/spreadsheets/d/e/2PACX-key/pub?output=csv&gid=12&single=true"] },
  );
  assert.deepEqual(
    sheetCsvUrls("https://docs.google.com/spreadsheets/d/ABC/pub?output=html&gid=2"),
    { ok: true, urls: ["https://docs.google.com/spreadsheets/d/ABC/pub?output=csv&gid=2"] },
  );
  assert.deepEqual(sheetCsvUrls("https://example.com/data/lab.csv?x=1"), {
    ok: true,
    urls: ["https://example.com/data/lab.csv?x=1"],
  });

  for (const bad of ["", "   ", "not a link", "ftp://example.com/a.csv", "javascript:alert(1)"]) {
    const result = sheetCsvUrls(bad);
    assert.equal(result.ok, false, bad);
    assert.equal(typeof result.error, "string");
  }
});

test("summary uses units and the rounding setting", () => {
  const { dataset } = analyze(EXAMPLE);
  const stats = computeStats(dataset);
  const text = summarize(dataset, stats, {
    format: { mode: "dp", digits: 1 },
    xUnit: "minutes",
    yUnit: "disks",
  });
  assert.match(text, /^Yellow had the highest final value, at 10 disks\. Dark had the lowest final value, at 0 disks\./);
  assert.match(text, /Blue had the highest mean, at 7\.4 disks\./);
  assert.match(text, /fastest overall rate of change, at 0\.4 disks per minutes\./);
  assert.match(text, /rising by 5\.3 disks between 5 and 10 minutes\./);
  assert.match(text, /Red leveled off at 20 minutes\./);
  assert.match(text, /Yellow's final value of 10 disks was 4\.2% higher than Blue's final value of 9\.6 disks\./);

  const sig = summarize(dataset, stats, { format: { mode: "sf", digits: 2 }, xUnit: "" });
  assert.match(sig, /Blue had the highest mean, at 7\.4\./);
  assert.match(sig, /Red leveled off at 20\./);
  assert.match(sig, /per unit\./);
  assert.equal(summaryParts(dataset, stats).leveled.length, 2);
});

test("figure caption is built from the labels", () => {
  assert.equal(
    figureCaption("Average floating disks", "Time (min)"),
    "Figure 1. Average floating disks over time by condition.",
  );
  assert.equal(figureCaption("Mass (g)", "Temperature (C)", 2), "Figure 2. Mass over temperature by condition.");
  assert.equal(figureCaption("", "Time (min)"), "Figure 1. Measured values over time by condition.");
  assert.equal(figureCaption("Height", ""), "Figure 1. Height by condition.");
  assert.equal(figureCaption("", ""), "Figure 1. Measured values by condition.");
  assert.equal(figureCaption("pH level", "DNA dose"), "Figure 1. pH level over DNA dose by condition.");
});

test("report paragraph states the data and reuses summary facts", () => {
  const { dataset } = analyze(EXAMPLE);
  const stats = computeStats(dataset);
  const text = reportParagraph(dataset, stats, {
    xLabel: "Time (min)",
    yLabel: "Average floating disks",
    xUnit: "min",
    yUnit: "disks",
  });
  assert.equal(
    text,
    "Measurements of average floating disks were recorded for Dark, Yellow, Red, Green, and Blue at 6 values of time, between 5 and 30 min. Yellow had the highest final value, at 10 disks. Dark had the lowest final value, at 0 disks. Yellow's final value of 10 disks was 4.2% higher than Blue's final value of 9.6 disks. Yellow had the fastest overall rate of change, at 0.36 disks per min. Dark stayed constant. Red leveled off at 20 min. Blue leveled off at 25 min. Green's increase slowed after 20 min but was still rising at 30 min.",
  );
  assert.equal(text.includes("highest mean"), false);

  const noLabels = analyze("5,10\nA,1,2");
  const bare = reportParagraph(noLabels.dataset, computeStats(noLabels.dataset), {});
  assert.match(bare, /^Measurements were recorded for A at 2 x-values, between 5 and 10\. /);

  const one = analyze("Time (s),4\nA,1");
  assert.match(reportParagraph(one.dataset, computeStats(one.dataset), {}), /^Measurements were recorded for A at 4 s\./);

  const trials = analyze("Time (min)\t5\t10\nRed T1\t1\t2\nRed T2\t3\t4");
  assert.match(
    reportParagraph(trials.dataset, computeStats(trials.dataset), { xLabel: "Time (min)" }),
    /^Measurements were recorded for Red at 2 values of time, between 5 and 10 min\. Each value is the mean of 2 trials\./,
  );
});

test("copied table rounds measured values but not x-values", () => {
  const { dataset } = analyze("Time (min)\t0.25\t0.5\nA\t1.23456\t2.34567");
  assert.deepEqual(dataTable(dataset), [["Time (min)", "0.25", "0.5"], ["A", "1.23", "2.35"]]);
  assert.deepEqual(dataTable(dataset, { mode: "dp", digits: 0 }), [["Time (min)", "0.25", "0.5"], ["A", "1", "2"]]);
  assert.deepEqual(dataTable(dataset, { mode: "sf", digits: 3 }), [["Time (min)", "0.25", "0.5"], ["A", "1.23", "2.35"]]);
});

test("axis bounds drop invalid min and max", () => {
  assert.ok(Number.isNaN(parseBound("")));
  assert.ok(Number.isNaN(parseBound("  ")));
  assert.ok(Number.isNaN(parseBound("nope")));
  assert.equal(parseBound("0"), 0);
  assert.equal(parseBound(" 12.5 "), 12.5);

  const auto = axisBounds("", "");
  assert.ok(Number.isNaN(auto.min) && Number.isNaN(auto.max) && auto.error === "");

  const ok = axisBounds("10", "25");
  assert.equal(ok.min, 10);
  assert.equal(ok.max, 25);
  assert.equal(ok.error, "");

  const openMax = axisBounds("10", "");
  assert.equal(openMax.min, 10);
  assert.ok(Number.isNaN(openMax.max));
  assert.equal(openMax.error, "");

  const swapped = axisBounds("25", "10");
  assert.ok(Number.isNaN(swapped.min) && Number.isNaN(swapped.max));
  assert.equal(swapped.error, "Min must be less than max.");
  assert.equal(axisBounds("5", "5").error, "Min must be less than max.");

  const logZero = axisBounds("0", "10", { log: true });
  assert.ok(Number.isNaN(logZero.min));
  assert.equal(logZero.max, 10);
  assert.equal(logZero.error, "Log scale needs a min greater than 0.");
  assert.equal(axisBounds("", "0", { log: true }).error, "Log scale needs a max greater than 0.");
  const logOk = axisBounds("1", "100", { log: true });
  assert.equal(logOk.min, 1);
  assert.equal(logOk.max, 100);
  assert.equal(logOk.error, "");
});

test("category indices keep x-values inside the range", () => {
  const xs = [0, 5, 15, 30];
  assert.deepEqual(categoryIndices(xs, NaN, NaN), [0, 1, 2, 3]);
  assert.deepEqual(categoryIndices(xs, 5, 15), [1, 2]);
  assert.deepEqual(categoryIndices(xs, 10, NaN), [2, 3]);
  assert.deepEqual(categoryIndices(xs, NaN, 5), [0, 1]);
  assert.equal(inXRange(5, 5, 15), true);
  assert.equal(inXRange(4.9, 5, 15), false);
});

test("log hidden count and message", () => {
  const xs = [0, 5, 15];
  const series = [
    [0, 2, 4],
    [1, -1, 3],
  ];
  assert.equal(logHiddenCount(xs, series, {}), 0);
  assert.equal(logHiddenCount(xs, series, { yLog: true }), 2);
  assert.equal(logHiddenCount(xs, series, { xLog: true }), 2);
  assert.equal(logHiddenCount(xs, series, { xLog: true, yLog: true }), 3);
  assert.equal(logHiddenMessage(0), "");
  assert.equal(logHiddenMessage(1), "Log scale hides 1 value at or below 0.");
  assert.equal(logHiddenMessage(3), "Log scale hides 3 values at or below 0.");
});

test("trendline points cover the visible range and skip log-invalid values", () => {
  const pts = trendlinePoints(2, 1, 0, 10, { samples: 5 });
  assert.equal(pts.length, 5);
  assert.equal(pts[0].x, 0);
  assert.equal(pts[0].y, 1);
  assert.equal(pts[4].x, 10);
  assert.equal(pts[4].y, 21);

  const logX = trendlinePoints(1, 0, -5, 10, { xLog: true, samples: 8 });
  assert.ok(logX.length >= 2);
  assert.ok(logX.every((p) => p.x > 0));
  assert.ok(logX[0].x < logX.at(-1).x);

  const logY = trendlinePoints(1, -2, 0, 6, { yLog: true, samples: 7 });
  assert.ok(logY.every((p) => p.y > 0));
  assert.ok(logY[0].x >= 2);

  assert.deepEqual(trendlinePoints(1, 0, -4, -1, { xLog: true }), []);
  assert.deepEqual(trendlinePoints(NaN, 1, 0, 1), []);
});
