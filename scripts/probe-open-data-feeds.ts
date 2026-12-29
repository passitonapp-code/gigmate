const headers = { "Accept": "application/json", "User-Agent": "Gigmate-open-data-probe/1.0 (+https://passitonapp-code.github.io/gigmate/)" };

async function probeJson(label: string, url: string): Promise<void> {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
  const body = await response.text();
  let payload: any;
  try { payload = JSON.parse(body); } catch { payload = null; }
  const rows = Array.isArray(payload?.results) ? payload.results :
    Array.isArray(payload?.data?.items) ? payload.data.items :
    Array.isArray(payload?.data) ? payload.data :
    Array.isArray(payload?.events) ? payload.events : [];
  console.log(label + ": HTTP " + response.status +
    " · bytes=" + body.length +
    " · keys=" + JSON.stringify(Object.keys(payload || {})) +
    " · rows=" + rows.length +
    " · sample=" + JSON.stringify(rows.slice(0, 2) || payload).slice(0, 3000));
  if (!response.ok) throw new Error(label + " HTTP " + response.status);
}

async function probeXml(label: string, url: string): Promise<void> {
  const response = await fetch(url, { headers: { ...headers, "Accept": "application/xml,text/xml,*/*" }, signal: AbortSignal.timeout(15000) });
  const body = await response.text();
  const tags = [...body.matchAll(/<([A-Za-z][A-Za-z0-9_:-]*)\b/g)].map(match => match[1]);
  const counts: Record<string, number> = {};
  for (const tag of tags) counts[tag] = (counts[tag] || 0) + 1;
  console.log(label + ": HTTP " + response.status +
    " · bytes=" + body.length +
    " · tags=" + JSON.stringify(Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,12)) +
    " · sample=" + body.slice(0, 2600));
  if (!response.ok) throw new Error(label + " HTTP " + response.status);
}

console.log("PROBING ADDITIONAL OPEN AND GOVERNMENT GIG/EVENT DATA");
try {
  const u = new URL("https://data.brisbane.qld.gov.au/api/explore/v2.1/catalog/datasets/creative-events/records");
  u.searchParams.set("limit", "20");
  u.searchParams.set("order_by", "start_datetime");
  await probeJson("Brisbane Council Creative Events (CC BY 4.0)", u.toString());
} catch (error) {
  console.log("Brisbane Creative Events probe unavailable: " + String(error).slice(0, 600));
}

try {
  await probeXml("Hong Kong LCSD cultural programme events.xml", "https://www.lcsd.gov.hk/datagovhk/event/events.xml");
  await probeXml("Hong Kong LCSD programme dates.xml", "https://www.lcsd.gov.hk/datagovhk/event/dates.xml");
  await probeXml("Hong Kong LCSD programme venues.xml", "https://www.lcsd.gov.hk/datagovhk/event/venues.xml");
} catch (error) {
  console.log("Hong Kong cultural programme probe unavailable: " + String(error).slice(0, 600));
}

try {
  const u = new URL("https://api.hel.fi/linkedevents/v1/event/");
  u.searchParams.set("start", "today");
  u.searchParams.set("page_size", "10");
  u.searchParams.set("format", "json");
  await probeJson("Helsinki Linked Events (CC BY 4.0)", u.toString());
} catch (error) {
  console.log("Helsinki Linked Events probe unavailable: " + String(error).slice(0, 600));
}

try {
  const u = new URL("https://api.hel.fi/linkedevents/v1/event/");
  u.searchParams.set("start", "today");
  u.searchParams.set("page_size", "10");
  u.searchParams.set("format", "json");
  u.searchParams.set("keyword", "yso:p1808");
  await probeJson("Helsinki Linked Events music keyword", u.toString());
} catch (error) {
  console.log("Helsinki music keyword probe unavailable: " + String(error).slice(0, 600));
}

try {
  const u = new URL("https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/que-faire-a-paris-/records");
  u.searchParams.set("limit", "10");
  await probeJson("Paris Que Faire open dataset (ODbL)", u.toString());
} catch (error) {
  console.log("Paris open data probe unavailable: " + String(error).slice(0, 600));
}
