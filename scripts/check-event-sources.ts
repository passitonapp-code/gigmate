const today = new Date().toISOString().slice(0, 10);
const end = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10);

async function probe(name: string, url: string): Promise<void> {
  try {
    const response = await fetch(url, {
      headers: {
        "Accept": "application/json",
        "User-Agent": "Gigmate-Global-Events-Smoke-Test/1.0 (+https://passitonapp-code.github.io/gigmate/)"
      },
      signal: AbortSignal.timeout(20000)
    });
    const body = await response.text();
    let payload: any = null;
    try { payload = JSON.parse(body); } catch (_) {}
    const events = Array.isArray(payload) ? payload :
      (payload?.events || payload?.results || payload?.data?.events || []);
    console.log(name + ": HTTP " + response.status +
      " · content-type=" + String(response.headers.get("content-type") || "") +
      " · JSON=" + !!payload +
      " · events=" + (Array.isArray(events) ? events.length : "n/a") +
      " · sample=" + (Array.isArray(events) ? events.slice(0,3).map((event: any) =>
        String(event.title || event.name || event.headline || "Untitled") + " [" +
        String(event.city || event.venue?.city || event.location?.city || "") + ", " +
        String(event.country || event.venue?.country || event.location?.country || "") + "]"
      ).join(" | ") : String(payload?.message || payload?.error || body.slice(0,200))));
    if (!response.ok) console.log(name + " body: " + body.slice(0,500));
  } catch (error) {
    console.log(name + ": FETCH ERROR " + String(error));
  }
}

console.log("Global event API verification · " + today + " to " + end);
const stungEvents = new URL("https://api.stungevents.com/events");
stungEvents.searchParams.set("category", "concerts");
stungEvents.searchParams.set("from", today);
stungEvents.searchParams.set("to", end);
stungEvents.searchParams.set("limit", "10");
await probe("StungEvents global concerts", stungEvents.toString());

const stungSearch = new URL("https://api.stungevents.com/search");
stungSearch.searchParams.set("q", "concert");
await probe("StungEvents global search", stungSearch.toString());

const gigora = new URL("https://gigora.live/api/ai/events");
gigora.searchParams.set("from", today);
gigora.searchParams.set("to", end);
gigora.searchParams.set("limit", "10");
await probe("Gigora global concerts", gigora.toString());

console.log("Global provider probes completed.");
