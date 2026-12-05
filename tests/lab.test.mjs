import assert from "node:assert/strict";
import test from "node:test";
import {
  EXAMPLE,
  parseData,
  computeStats,
  summarize,
  formatNumber,
  rateUnit,
  levelOffX,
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
    "Yellow had the highest final value, at 10. Dark had the lowest final value, at 0. Blue had the highest mean, at 7.37. Yellow had the fastest overall rate of change, at 0.36 per min. Yellow had the fastest single-interval increase, rising by 5.3 between 5 and 10. Dark stayed constant. Red and Green leveled off at 20. Blue leveled off at 25.",
  );

  assert.equal(levelOffX(dataset, dataset.series[1]), null); // Yellow
  assert.equal(levelOffX(dataset, dataset.series[2]), 20); // Red
  assert.equal(levelOffX(dataset, dataset.series[3]), 20); // Green
  assert.equal(levelOffX(dataset, dataset.series[4]), 25); // Blue
  assert.equal(levelOffX(dataset, dataset.series[0]), null); // Dark, constant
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
