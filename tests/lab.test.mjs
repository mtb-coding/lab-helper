import assert from "node:assert/strict";
import test from "node:test";
import {
  EXAMPLE,
  FORMAT_EXAMPLES,
  parseData,
  computeStats,
  summarize,
  formatNumber,
  rateUnit,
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
  assert.equal(rateUnit(dataset.xLabel), "min");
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
    "Yellow had the highest final value, at 10. Dark had the lowest final value, at 0. Yellow's final value of 10 was 4.2% higher than Blue's final value of 9.6. Yellow's final value of 10 was 32% higher than Green's final value of 7.6. Blue had the highest mean, at 7.37. Yellow had the fastest overall rate of change, at 0.36 per min. Yellow had the fastest single-interval increase, rising by 5.3 between 5 and 10. Dark stayed constant. Red leveled off at 20. Blue leveled off at 25. Green's increase slowed after 20 but was still rising at 30.",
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
