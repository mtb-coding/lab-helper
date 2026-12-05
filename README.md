# Lab Helper

Paste a lab data table in the browser to get a graph, a stats table, and a short results summary. The app has no backend and does not use API keys.

Live site: https://mtb-coding.github.io/lab-helper/

## Use

Paste tab-separated values copied from Google Sheets, or paste CSV. The first row is the x-values and may start with a label such as `Time (min)`. Each later row is a condition name followed by numbers.

The graph starts as a line chart and can be switched to a bar chart. The title and axis labels are editable, and the graph can be downloaded as a PNG with a white background.

## Develop

Serve the folder with any static file server, or open the GitHub Pages site.

```
node --test tests/lab.test.mjs
```
