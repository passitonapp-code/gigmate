const json = (payload: unknown, status = 200) => new Response(JSON.stringify(payload), {
  status,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
});

const SUPABASE_URL = (Deno.env.get("SUPABASE_URL") || "").replace(/\/$/, "");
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
const INGEST_SECRET = Deno.env.get("EVENT_CATALOGUE_INGEST_SECRET") || "";
const ALL_EVENTS_KEY = Deno.env.get("ALL_EVENTS_API_KEY") || "";

function normalise(value: unknown): string {
  return String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

function dateOnly(value: unknown): string {
  const match = String(value || "").match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : "";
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

async function hash(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map(x => x.toString(16).padStart(2, "0")).join("");
}

function musicEvent(item: any, categories: string[]): boolean {
  const categoryText = normalise(categories.join(" "));
  if (/\b(music|concert|concerts|live music|music festival)\b/.test(categoryText)) return true;
  const searchable = normalise([
    item?.eventname,
    item?.description?.short,
    item?.description?.text,
    item?.organizer?.name
  ].join(" "));
  return /\b(live music|live band|concert|gig|dj set|dj night|music festival|music showcase|open mic|karaoke|club night|battle of the bands|album launch)\b/.test(searchable);
}

async function normaliseBatchEvent(item: any): Promise<Record<string, unknown> | null> {
  const providerId = String(item?.event_id || item?.id || "").trim();
  const title = String(item?.eventname || item?.title || "").trim();
  const startAt = String(item?.start_at || "").trim();
  const eventDate = dateOnly(startAt);
  if (!providerId || !title || !eventDate) return null;

  const venue = item?.venue && typeof item.venue === "object" ? item.venue : {};
  const categories = Array.isArray(item?.categories)
    ? item.categories.map((x: unknown) => String(x || "").trim()).filter(Boolean)
    : [];
  if (!musicEvent(item, categories)) return null;

  // AllEvents' published Batch Event schema has organizer, not a dedicated
  // performer field. Keep organizer distinct; do not label it as the artist.
  const artist = String(item?.artist || "").trim();
  const organizerName = String(item?.organizer?.name || "").trim();
  const organizerUrl = String(item?.organizer?.url || "").trim();
  const city = String(venue?.city || "").trim();
  const region = String(venue?.state || "").trim();
  const country = String(venue?.country || "").trim();
  const venueName = String(venue?.name || "").trim();
  const dedupeText = [
    normalise(title), normalise(artist), normalise(venueName),
    normalise(city), eventDate
  ].join("|");
  const description = String(item?.description?.short || item?.description?.text || "").trim();
  const priceText = String(item?.price?.label || "").trim();
  const statusText = normalise([item?.status, item?.label].join(" "));
  const status = /\b(cancelled|canceled)\b/.test(statusText) ? "cancelled" : "active";
  const startsAt = startAt && !Number.isNaN(Date.parse(startAt)) ? startAt : null;
  const updatedAt = item?.updated_at && !Number.isNaN(Date.parse(item.updated_at))
    ? new Date(item.updated_at).toISOString() : null;

  return {
    provider: "allevents",
    provider_event_id: providerId,
    dedupe_key: await hash(dedupeText),
    title,
    artist: artist || null,
    organizer_name: organizerName || null,
    organizer_url: organizerUrl || null,
    genre: categories.join(", ") || null,
    categories,
    venue: venueName || null,
    city: city || null,
    region: region || null,
    country: country || null,
    event_date: eventDate,
    starts_at: startsAt,
    local_time: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(startAt) ? startAt.slice(11, 16) : null,
    price_text: priceText || null,
    event_url: String(item?.event_url || "").trim() || null,
    ticket_url: String(item?.tickets?.ticket_url || "").trim() || null,
    description: description || null,
    image_url: String(item?.thumb_url || item?.banner_url || "").trim() || null,
    is_music: true,
    status,
    provider_updated_at: updatedAt,
    last_seen_at: new Date().toISOString()
  };
}

async function fetchBatch(cursor: string | null, updatedAfter: number | null): Promise<any> {
  const url = new URL("https://developer.allevents.in/v1/events/batch");
  url.searchParams.set("count", "1000");
  if (cursor) url.searchParams.set("next_cursor", cursor);
  if (updatedAfter !== null) url.searchParams.set("updated_after", String(updatedAfter));
  let response: Response;
  let raw = "";
  let payload: any = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    response = await fetch(url, {
      headers: { "X-API-Key": ALL_EVENTS_KEY, "Accept": "application/json" },
      signal: AbortSignal.timeout(45000)
    });
    raw = await response.text();
    try { payload = JSON.parse(raw); } catch {
      throw new Error("AllEvents batch endpoint returned non-JSON HTTP " + response.status + ": " + raw.slice(0, 350));
    }
    if (response.status === 429 || response.status === 503) {
      if (attempt === 0) {
        const retryHeader = Number(response.headers.get("Retry-After") || 0);
        const waitMs = Math.min(25000, Math.max(3000, retryHeader > 0 ? retryHeader * 1000 : 5000));
        await new Promise(resolve => setTimeout(resolve, waitMs));
        continue;
      }
      throw new Error("AllEvents remains rate-limited/unavailable after retry (HTTP " + response.status + ").");
    }
    break;
  }
  if (response!.status === 400 && cursor &&
      (payload?.code === "invalid_cursor" || /next_cursor is not valid/i.test(String(payload?.message || "")))) {
    return { invalidCursor: true, message: payload.message, code: payload.code };
  }
  if (!response!.ok) {
    throw new Error("AllEvents batch endpoint returned HTTP " + response!.status + ": " + String(payload?.message || payload?.code || raw).slice(0, 500));
  }
  if (Number(payload?.error || 0) > 0 && String(payload?.message || "") !== "END_OF_RESULTS") {
    throw new Error("AllEvents batch API error " + String(payload?.code || "unknown") + ": " + String(payload?.message || "No usable result."));
  }
  return payload;
}

async function upsertMusicEvents(rows: Record<string, unknown>[]): Promise<number> {
  let saved = 0;
  for (let offset = 0; offset < rows.length; offset += 200) {
    const chunk = rows.slice(offset, offset + 200);
    await db("gigmate_event_catalogue?on_conflict=provider,provider_event_id", "POST", chunk,
      "resolution=merge-duplicates,return=minimal");
    saved += chunk.length;
  }
  return saved;
}

async function saveState(patch: Record<string, unknown>): Promise<void> {
  await db("gigmate_event_sync_state?provider=eq.allevents", "PATCH",
    { ...patch, updated_at: new Date().toISOString() }, "return=minimal");
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok");
  if (request.method !== "POST") return json({ error: "Use POST." }, 405);

  if (!INGEST_SECRET || INGEST_SECRET.length < 32 ||
      request.headers.get("x-gigmate-ingest-secret") !== INGEST_SECRET) {
    return json({ error: "Not authorised." }, 401);
  }
  if (!SUPABASE_URL || !SERVICE_KEY) return json({ error: "Supabase service configuration is missing." }, 500);
  if (!ALL_EVENTS_KEY) {
    return json({
      ready: false,
      provider: "allevents",
      setupRequired: ["ALL_EVENTS_API_KEY"],
      message: "The AllEvents Enterprise batch key is not configured. No event provider requests were made."
    }, 412);
  }

  const now = new Date();
  const lockUntil = new Date(now.getTime() + 110000).toISOString();
  let lockAcquired = false;
  try {
    await db("gigmate_event_sync_state?on_conflict=provider", "POST",
      { provider: "allevents" }, "resolution=merge-duplicates,return=minimal");

    const lockFilter = new URLSearchParams();
    lockFilter.set("provider", "eq.allevents");
    lockFilter.set("or", "(sync_lock_until.is.null,sync_lock_until.lt." + now.toISOString() + ")");
    const locked = await db("gigmate_event_sync_state?" + lockFilter.toString(), "PATCH",
      { sync_lock_until: lockUntil, last_error: null }, "return=representation");
    if (!Array.isArray(locked) || locked.length === 0) {
      return json({ ok: true, skipped: true, reason: "Another event sync is already running." }, 200);
    }
    lockAcquired = true;

    const stateRows = await db("gigmate_event_sync_state?provider=eq.allevents&select=*");
    const state = Array.isArray(stateRows) ? stateRows[0] : null;
    if (!state) throw new Error("Could not read the AllEvents sync state after acquiring the lock.");

    let updatedAfter: number | null = null;
    let cursor: string | null = state.next_cursor || null;
    let isChangeSync = false;

    if (state.initial_sync_complete) {
      const lastChanges = state.last_changes_sync_at ? Date.parse(state.last_changes_sync_at) : 0;
      const changeSyncDue = Boolean(state.updated_cursor) ||
        !lastChanges || (now.getTime() - lastChanges > 24 * 60 * 60 * 1000);
      if (changeSyncDue) {
        isChangeSync = true;
        updatedAfter = Number(state.changes_since ||
          Math.floor((lastChanges > 0 ? lastChanges : now.getTime() - 7 * 24 * 60 * 60 * 1000) / 1000));
        cursor = state.updated_cursor || null;
      }
    }

    const payload = await fetchBatch(cursor, updatedAfter);
    if (payload.invalidCursor) {
      if (isChangeSync) {
        await saveState({ updated_cursor: null, changes_since: null, last_error: "AllEvents change cursor expired; restarting changed-event refresh." });
      } else {
        await saveState({ next_cursor: null, sync_mode: "initial", initial_sync_complete: false, last_error: "AllEvents catalogue cursor expired; restarting the initial sync." });
      }
      return json({ ok: true, resetCursor: true, message: "Provider cursor expired; this sync will restart from the beginning on the next run." }, 200);
    }

    const records = Array.isArray(payload?.data) ? payload.data : [];
    const normalised = (await Promise.all(records.map(normaliseBatchEvent)))
      .filter((row): row is Record<string, unknown> => row !== null);
    const upserted = await upsertMusicEvents(normalised);
    const ended = String(payload?.message || "") === "END_OF_RESULTS";
    const returnedCursor = String(payload?.next_cursor || "");

    const patch: Record<string, unknown> = {
      last_page_at: now.toISOString(),
      last_success_at: now.toISOString(),
      records_upserted: Number(state.records_upserted || 0) + upserted,
      last_error: null,
      sync_lock_until: null
    };

    if (isChangeSync) {
      if (ended) {
        patch.updated_cursor = null;
        patch.changes_since = null;
        patch.last_changes_sync_at = now.toISOString();
      } else if (returnedCursor) {
        patch.updated_cursor = returnedCursor;
        patch.changes_since = updatedAfter;
      }
    } else if (!state.initial_sync_complete) {
      if (ended) {
        patch.initial_sync_complete = true;
        patch.sync_mode = "incremental";
        patch.next_cursor = cursor;
      } else if (returnedCursor) {
        patch.next_cursor = returnedCursor;
      }
    } else if (ended) {
      // At END_OF_RESULTS the provider returns an empty next_cursor. Keep the
      // exact cursor sent in this request so the next sync starts at the tail.
      patch.next_cursor = cursor;
    } else if (returnedCursor) {
      patch.next_cursor = returnedCursor;
    }

    // Retain a short grace window for events whose local timezone is behind UTC.
    const pruneBefore = new Date(now.getTime() - 48 * 60 * 60 * 1000).toISOString().slice(0, 10);
    if (state.last_pruned_on !== new Date().toISOString().slice(0, 10)) {
      const deleteUrl = new URL(SUPABASE_URL + "/rest/v1/gigmate_event_catalogue");
      deleteUrl.searchParams.set("event_date", "lt." + pruneBefore);
      const deletion = await fetch(deleteUrl, {
        method: "DELETE",
        headers: { "apikey": SERVICE_KEY, "Authorization": "Bearer " + SERVICE_KEY },
        signal: AbortSignal.timeout(25000)
      });
      if (deletion.ok) patch.last_pruned_on = new Date().toISOString().slice(0, 10);
    }

    await saveState(patch);
    return json({
      ok: true,
      provider: "allevents",
      syncMode: isChangeSync ? "changed-events" : (state.initial_sync_complete ? "new-events" : "initial"),
      providerMessage: payload?.message || "",
      providerRecords: records.length,
      musicRecordsUpserted: upserted,
      initialSyncComplete: Boolean(patch.initial_sync_complete || state.initial_sync_complete),
      nextPagePending: !ended,
      creditsUsed: Number(payload?.credits_used || 0)
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    try { await saveState({ last_error: message.slice(0, 1800), sync_lock_until: null }); } catch (_) {}
    return json({ ok: false, error: message }, 502);
  } finally {
    if (lockAcquired) {
      try { await saveState({ sync_lock_until: null }); } catch (_) {}
    }
  }
});
