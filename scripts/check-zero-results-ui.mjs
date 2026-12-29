import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const app = readFileSync("app.js", "utf8");
const html = readFileSync("index.html", "utf8");
const css = readFileSync("styles.css", "utf8");

assert.match(html, /id="results-toolbar" class="results-toolbar" hidden/);
assert.match(html, /id="result-summary" class="result-summary" hidden/);
assert.match(html, /id="results" class="results-grid" hidden/);
assert.match(html, /id="source-note" class="source-note" hidden/);
assert.ok(css.includes("#results-toolbar[hidden]"));
assert.ok(css.includes("#results[hidden]"));
assert.ok(app.includes('$("results-toolbar").hidden = true'));
assert.ok(app.includes('$("results-toolbar").hidden = false'));
assert.ok(app.includes('$("results").hidden = true'));
assert.ok(app.includes('$("source-note").hidden = true'));
const renderStart = app.indexOf("function renderResults(events, context = {})");
const renderEnd = app.indexOf("async function processInviteIfPresent", renderStart);
assert.ok(renderStart >= 0 && renderEnd > renderStart, "renderResults function found");
const render = app.slice(renderStart, renderEnd);
assert.ok(render.includes("if (!events.length) return;"));
assert.ok(!render.includes("empty-state"));
assert.ok(!render.includes("Daily event-search allowance"));
console.log("PASS: zero-result searches hide the full results area and render no status, quota or empty-state text.");
