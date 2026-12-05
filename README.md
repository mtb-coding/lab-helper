# Lab Helper

Paste a lab data table in the browser to get a graph, a stats table, and a short results summary. The app has no backend and does not use API keys.

Live site: https://mtb-coding.github.io/lab-helper/

## Use

Paste tab-separated values copied from Google Sheets, or paste CSV. The first row is the x-values and may start with a label such as `Time (min)`. Each later row is a condition name followed by numbers.

Repeated rows for one condition are trials and are averaged at each x. A trailing marker is removed from a name when it follows a space or one of `- _ : , (` and reads `T`, `Trial`, `Rep`, `Replicate`, or `Run` followed by a number, so `Red T1`, `Red - Trial 2`, and `Red (Rep 3)` all group as `Red`. Identical names also group. A single row keeps its name as written.

The graph starts as a line chart and can be switched to a bar chart or to a rate chart that shows the overall rate of change per condition. The title and axis labels are editable, and the graph can be downloaded as a PNG with a white background.

## Develop

Serve the folder with any static file server, or open the GitHub Pages site.

```
node --test tests/lab.test.mjs
```
