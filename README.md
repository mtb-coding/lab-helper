# Lab Helper

Paste a lab data table in the browser to get a graph, a stats table, and a short results summary. The app has no backend and does not use API keys.

Live site: https://mtb-coding.github.io/lab-helper/

## Use

Paste a data table, then use the graph, stats, and results summary. The Format panel in the app describes the paste layout and includes examples you can load. The graph starts as a line chart and can be switched to a bar chart or to a rate chart that shows the overall rate of change per condition. The title and axis labels are editable, and the graph can be downloaded as a PNG with a white background.

## Data format

The first row lists the x-values. It may start with a label, such as `Time (min)`. Each later row starts with a condition name, then one number for each x-value.

The app chooses one delimiter for the whole paste. If the text contains a tab, every row is split on tabs. That is the format Google Sheets copies. If there is no tab but there is a comma, rows are read as CSV, and cells may be quoted. Otherwise, rows are split on spaces.

A condition name may include spaces. In a tab or CSV paste, the name is the first cell. In a space-separated paste, the name is every word before the first number, so `Light Blue 3 5 8` is a valid row.

Numbers may include a decimal point or a minus sign.

Blank lines are ignored. A trailing empty cell is ignored. A blank or non-numeric value in the middle of a row is an error, and that row is skipped. A row with the wrong number of values is also skipped. Other valid rows are still used. If the first row has no x-values or contains a non-numeric x-value, nothing is graphed.

Rows for the same condition are averaged at each x-value. Names that match, ignoring capitalization, are grouped. A trailing trial marker is removed first, so `Red T1`, `Red - Trial 2`, `Red (Rep 3)`, and `Red_run4` all group as Red. The marker must be T, Trial, Rep, Replicate, or Run, followed by a number, and it must follow a space or one of `- _ : , (`. A name such as `Red 1` is not grouped. A condition that appears only once keeps the name you typed, even if it includes a trial marker.

Errors appear under the data box. When the problem is in a specific row, the message starts with that line number.

### One trial

```
Time (min)	5	10	15	20
Dark	0	0	0	0
Red	1.3	3.6	7.7	8.3
Blue	3	5	8	9
```

### Several trials

```
Time (min)	5	10	15
Red T1	1	4	7
Red T2	2	5	8
Red T3	3	6	9
Blue	0	2	4
```

### CSV

```
Time (min),5,10,15,20
Dark,0,0,0,0
Light Blue,3,5,8,9
```

## Develop

Serve the folder with any static file server, or open the GitHub Pages site.

```
node --test tests/lab.test.mjs
```
