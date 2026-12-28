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
  let supabase = null, session = null, isSignup = false, toastTimer = null, avatarUrl = "", activeConversationId = null, activeConversationPartner = null, messagePollTimer = null;
  const pendingInvite = new URLSearchParams(location.search);

  function notify(message) {
    const node = $("toast"); node.textContent = message; node.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => node.classList.remove("show"), 3500);
  }
  function setMessage(id, message, kind) {
    const node = $(id); if (!node) return;
    node.textContent = message || ""; node.className = "form-message" + (kind ? " " + kind : "");
  }
  function navigateTo(viewId, updateHistory = true) {
    const target = $(viewId);
    if (!target || !target.classList.contains("app-view") || target.classList.contains("hidden")) return false;
    document.querySelectorAll(".app-view").forEach(view => view.classList.toggle("active", view.id === viewId));
    document.querySelectorAll(".home-only").forEach(view => view.classList.toggle("active", viewId === "home"));
    document.querySelectorAll(".main-nav a").forEach(link => {
      if (link.getAttribute("href") === "#" + viewId) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    if (updateHistory && location.hash !== "#" + viewId) {
      history.pushState({}, "", location.pathname + location.search + "#" + viewId);
    }
    window.scrollTo(0, 0);
    return true;
  }
  function showInitialView() {
    const requested = (location.hash || "#home").slice(1);
    if (!navigateTo(requested, false)) navigateTo("home", false);
  }
  function setAuthUi() {
    $("session-label").textContent = session?.user?.email || "Not signed in";
    $("logout-btn").classList.toggle("hidden", !session);
    $("save-profile-btn").disabled = !session;
    $("event-form").querySelectorAll("input,select,textarea,button").forEach(el => { if (el.id !== "cancel-edit-btn") el.disabled = !session; });
    $("profile-form").querySelectorAll("input,textarea,button").forEach(el => el.disabled = !session);
    $("my-events-section").classList.toggle("hidden", !session);
    if (!session) setMessage("profile-message", "Sign in to edit your profile.");
    if (session) {
      loadProfile().then(() => { loadCommunity(); loadInbox(); }).catch(() => { loadCommunity(); loadInbox(); });
      loadMyEvents();
    } else {
      if (messagePollTimer) clearInterval(messagePollTimer);
      messagePollTimer = null; activeConversationId = null; activeConversationPartner = null;
      loadCommunity(); loadInbox();
      $("dm-chat-heading").textContent = "Sign in to message other members";
      $("dm-chat-subtitle").textContent = "Your messages are private to the conversation participants.";
      $("dm-input").disabled = true; $("dm-send").disabled = true;
      $("dm-messages").innerHTML = '<p class="chat-empty">Your private conversations will appear here.</p>';
    }
  }
  function currentSearchDates() {
    const start = $("search-start").value || todayISO();
    const end = $("search-end").value || addDays(start, 30);
    return { start, end };
  }
  async function init() {
    $("search-start").value = todayISO(); $("search-end").value = addDays(todayISO(), 30);
    $("event-date").min = todayISO();
    if (!cfg.supabaseUrl || !cfg.supabasePublishableKey || !window.supabase?.createClient) {
      notify("Supabase configuration is missing. Check supabase-config.js.");
      setMessage("auth-message", "Supabase is not configured. Check supabase-config.js.", "error");
      bindUi(); showInitialView(); renderConfigWarning(); return;
    }
    supabase = window.supabase.createClient(cfg.supabaseUrl, cfg.supabasePublishableKey);
    bindUi(); showInitialView();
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
        navigateTo("discover");
        runSearch();
      });
    });
    document.addEventListener("click", event => {
      const anchor = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null;
      if (!anchor) return;
      const viewId = decodeURIComponent(anchor.getAttribute("href").slice(1));
      if ($(viewId)?.classList.contains("app-view")) {
        event.preventDefault();
        navigateTo(viewId);
      }
    });
    window.addEventListener("popstate", () => {
      const viewId = (location.hash || "#home").slice(1);
      if (!navigateTo(viewId, false)) navigateTo("home", false);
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
    $("profile-avatar-file").addEventListener("change", handleAvatarUpload);
    $("community-search-form").addEventListener("submit", (e) => { e.preventDefault(); loadCommunity(); });
    $("dm-form").addEventListener("submit", sendPrivateMessage);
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
    let { data, error } = await supabase.from("gigmate_profiles").select("display_name,bio,avatar_url").eq("id", session.user.id).maybeSingle();
    if (error) { setMessage("profile-message", "Could not load your profile: " + error.message, "error"); return; }
    if (!data) {
      const suggestedName = (session.user.email || "Gigmate member").split("@")[0].slice(0, 40);
      const created = await supabase.from("gigmate_profiles").upsert({ id: session.user.id, display_name: suggestedName }).select("display_name,bio,avatar_url").single();
      if (created.error) { setMessage("profile-message", created.error.message, "error"); return; }
      data = created.data;
    }
    $("profile-name").value = data.display_name || "";
    $("profile-bio").value = data.bio || "";
    avatarUrl = data.avatar_url || "";
    const preview = $("profile-avatar-preview");
    if (avatarUrl) { preview.src = avatarUrl; preview.classList.add("has-image"); }
    else { preview.removeAttribute("src"); preview.classList.remove("has-image"); }
    setMessage("profile-message", "Profile ready. Add a photo and save your changes.", "success");
  }
  async function handleAvatarUpload(e) {
    const file = e.target.files?.[0];
    if (!file || !session) return;
    if (!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      e.target.value = "";
      return setMessage("profile-message", "Choose a JPG, PNG or WebP image smaller than 5 MB.", "error");
    }
    setMessage("profile-message", "Uploading your profile picture…");
    const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
    const path = session.user.id + "/" + Date.now() + "." + extension;
    const { error: uploadError } = await supabase.storage.from("gigmate-avatars").upload(path, file, { contentType: file.type, cacheControl: "3600", upsert: false });
    if (uploadError) return setMessage("profile-message", "Photo upload failed: " + uploadError.message, "error");
    avatarUrl = supabase.storage.from("gigmate-avatars").getPublicUrl(path).data.publicUrl;
    const { error } = await supabase.from("gigmate_profiles").upsert({
      id: session.user.id, display_name: $("profile-name").value.trim(), bio: $("profile-bio").value.trim(),
      avatar_url: avatarUrl, updated_at: new Date().toISOString()
    });
    if (error) return setMessage("profile-message", "Photo uploaded, but profile save failed: " + error.message, "error");
    const preview = $("profile-avatar-preview"); preview.src = avatarUrl; preview.classList.add("has-image");
    setMessage("profile-message", "Profile picture updated.", "success");
    loadCommunity();
  }
  async function saveProfile(e) {
    e.preventDefault(); if (!session) return setMessage("profile-message", "Sign in first.", "error");
    const values = { id: session.user.id, display_name: $("profile-name").value.trim(), bio: $("profile-bio").value.trim(), avatar_url: avatarUrl || null, updated_at: new Date().toISOString() };
    const { error } = await supabase.from("gigmate_profiles").upsert(values);
    setMessage("profile-message", error ? error.message : "Profile saved.", error ? "error" : "success");
    if (!error) loadCommunity();
  }
  async function loadCommunity() {
    if (!supabase) return;
    const root = $("community-people");
    $("community-message").textContent = "Finding music people…";
    const term = $("community-search").value.trim().replace(/[%,()]/g, " ").slice(0, 50).toLowerCase();
    const [peopleResult, legacyResult, ownResult, followResult] = await Promise.all([
      supabase.from("gigmate_profiles").select("id,display_name,bio,avatar_url").neq("display_name", "").order("display_name").limit(200),
      supabase.from("profiles").select("id,display_name,username,home_city,country,avatar_url,bio").order("display_name").limit(200),
      session ? supabase.from("gigmate_profiles").select("id,display_name,bio,avatar_url").eq("id", session.user.id).maybeSingle() : Promise.resolve({ data: null, error: null }),
      session ? supabase.from("gigmate_follows").select("following_id").eq("follower_id", session.user.id) : Promise.resolve({ data: [], error: null })
    ]);
    if (peopleResult.error) { $("community-message").textContent = "Could not load members: " + peopleResult.error.message; return; }
    if (followResult.error) { $("community-message").textContent = "Could not load follows: " + followResult.error.message; return; }

    const merged = new Map();
    (peopleResult.data || []).forEach(person => merged.set(person.id, { ...person, searchNames: [person.display_name || ""] }));
    (legacyResult.data || []).forEach(oldProfile => {
      const person = merged.get(oldProfile.id) || {
        id: oldProfile.id,
        display_name: oldProfile.display_name || oldProfile.username || "Gigmate member",
        bio: oldProfile.bio || "",
        avatar_url: oldProfile.avatar_url || ""
      };
      person.searchNames = [
        ...(person.searchNames || []),
        oldProfile.display_name || "",
        oldProfile.username || "",
        oldProfile.home_city || "",
        oldProfile.country || ""
      ];
      if (!person.display_name) person.display_name = oldProfile.display_name || oldProfile.username || "Gigmate member";
      if (!person.bio) person.bio = oldProfile.bio || "";
      if (!person.avatar_url) person.avatar_url = oldProfile.avatar_url || "";
      person.username = oldProfile.username || "";
      merged.set(oldProfile.id, person);
    });
    if (ownResult.data && !merged.has(ownResult.data.id)) {
      merged.set(ownResult.data.id, { ...ownResult.data, searchNames: [ownResult.data.display_name || ""] });
    }

    const people = [...merged.values()].filter(person =>
      !term || (person.searchNames || [person.display_name]).join(" ").toLowerCase().includes(term)
    ).sort((a, b) => String(a.display_name || "").localeCompare(String(b.display_name || "")));
    const following = followResult.data || [];
    const followed = new Set(following.map(row => row.following_id));
    root.innerHTML = "";
    if (!people.length) {
      $("community-message").textContent = term ? "No members matched that name or username yet." : "No public profiles yet. Create your profile to be the first.";
      return;
    }
    $("community-message").textContent = people.length + " music fan" + (people.length === 1 ? "" : "s") + " in the community.";
    if (legacyResult.error) $("community-message").textContent += " Username search is temporarily unavailable.";
    people.forEach(person => {
      const isYou = !!session && person.id === session.user.id;
      const card = document.createElement("article"); card.className = "community-card" + (isYou ? " community-card-you" : "");
      const avatar = person.avatar_url
        ? '<img class="community-avatar" src="' + escapeHtml(safeUrl(person.avatar_url)) + '" alt="">'
        : '<div class="community-avatar community-avatar-empty" aria-hidden="true">G</div>';
      card.innerHTML = '<div class="community-card-head">' + avatar + '<div><h3>' + escapeHtml(person.display_name || "Gigmate member") + (isYou ? ' <span class="you-label">YOU</span>' : '') + '</h3><p class="community-bio">' + escapeHtml(person.bio || (isYou ? "This is your public Gigmate profile." : "Here for the live music.")) + '</p></div></div>';
      if (isYou) {
        const own = document.createElement("a"); own.href = "#account"; own.className = "button button-outline small"; own.textContent = "Edit your profile"; card.append(own);
      } else {
        const actions = document.createElement("div"); actions.className = "community-card-actions";
        const follow = document.createElement("button"); follow.type = "button";
        follow.className = "button " + (followed.has(person.id) ? "button-outline" : "button-primary") + " small";
        follow.textContent = session ? (followed.has(person.id) ? "Following ✓" : "Follow +") : "Sign in to follow";
        follow.disabled = !session;
        follow.addEventListener("click", () => toggleFollow(person.id, followed.has(person.id)));
        const message = document.createElement("button"); message.type = "button"; message.className = "button button-quiet small";
        message.textContent = "Message"; message.disabled = !session;
        message.addEventListener("click", () => startConversation(person));
        actions.append(follow, message); card.append(actions);
      }
      root.append(card);
    });
  }
  async function toggleFollow(userId, isFollowing) {
    if (!session) return notify("Sign in to follow other music fans.");
    const result = isFollowing
      ? await supabase.from("gigmate_follows").delete().eq("follower_id", session.user.id).eq("following_id", userId)
      : await supabase.from("gigmate_follows").insert({ follower_id: session.user.id, following_id: userId });
    if (result.error) return notify("Could not update follow: " + result.error.message);
    notify(isFollowing ? "You unfollowed this member." : "You're now following this member.");
    loadCommunity();
  }
  async function startConversation(person) {
    if (!session) return notify("Sign in to send private messages.");
    const { data, error } = await supabase.rpc("gigmate_start_conversation", { p_other_user_id: person.id });
    if (error) return notify("Could not start a conversation: " + error.message);
    await openConversation(data, person);
    await loadInbox();
    navigateTo("messages");
  }
  async function loadInbox() {
    const root = $("dm-inbox");
    if (!root || !supabase) return;
    if (!session) { root.innerHTML = '<p class="muted">Sign in to see your private messages.</p>'; return; }
    const userId = session.user.id;
    const { data: conversations, error } = await supabase.from("gigmate_conversations")
      .select("id,member_one,member_two,last_message_at,created_at")
      .or("member_one.eq." + userId + ",member_two.eq." + userId)
      .order("last_message_at", { ascending: false }).limit(50);
    if (error) { root.textContent = "Could not load inbox: " + error.message; return; }
    root.innerHTML = "";
    if (!conversations?.length) { root.innerHTML = '<p class="muted">No messages yet. Choose Message on a member profile to start a conversation.</p>'; return; }
    const partnerIds = conversations.map(row => row.member_one === userId ? row.member_two : row.member_one);
    const ids = conversations.map(row => row.id);
    const [{ data: profiles }, { data: recentMessages }] = await Promise.all([
      supabase.from("gigmate_profiles").select("id,display_name,avatar_url").in("id", partnerIds),
      supabase.from("gigmate_messages").select("conversation_id,body,sender_id,created_at").in("conversation_id", ids).order("created_at", { ascending: false }).limit(250)
    ]);
    const profileMap = new Map((profiles || []).map(row => [row.id, row]));
    const latestByConversation = new Map();
    (recentMessages || []).forEach(message => { if (!latestByConversation.has(message.conversation_id)) latestByConversation.set(message.conversation_id, message); });
    conversations.forEach(conversation => {
      const partnerId = conversation.member_one === userId ? conversation.member_two : conversation.member_one;
      const person = profileMap.get(partnerId) || { id: partnerId, display_name: "Gigmate member", avatar_url: "" };
      const latest = latestByConversation.get(conversation.id);
      const item = document.createElement("button"); item.type = "button";
      item.className = "inbox-item" + (activeConversationId === conversation.id ? " active" : "");
      const avatar = person.avatar_url
        ? '<img src="' + escapeHtml(safeUrl(person.avatar_url)) + '" alt="">'
        : '<span class="inbox-avatar-empty">G</span>';
      item.innerHTML = '<span class="inbox-avatar">' + avatar + '</span><span class="inbox-copy"><strong>' + escapeHtml(person.display_name || "Gigmate member") + '</strong><small>' + escapeHtml(latest ? latest.body.slice(0, 58) : "Conversation started") + '</small></span>';
      item.addEventListener("click", () => openConversation(conversation.id, person));
      root.append(item);
    });
  }
  async function openConversation(conversationId, person) {
    if (!session) return;
    activeConversationId = conversationId;
    activeConversationPartner = person;
    $("dm-chat-heading").textContent = person.display_name || "Private conversation";
    $("dm-chat-subtitle").textContent = "Private between you and this member";
    $("dm-input").disabled = false; $("dm-send").disabled = false;
    await loadMessages(true);
    loadInbox();
    if (messagePollTimer) clearInterval(messagePollTimer);
    messagePollTimer = setInterval(() => { if (session && activeConversationId === conversationId) loadMessages(false); }, 5000);
  }
  async function loadMessages(scrollToBottom = false) {
    if (!session || !activeConversationId) return;
    const root = $("dm-messages");
    const wasNearBottom = root.scrollHeight - root.scrollTop - root.clientHeight < 80;
    const { data, error } = await supabase.from("gigmate_messages")
      .select("id,sender_id,body,created_at")
      .eq("conversation_id", activeConversationId)
      .order("created_at", { ascending: true }).limit(300);
    if (error) { root.textContent = "Could not load messages: " + error.message; return; }
    root.innerHTML = "";
    if (!data?.length) root.innerHTML = '<p class="chat-empty">This is the beginning of your conversation. Say hello.</p>';
    (data || []).forEach(message => {
      const bubble = document.createElement("div");
      bubble.className = "chat-bubble" + (message.sender_id === session.user.id ? " mine" : " theirs");
      const when = new Date(message.created_at).toLocaleString();
      bubble.innerHTML = '<p>' + escapeHtml(message.body) + '</p><time>' + escapeHtml(when) + '</time>';
      root.append(bubble);
    });
    if (scrollToBottom || wasNearBottom) root.scrollTop = root.scrollHeight;
  }
  async function sendPrivateMessage(e) {
    e.preventDefault();
    if (!session || !activeConversationId) return notify("Choose a member to message first.");
    const body = $("dm-input").value.trim();
    if (!body) return;
    if (body.length > 2000) return notify("Messages must be 2,000 characters or less.");
    $("dm-send").disabled = true;
    const { error } = await supabase.from("gigmate_messages").insert({
      conversation_id: activeConversationId, sender_id: session.user.id, body
    });
    $("dm-send").disabled = false;
    if (error) return notify("Message could not be sent: " + error.message);
    $("dm-form").reset();
    await loadMessages(true);
    loadInbox();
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
    navigateTo("create");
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
    $("result-summary").textContent = "Searching event listings and community gigs…";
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
    const providerErrors = openResult.data?.errors || [];
    const requestError = openResult.error?.message || "";
    let msg = all.length
      ? all.length + " event" + (all.length === 1 ? "" : "s") + " found (" + start + " to " + end + ")."
      : "No events were returned (" + start + " to " + end + ").";
    const activeFilters = [locationName.toLowerCase() !== "anywhere" ? locationName : "", genreName].filter(Boolean);
    if (activeFilters.length) msg += " Filters: " + activeFilters.join(" · ") + ".";
    if (openResult.data?.setupRequired?.includes("Ticketmaster") && openResult.data?.setupRequired?.includes("SeatGeek")) {
      msg += " Major-artist tour search needs a provider key. SeatGeek is the alternative provider; Ticketmaster is optional.";
    } else if (openResult.data?.setupRequired?.includes("SeatGeek")) {
      msg += " SeatGeek is not configured; Ticketmaster is currently supplying any available major-tour results.";
    } else if (openResult.data?.setupRequired?.includes("Ticketmaster")) {
      msg += " Ticketmaster is not configured; SeatGeek is currently supplying any available major-tour results.";
    }
    if (providerErrors.length || requestError || communityError) {
      msg += " Some free event feeds are temporarily unavailable, so results may be incomplete.";
    }
    $("result-summary").textContent = msg;
  }
  function renderResults(events) {
    const root = $("results"); root.innerHTML = "";
    if (!events.length) { root.innerHTML = '<div class="empty-state"><span class="empty-icon">✳</span><h3>No matching listings came back.</h3><p>Try another artist, city or date range. The free feeds do not contain every event.</p></div>'; return; }
    events.forEach(ev => {
      const card = document.createElement("article"); card.className = "event-card"; card.dataset.source = ev.source;
      const sourceName = ev.source === "seatgeek" ? "SeatGeek" : ev.source === "ticketmaster" ? "Ticketmaster" : ev.source === "commusic" ? "Commusic Center" : ev.source === "classical" ? "Classical Concert Map" : ev.source === "malro" ? "MALRO open data" : ev.source === "lml" ? "Live Music Locator" : "Gigmate community";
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
    navigateTo("invite-event-panel");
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
    navigateTo("invite-event-panel");
  }
  init().catch(err => { console.error(err); notify("Gigmate could not finish starting. Check your Supabase setup."); });
})();