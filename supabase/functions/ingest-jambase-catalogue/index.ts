const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-gigmate-ingest-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

const SUPABASE_URL = (Deno.env.get("SUPABASE_URL") || "").replace(/\/$/, "");
const INGEST_SECRET = Deno.env.get("EVENT_CATALOGUE_INGEST_SECRET") || "";
const JAMBASE_KEY = Deno.env.get("JAMBASE_API_KEY") || "";
const COMMERCIAL_APPROVED = Deno.env.get("JAMBASE_COMMERCIAL_USE_APPROVED") || "";
const PER_PAGE = 100;
const MAX_PAGES_PER_RUN = 5;

class ProviderRateLimitError extends Error {
  retryAt: string;
  constructor(message: string, retryAt: string) {
    super(message);
    this.name = "ProviderRateLimitError";
    this.retryAt = retryAt;
  }
}

function retryAfterAt(value: string | null): string {
  const now = Date.now();
  if (value && /^\d+$/.test(value.trim())) {
    return new Date(now + Math.max(1, Number(value.trim())) * 1000).toISOString();
  }
  if (value) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed) && parsed > now) return new Date(parsed).toISOString();
  }
  return new Date(now + 60_000).toISOString();
}

function getServiceKey(): string {
  let key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim() || "";
  try {
    const secrets = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    if (secrets && typeof secrets === "object") {
      key = String(secrets.default || Object.values(secrets).find((value: any) => typeof value === "string") || key);
    }
  } catch (_) {}
  return key;
}
const SERVICE_KEY = getServiceKey();

const json = (payload: unknown, status = 200) => new Response(JSON.stringify(payload), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" }
});

function normalise(value: unknown): string {
  return String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

function dateOnly(value: unknown): string {
  const match = String(value || "").match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : "";
}

function nestedName(value: any): string {
  if (!value) return "";
  if (typeof value === "string") return value.trim();
  return String(value.name || value.identifier || "").trim();
}

async function hash(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map(x => x.toString(16).padStart(2, "0")).join("");
}

async function db(path: string, method = "GET", body?: unknown, prefer = ""): Promise<any> {
  const response = await fetch(SUPABASE_URL + "/rest/v1/" + path, {
    method,
    headers: {
      "apikey": SERVICE_KEY,
      "Authorization": "Bearer " + SERVICE_KEY,
      "Accept": "application/json",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(prefer ? { "Prefer": prefer } : {})
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(25000)
  });
  const text = await response.text();
  if (!response.ok) throw new Error("Supabase REST " + method + " failed (" + response.status + "): " + text.slice(0, 600));
  if (!text) return null;
  try { return JSON.parse(text); } catch { return text; }
}

async function saveState(patch: Record<string, unknown>): Promise<void> {
  await db("gigmate_event_sync_state?provider=eq.jambase", "PATCH",
    { ...patch, updated_at: new Date().toISOString() }, "return=minimal");
}

function localIsoDateTime(value: string): string | null {
  const date = String(value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?/.test(date)) return null;
  return date;
}

async function normalizeEvent(event: any): Promise<Record<string, unknown> | null> {
  const identifier = String(event?.identifier || "").trim();
  const title = String(event?.["x-customTitle"] || event?.name || "").trim();
  const start = String(event?.startDate || "").trim();
  const eventDate = dateOnly(start);
  if (!identifier || !title || !eventDate) return null;

  const location = event?.location || {};
  const address = location?.address || {};
  const performers = Array.isArray(event?.performer)
    ? event.performer.map((item: any) => String(item?.name || "").trim()).filter(Boolean)
    : [];
  const artist = [...new Set(performers)].join(", ");
  const performerGenres = Array.isArray(event?.performer)
    ? event.performer.flatMap((item: any) => Array.isArray(item?.genre) ? item.genre : [])
    : [];
  const categories = [...new Set(performerGenres.map((x: unknown) => String(x || "").trim()).filter(Boolean))];
  const venue = String(location?.name || "").trim();
  const city = String(address?.addressLocality || "").trim();
  const region = nestedName(address?.addressRegion);
  const countryObject = address?.addressCountry;
  const country = nestedName(countryObject);
  const countryCode = typeof countryObject === "object"
    ? String(countryObject?.identifier || countryObject?.alternateName || "").trim()
    : "";
  const price = Array.isArray(event?.offers) ? event.offers.find((offer: any) => offer?.priceSpecification)?.priceSpecification : null;
  let priceText = "";
  if (price && typeof price.price === "number") {
    const currency = String(price.priceCurrency || "").trim();
    const amount = price.minPrice != null && price.maxPrice != null && price.minPrice !== price.maxPrice
      ? String(price.minPrice) + "–" + String(price.maxPrice)
      : String(price.price);
    priceText = amount + (currency ? " " + currency : "");
  }
  const ticketUrl = Array.isArray(event?.offers)
    ? String(event.offers.find((offer: any) => offer?.category === "ticketingLinkPrimary")?.url ||
        event.offers.find((offer: any) => offer?.url)?.url || "").trim()
    : "";
  const statusValue = normalise(event?.eventStatus);
  const deletion = normalise(event?.deletionStatus);
  const status = deletion === "deleted" || deletion === "trashed" || deletion === "merged"
    ? "inactive"
    : statusValue === "cancelled" || statusValue === "canceled"
      ? "cancelled" : "active";
  const dedupeText = [
    normalise(title), normalise(artist), normalise(venue),
    normalise(city), eventDate
  ].join("|");
  const modified = String(event?.dateModified || "").trim();
  const modifiedAt = modified && !Number.isNaN(Date.parse(modified))
    ? new Date(modified).toISOString() : null;
  // JamBase dates/times are venue-local and have no UTC offset. Store the
  // local date/time separately; only populate timestamptz when an offset exists.
  const startsAt = /(?:Z|[+-]\d{2}:\d{2})$/i.test(start) ? localIsoDateTime(start) : null;

  return {
    provider: "jambase",
    provider_event_id: identifier,
    dedupe_key: await hash(dedupeText),
    title,
    artist: artist || null,
    organizer_name: null,
    organizer_url: null,
    genre: categories.join(", ") || null,
    categories,
    venue: venue || null,
    city: city || null,
    region: region || null,
    country: country || countryCode || null,
    event_date: eventDate,
    starts_at: startsAt,
    local_time: start.length >= 16 ? start.slice(11, 16) : null,
    price_text: priceText || null,
    event_url: String(event?.url || "").trim() || null,
    ticket_url: ticketUrl || null,
    description: String(event?.description || event?.["x-subtitle"] || "").trim() || null,
    image_url: String(event?.["x-promoImage"] || event?.image || "").trim() || null,
    is_music: event?.["@type"] === "Concert" || event?.["@type"] === "Festival",
    status,
    provider_updated_at: modifiedAt,
    last_seen_at: new Date().toISOString()
  };
}

async function requestPage(params: URLSearchParams): Promise<any> {
  const url = "https://api.data.jambase.com/v3/events?" + params.toString();
  let response: Response | null = null;
  let payload: any = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    response = await fetch(url, {
      headers: { "Authorization": "Bearer " + JAMBASE_KEY, "Accept": "application/json" },
      signal: AbortSignal.timeout(45000)
    });
    const raw = await response.text();
    try { payload = JSON.parse(raw); } catch {
      throw new Error("JamBase returned non-JSON HTTP " + response.status + ": " + raw.slice(0, 400));
    }
    if (response.status === 429) {
      const retryAt = retryAfterAt(response.headers.get("Retry-After"));
      throw new ProviderRateLimitError(
        "JamBase rate limit reached; next retry is scheduled for " + retryAt + ".",
        retryAt
      );
    }
    if (response.status >= 500 && attempt < 2) {
      const retrySeconds = Number(response.headers.get("Retry-After") || 0);
      const waitMs = retrySeconds > 0
        ? Math.min(20000, retrySeconds * 1000)
        : Math.min(12000, (attempt + 1) * 3000);
      await new Promise(resolve => setTimeout(resolve, waitMs));
      continue;
    }
    break;
  }
  if (!response?.ok) {
    const detail = payload?.detail || payload?.errors?.[0]?.errorMessage || payload?.title || "Unknown error";
    throw new Error("JamBase API HTTP " + response?.status + ": " + String(detail).slice(0, 600));
  }
  if (payload?.success === false || Array.isArray(payload?.errors) && payload.errors.length) {
    throw new Error("JamBase API error: " + String(payload.errors?.[0]?.errorMessage || "The API response was not successful."));
  }
  return payload;
}

async function upsertEvents(rows: Record<string, unknown>[]): Promise<number> {
  let saved = 0;
  for (let offset = 0; offset < rows.length; offset += 200) {
    const chunk = rows.slice(offset, offset + 200);
    await db("gigmate_event_catalogue?on_conflict=provider,provider_event_id", "POST", chunk,
      "resolution=merge-duplicates,return=minimal");
    saved += chunk.length;
  }
  return saved;
}

async function markRemoved(identifier: string): Promise<void> {
  const safeId = encodeURIComponent(identifier);
  await db("gigmate_event_catalogue?provider=eq.jambase&provider_event_id=eq." + safeId,
    "PATCH", { status: "inactive", last_seen_at: new Date().toISOString() }, "return=minimal");
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Use POST." }, 405);

  if (!INGEST_SECRET || INGEST_SECRET.length < 32 ||
      request.headers.get("x-gigmate-ingest-secret") !== INGEST_SECRET) {
    return json({ error: "Not authorised." }, 401);
  }
  if (COMMERCIAL_APPROVED !== "YES") {
    return json({
      ready: false,
      provider: "jambase",
      approvalRequired: true,
      message: "JamBase import is disabled until Gigmate has written commercial approval for this concert-discovery use and JAMBASE_COMMERCIAL_USE_APPROVED is set to YES."
    }, 412);
  }
  if (!JAMBASE_KEY) {
    return json({ ready: false, provider: "jambase", setupRequired: ["JAMBASE_API_KEY"] }, 412);
  }
  if (!SUPABASE_URL || !SERVICE_KEY) return json({ error: "Supabase service configuration is missing." }, 500);

  const now = new Date();
  let lockAcquired = false;
  try {
    await db("gigmate_event_sync_state?on_conflict=provider", "POST",
      { provider: "jambase", sync_mode: "initial" }, "resolution=merge-duplicates,return=minimal");

    const lockFilter = new URLSearchParams();
    lockFilter.set("provider", "eq.jambase");
    lockFilter.set("or", "(sync_lock_until.is.null,sync_lock_until.lt." + now.toISOString() + ")");
    const locked = await db("gigmate_event_sync_state?" + lockFilter.toString(), "PATCH",
      { sync_lock_until: new Date(now.getTime() + 110000).toISOString(), last_error: null }, "return=representation");
    if (!Array.isArray(locked) || locked.length === 0) {
      return json({ ok: true, skipped: true, reason: "Another JamBase sync is already running." });
    }
    lockAcquired = true;

    const rows = await db("gigmate_event_sync_state?provider=eq.jambase&select=*");
    const state = Array.isArray(rows) ? rows[0] : null;
    if (!state) throw new Error("Could not read JamBase sync state.");

    const alreadyComplete = Boolean(state.initial_sync_complete);
    const retryAt = state.retry_after_at ? Date.parse(state.retry_after_at) : 0;
    if (retryAt && retryAt > now.getTime()) {
      await saveState({ sync_lock_until: null });
      return json({
        ok: true,
        skipped: true,
        reason: "JamBase rate-limit backoff is active.",
        retryAfterAt: state.retry_after_at
      });
    }
    if (alreadyComplete && state.last_changes_sync_at &&
        now.getTime() - Date.parse(state.last_changes_sync_at) < 12 * 60 * 60 * 1000) {
      await saveState({ sync_lock_until: null });
      return json({ ok: true, skipped: true, reason: "The next twice-daily delta sync is not due yet." });
    }

    const runStart = now.toISOString();
    let page = alreadyComplete && state.updated_cursor
      ? Number(state.updated_cursor)
      : alreadyComplete ? 1 : Number(state.next_cursor || 1);
    if (!Number.isSafeInteger(page) || page < 1) page = 1;

    const isDelta = alreadyComplete;
    const from = isDelta
      ? Number(state.changes_since || Math.floor((Date.parse(state.last_changes_sync_at || runStart) - 5 * 60 * 1000) / 1000))
      : null;
    if (!alreadyComplete && !state.initial_checkpoint_at) {
      await saveState({ initial_checkpoint_at: runStart, next_cursor: "1", sync_mode: "initial" });
    }

    let processedPages = 0;
    let processedEvents = 0;
    let totalPages = Number(state.initial_total_pages || 0);
    let checkpointToSave: string | null = null;
    let removalsComplete = true;
    while (processedPages < MAX_PAGES_PER_RUN) {
      const params = new URLSearchParams({ perPage: String(PER_PAGE), page: String(page) });
      if (!isDelta) params.set("eventDateFrom", now.toISOString().slice(0, 10));
      if (isDelta && from !== null) {
        params.set("dateModifiedFrom", new Date(from * 1000).toISOString());
      }
      const payload = await requestPage(params);
      if (isDelta && payload?.removals?.complete === false) {
        removalsComplete = false;
        throw new Error("JamBase says the saved change checkpoint is too old for complete removal data. A full catalogue reconciliation is required; the checkpoint was not advanced.");
      }

      if (!Array.isArray(payload?.events) || !payload?.pagination ||
          !Number.isInteger(Number(payload.pagination.page)) ||
          !Number.isInteger(Number(payload.pagination.totalPages))) {
        throw new Error("JamBase response is missing the documented events/pagination structure. The sync checkpoint was not advanced.");
      }
      const events = payload.events;
      const removals = events.filter((item: any) =>
        ["deleted", "trashed", "merged"].includes(normalise(item?.deletionStatus))
      );
      for (const item of removals) {
        const identifier = String(item?.identifier || "").trim();
        if (identifier) await markRemoved(identifier);
      }

      const liveRows = await Promise.all(events
        .filter((item: any) => !item?.deletionStatus)
        .map(normalizeEvent));
      const upsertRows = liveRows.filter((item): item is Record<string, unknown> => item !== null);
      processedEvents += await upsertEvents(upsertRows);
      processedPages += 1;

      totalPages = Number(payload?.pagination?.totalPages || 0);
      const returnedPage = Number(payload?.pagination?.page || page);
      if (returnedPage >= totalPages) {
        if (isDelta) {
          checkpointToSave = runStart;
          page = 1;
        } else {
          page = 0;
        }
        break;
      }
      page = returnedPage + 1;
    }

    const patch: Record<string, unknown> = {
      last_page_at: now.toISOString(),
      last_success_at: now.toISOString(),
      last_error: null,
      sync_lock_until: null,
      records_upserted: Number(state.records_upserted || 0) + processedEvents
    };
    if (!isDelta) {
      if (page === 0) {
        patch.initial_sync_complete = true;
        patch.sync_mode = "incremental";
        patch.next_cursor = null;
        patch.initial_total_pages = totalPages;
        const initialCheckpoint = state.initial_checkpoint_at || runStart;
        patch.changes_since = Math.floor((Date.parse(initialCheckpoint) - 5 * 60 * 1000) / 1000);
        patch.updated_cursor = null;
        patch.last_changes_sync_at = null;
      } else {
        patch.next_cursor = String(page);
        patch.initial_total_pages = totalPages;
      }
    } else {
      if (checkpointToSave) {
        patch.changes_since = Math.floor(Date.parse(checkpointToSave) / 1000);
        patch.updated_cursor = null;
        patch.last_changes_sync_at = checkpointToSave;
      } else {
        patch.updated_cursor = String(page);
        patch.changes_since = from;
      }
    }
    patch.retry_after_at = null;
    await saveState(patch);
    return json({
      ok: true,
      provider: "jambase",
      syncMode: isDelta ? "changed-events" : "initial",
      apiPagesFetched: processedPages,
      musicEventsUpserted: processedEvents,
      nextPage: page || null,
      totalPages,
      initialSyncComplete: Boolean(patch.initial_sync_complete || alreadyComplete),
      checkpointAdvanced: Boolean(checkpointToSave),
      removalsComplete
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const retryAt = error instanceof ProviderRateLimitError ? error.retryAt : null;
    try {
      await saveState({
        last_error: message.slice(0, 1800),
        retry_after_at: retryAt,
        sync_lock_until: null
      });
    } catch (_) {}
    return json({ ok: false, error: message }, 502);
  } finally {
    if (lockAcquired) {
      try { await saveState({ sync_lock_until: null }); } catch (_) {}
    }
  }
});
