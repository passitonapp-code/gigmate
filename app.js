(function () {
  "use strict";
  const cfg = window.GIGMATE_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const todayISO = () => new Date().toISOString().slice(0, 10);
  const addDays = (date, days) => { const d = new Date(date + "T12:00:00"); d.setDate(d.getDate() + days); return d.toISOString().slice(0, 10); };
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  const safeUrl = (value) => { try { const u = new URL(value); return ["https:", "http:"].includes(u.protocol) ? u.href : ""; } catch (_) { return ""; } };
  function matchesLocationFilter(event, locationName) {
    const location = String(locationName || "").trim().toLowerCase();
    if (!location || location === "anywhere") return true;
    const terms = location.split(/[, ]+/).filter(Boolean);
    const haystack = [event.venue, event.city, event.region, event.country, event.description].join(" ").toLowerCase();
    return terms.every(term => haystack.includes(term));
  }
  function matchesGenreFilter(event, genreName) {
    const genre = String(genreName || "").trim().toLowerCase();
    if (!genre) return true;
    const key = genre.replace(/[^a-z0-9]/g, "");
    const aliases = {
      electronic: ["electronic", "techno", "house", "trance", "dnb", "drumbass", "electro", "edm"],
      edm: ["electronic", "techno", "house", "trance", "dnb", "drumbass", "electro", "edm"],
      drumbass: ["drumbass", "dnb"], dnb: ["drumbass", "dnb"],
      hiphop: ["hiphop", "rap"], rap: ["rap", "hiphop"],
      rb: ["rb", "rnb", "rhythmandblues", "soul"], rnb: ["rb", "rnb", "rhythmandblues", "soul"],
      indie: ["indie", "alternative"], alternative: ["alternative", "indie"],
      classical: ["classical", "orchestral", "opera", "chamber", "choral", "keyboard", "symphony"],
      orchestra: ["orchestra", "orchestral", "symphony", "classical"],
      orchestral: ["orchestral", "orchestra", "symphony", "classical"],
      chamber: ["chamber", "classical"], opera: ["opera", "classical"],
      choral: ["choral", "choir", "classical"]
    };
    const haystack = [event.genre, event.title, event.artist, event.description].join(" ").toLowerCase().replace(/[^a-z0-9]/g, "");
    return (aliases[key] || [key]).some(term => haystack.includes(term));
  }
  let supabase = null, session = null, isSignup = false, toastTimer = null;
  const pendingInvite = new URLSearchParams(location.search);

  function notify(message) {
    const node = $("toast"); node.textContent = message; node.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => node.classList.remove("show"), 3500);
  }
  function setMessage(id, message, kind) {
    const node = $(id); if (!node) return;
    node.textContent = message || ""; node.className = "form-message" + (kind ? " " + kind : "");
  }
  function setAuthUi() {
    $("session-label").textContent = session?.user?.email || "Not signed in";
    $("logout-btn").classList.toggle("hidden", !session);
    $("save-profile-btn").disabled = !session;
    $("event-form").querySelectorAll("input,select,textarea,button").forEach(el => { if (el.id !== "cancel-edit-btn") el.disabled = !session; });
    $("profile-form").querySelectorAll("input,textarea,button").forEach(el => el.disabled = !session);
    $("my-events-section").classList.toggle("hidden", !session);
    if (!session) setMessage("profile-message", "Sign in to edit your profile.");
    if (session) { loadProfile(); loadMyEvents(); }
  }
  function currentSearchDates() {
    const start = $("search-start").value || todayISO();
    const end = $("search-end").value || addDays(start, 6);
    return { start, end };
  }
  async function init() {
    $("search-start").value = todayISO(); $("search-end").value = addDays(todayISO(), 6);
    $("event-date").min = todayISO();
    if (!cfg.supabaseUrl || !cfg.supabasePublishableKey || !window.supabase?.createClient) {
      notify("Supabase configuration is missing. Check supabase-config.js.");
      setMessage("auth-message", "Supabase is not configured. Check supabase-config.js.", "error");
      bindUi(); renderConfigWarning(); return;
    }
    supabase = window.supabase.createClient(cfg.supabaseUrl, cfg.supabasePublishableKey);
    bindUi();
    const { data } = await supabase.auth.getSession();
    session = data.session; setAuthUi();
    supabase.auth.onAuthStateChange((_event, nextSession) => {
      session = nextSession; setAuthUi();
      if (session) setTimeout(() => redeemInviteFromUrl(), 0);
    });
    await processInviteIfPresent();
    if (location.hash === "#discover") runSearch();
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("./service-worker.js").catch(() => {});
  }
  function renderConfigWarning() {
    $("results").innerHTML = '<div class="empty-state"><h3>Almost ready.</h3><p>Complete the Supabase setup in START-HERE.md to activate accounts and event search.</p></div>';
  }
  function bindUi() {
    $("search-form").addEventListener("submit", (e) => { e.preventDefault(); runSearch(); });
    document.querySelectorAll(".city-chip").forEach(button => {
      button.addEventListener("click", () => {
        $("search-location").value = button.dataset.city || "anywhere";
        $("discover").scrollIntoView({ behavior: "smooth", block: "start" });
        runSearch();
      });
    });
    $("auth-form").addEventListener("submit", handleAuth);
    $("auth-mode-btn").addEventListener("click", () => {
      isSignup = !isSignup; $("auth-title").textContent = isSignup ? "Create your account" : "Welcome to Gigmate";
      $("auth-submit").textContent = isSignup ? "Create account ↗" : "Sign in ↗";
      $("auth-mode-btn").textContent = isSignup ? "Already have an account? Sign in" : "New to Gigmate? Create an account";
      $("auth-password").autocomplete = isSignup ? "new-password" : "current-password";
    });
    $("logout-btn").addEventListener("click", async () => { await supabase.auth.signOut(); notify("You have signed out."); });
    $("profile-form").addEventListener("submit", saveProfile);
    $("event-form").addEventListener("submit", saveEvent);
    $("cancel-edit-btn").addEventListener("click", resetEventForm);
  }
  async function handleAuth(e) {
    e.preventDefault(); if (!supabase) return;
    const email = $("auth-email").value.trim(), password = $("auth-password").value;
    $("auth-submit").disabled = true; setMessage("auth-message", "Working…");
    try {
      const redirectTo = location.origin + location.pathname + location.search;
      const result = isSignup
        ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } })
        : await supabase.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      if (isSignup && !result.data.session) setMessage("auth-message", "Account created. Check your email for the confirmation link, then come back and sign in.", "success");
      else { setMessage("auth-message", "You're signed in.", "success"); notify("Welcome to Gigmate."); }
    } catch (err) { setMessage("auth-message", err.message || "Could not sign in.", "error"); }
    finally { $("auth-submit").disabled = false; }
  }
  async function loadProfile() {
    if (!session) return;
    const { data, error } = await supabase.from("gigmate_profiles").select("display_name,bio").eq("id", session.user.id).maybeSingle();
    if (error) { setMessage("profile-message", "Profile table not ready. Run the SQL migration.", "error"); return; }
    $("profile-name").value = data?.display_name || "";
    $("profile-bio").value = data?.bio || "";
    setMessage("profile-message", "Profile ready.", "success");
  }
  async function saveProfile(e) {
    e.preventDefault(); if (!session) return setMessage("profile-message", "Sign in first.", "error");
    const values = { id: session.user.id, display_name: $("profile-name").value.trim(), bio: $("profile-bio").value.trim(), updated_at: new Date().toISOString() };
    const { error } = await supabase.from("gigmate_profiles").upsert(values);
    setMessage("profile-message", error ? error.message : "Profile saved.", error ? "error" : "success");
  }
  function eventPayload() {
    return {
      title: $("event-title").value.trim(), artist: $("event-artist").value.trim() || null, genre: $("event-genre").value.trim() || null,
      event_type: $("event-type").value, venue: $("event-venue").value.trim() || null, city: $("event-city").value.trim(),
      region: $("event-region").value.trim() || null, country: $("event-country").value.trim(), event_date: $("event-date").value,
      start_time: $("event-time").value || null, price_text: $("event-price").value.trim() || null,
      ticket_url: safeUrl($("event-link").value.trim()) || null, visibility: $("event-visibility").value,
      description: $("event-description").value.trim() || null, status: "published", updated_at: new Date().toISOString()
    };
  }
  async function saveEvent(e) {
    e.preventDefault();
    if (!session) return notify("Sign in before creating an event.");
    const id = $("event-id").value, payload = eventPayload(), address = $("event-address").value.trim();
    if (address && payload.visibility === "public") return setMessage("event-form-message", "For safety, change visibility to Invite-only or Private before adding an exact street address.", "error");
    if (!payload.ticket_url && $("event-link").value.trim()) return setMessage("event-form-message", "Enter a valid http or https link.", "error");
    $("save-event-btn").disabled = true; setMessage("event-form-message", "Saving…");
    try {
      let result;
      if (id) result = await supabase.from("gigmate_events").update(payload).eq("id", id).select("id").single();
      else result = await supabase.from("gigmate_events").insert({ ...payload, owner_id: session.user.id }).select("id").single();
      if (result.error) throw result.error;
      const eventId = result.data.id;
      $("event-id").value = eventId;
      if (address) {
        const detail = await supabase.from("gigmate_private_details").upsert({ event_id: eventId, exact_address: address, updated_at: new Date().toISOString() });
        if (detail.error) throw detail.error;
      } else if (id) {
        await supabase.from("gigmate_private_details").delete().eq("event_id", eventId);
      }
      resetEventForm(); setMessage("event-form-message", "Event saved.", "success"); notify("Your event has been saved."); await loadMyEvents(); await runSearch();
    } catch (err) { setMessage("event-form-message", err.message || "Could not save event.", "error"); }
    finally { $("save-event-btn").disabled = false; }
  }
  function resetEventForm() {
    $("event-form").reset(); $("event-id").value = ""; $("event-date").min = todayISO();
    $("event-country").value = "Australia"; $("event-form-title").textContent = "Create an event";
    $("save-event-btn").textContent = "Publish event ↗"; $("cancel-edit-btn").classList.add("hidden");
    setMessage("event-form-message", "");
  }
  async function loadMyEvents() {
    if (!session) return;
    const { data, error } = await supabase.from("gigmate_events").select("id,title,artist,city,event_date,visibility,event_type").eq("owner_id", session.user.id).order("event_date", { ascending: true }).limit(100);
    if (error) { $("my-events").textContent = "Unable to load your events. Check the database migration."; return; }
    $("my-events").innerHTML = "";
    if (!data?.length) { $("my-events").innerHTML = '<p class="muted">You have not created any events yet.</p>'; return; }
    data.forEach(ev => {
      const row = document.createElement("div"); row.className = "my-event-row";
      const info = document.createElement("div"); info.innerHTML = '<strong>' + escapeHtml(ev.title) + '</strong><small>' + escapeHtml(ev.event_date + " · " + ev.city + " · " + ev.visibility.replace("_", " ")) + '</small>';
      const actions = document.createElement("div"); actions.className = "row-actions";
      const edit = document.createElement("button"); edit.type = "button"; edit.className = "button button-outline small"; edit.textContent = "Edit"; edit.addEventListener("click", () => editEvent(ev.id));
      const remove = document.createElement("button"); remove.type = "button"; remove.className = "button button-quiet small"; remove.textContent = "Delete"; remove.addEventListener("click", () => deleteEvent(ev.id));
      actions.append(edit, remove);
      if (ev.visibility === "invite_only") {
        const invite = document.createElement("button"); invite.type = "button"; invite.className = "button button-primary small"; invite.textContent = "Generate invitation"; invite.addEventListener("click", () => createInvitation(ev.id)); actions.append(invite);
        const revoke = document.createElement("button"); revoke.type = "button"; revoke.className = "button button-quiet small"; revoke.textContent = "Revoke invites"; revoke.addEventListener("click", () => revokeInvitations(ev.id)); actions.append(revoke);
      }
      row.append(info, actions); $("my-events").append(row);
    });
  }
  async function editEvent(id) {
    const { data, error } = await supabase.from("gigmate_events").select("*").eq("id", id).single();
    if (error) return notify(error.message);
    const { data: privateData } = await supabase.from("gigmate_private_details").select("exact_address").eq("event_id", id).maybeSingle();
    $("event-id").value = data.id; $("event-title").value = data.title; $("event-artist").value = data.artist || ""; $("event-genre").value = data.genre || "";
    $("event-type").value = data.event_type; $("event-venue").value = data.venue || ""; $("event-city").value = data.city;
    $("event-region").value = data.region || ""; $("event-country").value = data.country; $("event-date").value = data.event_date;
    $("event-time").value = data.start_time || ""; $("event-price").value = data.price_text || ""; $("event-link").value = data.ticket_url || "";
    $("event-visibility").value = data.visibility; $("event-description").value = data.description || ""; $("event-address").value = privateData?.exact_address || "";
    $("event-form-title").textContent = "Edit your event"; $("save-event-btn").textContent = "Save changes ↗"; $("cancel-edit-btn").classList.remove("hidden");
    $("create").scrollIntoView({ behavior: "smooth" });
  }
  async function deleteEvent(id) {
    if (!confirm("Delete this event? This cannot be undone.")) return;
    const { error } = await supabase.from("gigmate_events").delete().eq("id", id);
    if (error) notify(error.message); else { notify("Event deleted."); loadMyEvents(); runSearch(); }
  }
  async function revokeInvitations(eventId) {
    if (!confirm("Revoke the current invitation and remove guest access for this event?")) return;
    const { error } = await supabase.rpc("gigmate_revoke_event_invites", { p_event_id: eventId });
    if (error) notify(error.message); else notify("Invitations revoked. Guests can no longer access this event.");
  }
  async function createInvitation(eventId) {
    const { data, error } = await supabase.rpc("gigmate_create_event_invite", { p_event_id: eventId, p_expires_in_days: 30, p_max_uses: 50 });
    if (error) return notify(error.message);
    const result = Array.isArray(data) ? data[0] : data;
    const link = location.origin + location.pathname + "?invite_event=" + encodeURIComponent(eventId) + "&code=" + encodeURIComponent(result.code);
    try { await navigator.clipboard.writeText(link); notify("Invitation link copied. Send it only to your guests."); }
    catch (_) { window.prompt("Copy this private invitation link:", link); }
  }
  async function runSearch() {
    if (!supabase) return;
    const { start, end } = currentSearchDates(), query = $("search-query").value.trim(), locationName = $("search-location").value.trim() || "anywhere", genreName = $("search-genre").value.trim();
    if (end < start) return notify("The end date must be on or after the start date.");
    $("result-summary").textContent = "Searching free event feeds and community listings…";
    $("results").innerHTML = '<div class="empty-state"><h3>Looking for good noise…</h3><p>Searching the selected sources.</p></div>';
    const openPromise = supabase.functions.invoke("search-open-events", { body: { query, location: locationName, genre: genreName, startDate: start, endDate: end } });
    let community = [];
    let communityError = null;
    const dbPromise = supabase.from("gigmate_events").select("id,title,artist,genre,event_type,venue,city,region,country,event_date,start_time,price_text,ticket_url,description,visibility")
      .eq("visibility", "public").eq("status", "published").gte("event_date", start).lte("event_date", end).order("event_date", { ascending: true }).limit(100);
    const [openResult, dbResult] = await Promise.all([openPromise, dbPromise]);
    if (dbResult.error) communityError = dbResult.error.message; else community = dbResult.data || [];
    const q = query.toLowerCase();
    community = community.filter(ev =>
      (!q || [ev.title, ev.artist, ev.genre, ev.venue, ev.city, ev.description].some(v => String(v || "").toLowerCase().includes(q))) &&
      matchesGenreFilter(ev, genreName) && matchesLocationFilter(ev, locationName)
    ).map(ev => ({ id: "community-" + ev.id, source: "community", title: ev.title, artist: ev.artist, genre: ev.genre, venue: ev.venue, city: ev.city, region: ev.region, country: ev.country, date: ev.event_date, time: ev.start_time, price: ev.price_text, url: ev.ticket_url, description: ev.description }));
    const openEvents = (openResult.data?.events || []).filter(ev => matchesGenreFilter(ev, genreName) && matchesLocationFilter(ev, locationName));
    const all = [...community, ...openEvents].sort((a,b) => String(a.date).localeCompare(String(b.date)) || String(a.time || "").localeCompare(String(b.time || "")));
    renderResults(all);
    const errors = openResult.error ? openResult.error.message : (openResult.data?.errors || []).join(" ");
    let msg = all.length + " event" + (all.length === 1 ? "" : "s") + " found (" + start + " to " + end + ").";
    const activeFilters = [locationName.toLowerCase() !== "anywhere" ? locationName : "", genreName].filter(Boolean);
    if (activeFilters.length) msg += " Filters: " + activeFilters.join(" · ") + ".";
    if (errors || communityError) msg += " Some source(s) did not respond; " + [errors, communityError].filter(Boolean).join(" ");
    $("result-summary").textContent = msg;
  }
  function renderResults(events) {
    const root = $("results"); root.innerHTML = "";
    if (!events.length) { root.innerHTML = '<div class="empty-state"><span class="empty-icon">✳</span><h3>No matching listings came back.</h3><p>Try another artist, city or date range. The free feeds do not contain every event.</p></div>'; return; }
    events.forEach(ev => {
      const card = document.createElement("article"); card.className = "event-card"; card.dataset.source = ev.source;
      const sourceName = ev.source === "stung" ? "StungEvents" : ev.source === "commusic" ? "Commusic Center" : ev.source === "classical" ? "Classical Concert Map" : ev.source === "malro" ? "MALRO open data" : ev.source === "lml" ? "Live Music Locator" : "Gigmate community";
      const location = [ev.venue, ev.city, ev.region, ev.country].filter(Boolean).join(" · ");
      const dateText = ev.date ? new Date(ev.date + "T12:00:00").toLocaleDateString(undefined, { weekday:"short", day:"numeric", month:"short", year:"numeric" }) : "Date TBA";
      const link = safeUrl(ev.url);
      card.innerHTML = '<div class="event-card-top"></div><div class="event-card-body"><div class="event-meta"><span>' + escapeHtml(dateText + (ev.time ? " · " + ev.time : "")) + '</span><span class="source-tag">' + escapeHtml(sourceName) + '</span></div><h3>' + escapeHtml(ev.title || "Untitled event") + '</h3>' + (ev.artist ? '<p class="event-artist">' + escapeHtml(ev.artist) + '</p>' : '') + (ev.genre ? '<p class="event-detail event-genre">GENRE · ' + escapeHtml(ev.genre) + '</p>' : '') + '<p class="event-detail">' + escapeHtml(location || "Location not supplied") + '</p><p class="event-detail">' + escapeHtml(ev.price || "") + '</p><div class="event-card-bottom"><span class="event-detail">' + escapeHtml((ev.description || "").slice(0, 95)) + '</span>' + (link ? '<a href="' + escapeHtml(link) + '" target="_blank" rel="noopener noreferrer">EVENT INFO ↗</a>' : '<span class="event-detail">No external link</span>') + '</div></div>';
      root.append(card);
    });
  }
  async function processInviteIfPresent() {
    if (!pendingInvite.get("invite_event") || !pendingInvite.get("code")) return;
    $("invite-event-panel").classList.remove("hidden");
    $("invite-event-content").textContent = session ? "Checking your invitation…" : "You have an invitation. Sign in or create your Gigmate account above, then this page will redeem the code.";
    if (session) await redeemInviteFromUrl();
  }
  async function redeemInviteFromUrl() {
    const eventId = pendingInvite.get("invite_event"), code = pendingInvite.get("code");
    if (!eventId || !code || !session || !supabase) return;
    $("invite-event-panel").classList.remove("hidden");
    $("invite-event-content").textContent = "Checking your invitation…";
    const { error } = await supabase.rpc("gigmate_redeem_event_invite", { p_event_id: eventId, p_code: code });
    if (error) { $("invite-event-content").textContent = "Invitation could not be accepted: " + error.message; return; }
    const { data: event, error: eventError } = await supabase.from("gigmate_events").select("*").eq("id", eventId).single();
    if (eventError) { $("invite-event-content").textContent = "You were accepted, but the event could not be loaded: " + eventError.message; return; }
    const { data: detail } = await supabase.from("gigmate_private_details").select("exact_address").eq("event_id", eventId).maybeSingle();
    $("invite-event-content").innerHTML = '<div class="event-meta"><span>INVITATION ACCEPTED</span><span class="source-tag">Gigmate private event</span></div><h3>' + escapeHtml(event.title) + '</h3><p>' + escapeHtml([event.artist, event.event_date, event.start_time, event.venue, event.city, event.region, event.country].filter(Boolean).join(" · ")) + '</p><p>' + escapeHtml(event.description || "") + '</p>' + (detail?.exact_address ? '<p><strong>Private address:</strong> ' + escapeHtml(detail.exact_address) + '</p>' : '') + '<p class="form-hint">This event is visible to your signed-in account because you redeemed its invitation.</p>';
    history.replaceState({}, "", location.pathname + location.hash);
    pendingInvite.delete("invite_event"); pendingInvite.delete("code");
    $("invite-event-panel").scrollIntoView({ behavior: "smooth" });
  }
  init().catch(err => { console.error(err); notify("Gigmate could not finish starting. Check your Supabase setup."); });
})();