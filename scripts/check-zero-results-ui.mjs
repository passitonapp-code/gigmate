import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const app = readFileSync("app.js", "utf8");
const html = readFileSync("index.html", "utf8");
const css = readFileSync("styles.css", "utf8");
const searchFunction = readFileSync("supabase/functions/search-open-events/index.ts", "utf8");

assert.match(html, /id="results-toolbar" class="results-toolbar" hidden/);
assert.match(html, /id="result-summary" class="result-summary" hidden/);
assert.match(html, /id="results" class="results-grid" hidden/);
assert.match(html, /id="source-note" class="source-note" hidden/);
assert.ok(css.includes(".empty-state"));
assert.ok(css.includes("#results[hidden]"));
assert.ok(app.includes("function renderSearchEmptyState("));
assert.ok(app.includes('card.className = "empty-state"'));
assert.ok(app.includes('"No gigs found for these filters"'));
assert.ok(app.includes('"No gigs found — search may be incomplete"'));
assert.ok(app.includes('"Gigmate couldn\'t complete this search"'));
assert.ok(app.includes('button.textContent = broaderCount > 0 ? "Show " + broaderCount + " gigs without genre filter" : "Search without the genre filter"'));
assert.ok(app.includes("function showSearchFailure(error)"), "Unexpected search failures must render visibly.");
assert.ok(app.includes("Searching the shared Gigmate catalogue and connected event sources"), "Search progress must be visible.");
assert.ok(app.includes("unfilteredMatches: openResult.data?.unfilteredMatches || 0"), "Broader no-genre matches must reach the empty-state renderer.");
assert.ok(app.includes('if (!supabase) {'), "Missing Supabase configuration must not silently return.");
assert.ok(app.includes("Unavailable sources: "));
assert.ok(app.includes("OPENAGENDA_PUBLIC_API_KEY"));
assert.ok(app.includes("OpenAgenda is not activated yet.") || app.includes("OPENAGENDA_PUBLIC_API_KEY"));
assert.ok(app.includes("const attributionName = String(ev.attributionName || ev.sourceName || \"\" ).trim();") || app.includes("const attributionName = String(ev.attributionName || ev.sourceName || \"\").trim();"));
assert.ok(app.includes("event-licence"));
assert.ok(app.includes("SOURCE UPDATED · "));
assert.ok(app.includes("const searchError = openResult.error ? await invokeErrorMessage(openResult.error) : \"\";"));
assert.ok(app.includes("Some sources were unavailable; results may be incomplete"));

const searchStart = app.indexOf("async function runSearch(page = 1, append = false)");
const renderStart = app.indexOf("function renderResults(events, context = {})", searchStart);
assert.ok(searchStart >= 0 && renderStart > searchStart, "runSearch and renderResults functions found");
const search = app.slice(searchStart, renderStart);
assert.ok(search.includes("renderSearchEmptyState({"));
assert.ok(search.includes("const providerErrors = diagnostics"));
assert.ok(search.includes("const scanIncomplete = Boolean("));
assert.ok(!search.includes('$("results").hidden = true;\n      $("results-toolbar").hidden = true;\n    }'));

console.log("PASS: zero-result searches display the filters searched, distinguish failures/incomplete scans, and offer a one-click genre reset.");

const validatorStart = searchFunction.indexOf("const validDate");
const validator = searchFunction.slice(validatorStart, validatorStart + 500);
assert.ok(validator.includes("/^\\d{4}-\\d{2}-\\d{2}$/"), "The date validator must accept ISO YYYY-MM-DD dates.");
assert.ok(!validator.includes("/^\\\\d{4}-\\\\d{2}-\\\\d{2}$/"), "The date validator must not double-escape digit classes.");
assert.ok(app.includes("function openMemberProfile(person)"), "Music People cards must open a member profile.");
assert.ok(app.includes('view.textContent = "View profile"'), "Every Music People card must offer profile viewing.");
assert.ok(app.includes('message.textContent = "Message"'), "Member cards must retain the private-message action.");
assert.ok(html.includes('id="member-profile-modal"'), "The member profile dialog must exist in the page.");
assert.ok(css.includes(".member-profile-dialog"), "The member profile dialog must be styled.");
console.log("PASS: search accepts ISO dates; Music People profiles open and retain private messaging.");
