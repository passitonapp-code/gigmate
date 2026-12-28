const supabaseUrl = "https://zwkwvvgjuqqtsvztsthm.supabase.co";
const publishableKey = "sb_publishable_ig9puyn6qRlZHpLdP5nn9Q_MNxp0wed";
const today = new Date().toISOString().slice(0, 10);
const end = new Date(Date.now() + 89 * 86400000).toISOString().slice(0, 10);

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error("SMOKE TEST FAILED: " + message);
}

async function search(location: string, genre = ""): Promise<any> {
  const response = await fetch(supabaseUrl + "/functions/v1/search-open-events", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": publishableKey,
      "Authorization": "Bearer " + publishableKey
    },
    body: JSON.stringify({
      query: "",
      location,
      genre,
      startDate: today,
      endDate: end
    }),
    signal: AbortSignal.timeout(60000)
  });
  const body = await response.text();
  let payload: any;
  try { payload = JSON.parse(body); } catch { throw new Error(location + " returned non-JSON HTTP " + response.status + ": " + body.slice(0, 500)); }
  assert(response.ok, location + " returned HTTP " + response.status + ": " + body.slice(0, 500));
  assert(Array.isArray(payload.events), location + " response is missing events[]");
  assert(Array.isArray(payload.providerDiagnostics), location + " response is missing providerDiagnostics[]");
  assert(!JSON.stringify(payload.setupRequired || []).match(/OpenWeb|Musick|Ticketmaster/i),
    location + " unexpectedly requires a paid API key");
  const invalidDates = payload.events.filter((event: any) =>
    !event.date || event.date < today || event.date > end);
  assert(invalidDates.length === 0, location + " returned events outside the requested dates");
  const failed = payload.providerDiagnostics.filter((item: any) => item.error);
  console.log(
    "Gigmate " + location + ": HTTP " + response.status +
    " · events=" + payload.events.length +
    " · feeds=" + payload.providerDiagnostics.map((item: any) =>
      item.name + "=" + (item.error ? "ERROR" : String(item.matchedCount ?? 0))
    ).join(", ") +
    (failed.length ? " · feedErrors=" + failed.map((item: any) => item.name + ": " + item.error).join(" | ") : "")
  );
  console.log("Samples: " + payload.events.slice(0, 4).map((event: any) =>
    String(event.title || "Untitled") + " · " + String(event.date || "") + " · " +
    String(event.city || "") + " · " + String(event.source || "")
  ).join(" || "));
  return payload;
}

console.log("Gigmate feed smoke tests · " + today + " to " + end);
const locations = ["Brisbane", "Gold Coast", "Melbourne", "Sydney", "Singapore", "Anywhere"];
const results: Record<string, any> = {};
for (const location of locations) {
  results[location] = await search(location);
}
assert(results.Brisbane.providerDiagnostics.some((item: any) => item.name === "Headliner"),
  "Brisbane search did not run its supported Headliner feed");
assert(results.Melbourne.providerDiagnostics.some((item: any) => item.name === "Live Music Locator"),
  "Melbourne search did not run the Victorian Live Music Locator");
assert(!results.Anywhere.providerDiagnostics.some((item: any) =>
  item.name === "Brisbane City Council music" || item.name === "Live Music Locator"),
  "Anywhere search incorrectly included a regional-only feed");
console.log("Location routing checks passed.");

console.log("\nGigmate frontend specials regression checks");
const app = await Deno.readTextFile("app.js");
const html = await Deno.readTextFile("index.html");
const css = await Deno.readTextFile("styles.css");
assert(!app.includes('functions.invoke("search-nearby-specials"'),
  "The frontend still calls the retired Overpass function");
assert(app.includes("google.com/maps/search/?api=1&query="),
  "The location-based specials map search link is missing");
assert(app.includes("specials-search-form") && app.includes("searchVenueSpecialsFromInput"),
  "The specials search form is not wired to its submit handler");
assert(html.includes('id="specials-search-form"') && html.includes('id="specials-location"'),
  "The specials search form/input is missing from index.html");
assert(css.includes(".specials-hero") && css.includes(".specials-search-card"),
  "The redesigned specials styles are missing");
console.log("Specials checks passed: no Overpass call; city search, map links and redesigned cards are present.");

console.log("\nGigmate smoke tests passed. Empty event results are reported as coverage gaps, not treated as transport failures.");
