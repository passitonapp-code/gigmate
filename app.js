(function () {
  "use strict";
  const cfg = window.GIGMATE_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  let activeSearchSignature = "";
  let activeSearchEvents = [];
  let activeSearchPage = 1;
  let activeSearchHasMore = false;
  let activeSpecialsPage = 1;
  let activeSpecialsOffers = [];
  const localDateISO = (date) => date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
  const todayISO = () => localDateISO(new Date());
  const addDays = (date, days) => { const d = new Date(date + "T12:00:00"); d.setDate(d.getDate() + days); return localDateISO(d); };
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  const safeUrl = (value) => { try { const u = new URL(value); return ["https:", "http:"].includes(u.protocol) ? u.href : ""; } catch (_) { return ""; } };
  function matchesLocationFilter(event, locationName) {
    const location = String(locationName || "").trim().toLowerCase();
    if (!location || location === "anywhere") return true;
    const haystack = [event.venue, event.city, event.region, event.country, event.description].join(" ").toLowerCase();
    const aliases = {
      usa: ["usa", "us", "united states", "united states of america"],
      us: ["usa", "us", "united states", "united states of america"],
      "united states": ["united states", "united states of america", "usa", "us"],
      uk: ["uk", "gb", "united kingdom", "great britain"],
      gb: ["gb", "uk", "united kingdom", "great britain"],
      "united kingdom": ["united kingdom", "great britain", "uk", "gb"],
      australia: ["australia", "au"], au: ["australia", "au"], qld: ["qld", "queensland"], queensland: ["queensland", "qld"],
      "new zealand": ["new zealand", "nz"], nz: ["new zealand", "nz"],
      japan: ["japan", "jp"], jp: ["japan", "jp"],
      singapore: ["singapore", "sg"], sg: ["singapore", "sg"],
      canada: ["canada", "ca"], ca: ["canada", "ca"],
      germany: ["germany", "de"], de: ["germany", "de"],
      france: ["france", "fr"], fr: ["france", "fr"]
    };
    const terms = location.split(/[, ]+/).filter(Boolean);
    return terms.every(term => (aliases[term] || [term]).some(alias => haystack.includes(alias)));
  }
  function matchesGenreFilter(event, genreName) {
    const genre = String(genreName || "").trim().toLowerCase();
    if (!genre) return true;
    const key = genre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
    const aliases = {
      rock: ["rock", "classic rock", "hard rock", "alternative rock", "indie rock", "punk rock", "progressive rock", "grunge", "rockabilly"],
      classicrock: ["classic rock", "rock", "rock and roll"],
      metal: ["metal", "heavy metal", "metalcore", "death metal", "black metal", "thrash metal", "power metal"],
      punk: ["punk", "punk rock", "post punk", "pop punk", "hardcore punk", "ska punk"],
      hardcore: ["hardcore", "hardcore punk", "metalcore", "post hardcore"],
      indiealternative: ["indie", "indie rock", "indie pop", "alternative", "alternative rock", "alt rock"],
      indie: ["indie", "indie rock", "indie pop", "alternative"],
      alternative: ["alternative", "alternative rock", "alt rock", "indie"],
      pop: ["pop music", "synth pop", "synthpop", "k pop", "j pop", "dance pop", "pop punk"],
      electronicdance: ["electronic", "techno", "house", "trance", "drum and bass", "dnb", "edm", "electro", "breakbeat", "dance music"],
      electronic: ["electronic", "techno", "house", "trance", "drum and bass", "dnb", "edm", "electro"],
      hiphoprap: ["hip hop", "rap", "trap", "grime"],
      hiphop: ["hip hop", "rap", "trap", "grime"],
      rap: ["hip hop", "rap", "trap", "grime"],
      rbsoul: ["r and b", "r b", "rnb", "rhythm and blues", "soul", "neo soul"],
      rb: ["r and b", "r b", "rnb", "rhythm and blues", "soul"],
      jazzblues: ["jazz", "bebop", "smooth jazz", "jazz fusion", "blues", "delta blues", "chicago blues"],
      jazz: ["jazz", "bebop", "smooth jazz", "jazz fusion", "big band", "swing"],
      blues: ["blues", "delta blues", "chicago blues"],
      countryfolk: ["country", "americana", "bluegrass", "alt country", "folk", "indie folk", "folk rock"],
      country: ["country", "americana", "bluegrass", "alt country"],
      folk: ["folk", "indie folk", "folk rock", "americana", "bluegrass"],
      reggaeska: ["reggae", "dancehall", "dub", "roots reggae", "ska", "ska punk"],
      reggae: ["reggae", "dancehall", "dub", "roots reggae"],
      ska: ["ska", "ska punk", "2 tone"]
    };
    const haystack = " " + [event.genre, event.title, event.artist, event.description]
      .map(value => String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""))
      .join(" ").replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim() + " ";
    const classicActs = ["ac dc","aerosmith","alice cooper","billy joel","bob seger","boston","bruce springsteen","creedence clearwater revival","david bowie","deep purple","def leppard","dire straits","eagles","fleetwood mac","foreigner","guns n roses","journey","kiss","led zeppelin","lynyrd skynyrd","neil young","pink floyd","queen","rolling stones","rush","santana","scorpions","status quo","the cars","the kinks","the police","the who","tom petty","toto","van halen","zz top"];
    if (key === "classicrock" && classicActs.some(act => haystack.includes(" " + act + " "))) return true;
    if (key === "rock" && / rock climbing | rock fishing | rock pool /.test(haystack)) return false;
    const terms = aliases[key] || [genre];
    return terms.some(term => {
      const normalized = term.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      return haystack.includes(" " + normalized + " ");
    });
  }
  let supabase = null, session = null, isSignup = false, toastTimer = null, avatarUrl = "", activeConversationId = null, activeConversationPartner = null, messagePollTimer = null;
  const GIGMATE_OWNER_ID = "3bb7e59d-77cf-4978-b541-e75bb517ba21";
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
    document.querySelectorAll(".main-nav a, .mobile-tabbar a").forEach(link => {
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
    const ownerInbox = $("ad-enquiries-admin");
    const isGigmateOwner = !!session && session.user.id === GIGMATE_OWNER_ID;
    if (ownerInbox) ownerInbox.classList.toggle("hidden", !isGigmateOwner);
    if (isGigmateOwner) loadAdvertiserInbox();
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
  function syncSearchDateBounds() {
    const from = $("search-start");
    const to = $("search-end");
    if (!from || !to) return;
    if (from.value && to.value && from.value > to.value) {
      const earlier = to.value;
      to.value = from.value;
      from.value = earlier;
    }
    to.min = from.value || todayISO();
    from.max = to.value || "";
  }
  function currentSearchDates() {
    syncSearchDateBounds();
    const start = $("search-start").value || todayISO();
    const end = $("search-end").value || addDays(start, 365);
    return { start, end };
  }
  async function init() {
    $("search-start").value = todayISO(); $("search-end").value = addDays(todayISO(), 365);
    syncSearchDateBounds();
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
      if (session) setTimeout(() => processInviteIfPresent(), 0);
    });
    await processInviteIfPresent();
    if (location.hash === "#discover") runSearch().catch(showSearchFailure);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("./service-worker.js").catch(() => {});
  }
  function renderConfigWarning() {
    $("results").innerHTML = '<div class="empty-state"><h3>Almost ready.</h3><p>Complete the Supabase setup in START-HERE.md to activate accounts and event search.</p></div>';
  }
  function bindUi() {
    $("search-form").addEventListener("submit", (e) => { e.preventDefault(); runSearch().catch(showSearchFailure); });
    $("search-start").addEventListener("change", syncSearchDateBounds);
    $("search-end").addEventListener("change", syncSearchDateBounds);
    document.querySelectorAll(".city-chip").forEach(button => {
      button.addEventListener("click", () => {
        $("search-location").value = button.dataset.city || "anywhere";
        navigateTo("discover");
        runSearch().catch(showSearchFailure);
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
    $("member-profile-close").addEventListener("click", closeMemberProfile);
    $("member-profile-backdrop").addEventListener("click", closeMemberProfile);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !$("member-profile-modal").hidden) closeMemberProfile();
    });
    $("dm-form").addEventListener("submit", sendPrivateMessage);
    $("event-form").addEventListener("submit", saveEvent);
    $("invite-password-form").addEventListener("submit", (e) => { e.preventDefault(); redeemInviteFromUrl(); });
    $("specials-search-form").addEventListener("submit", searchVenueSpecialsFromInput);
    $("use-my-location").addEventListener("click", findNearbyVenueSpecials);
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
    loadCommunityEvents(term);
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
      const actions = document.createElement("div"); actions.className = "community-card-actions";
      const view = document.createElement("button"); view.type = "button";
      view.className = "button button-outline small";
      view.textContent = "View profile";
      view.addEventListener("click", () => openMemberProfile(person));
      actions.append(view);
      if (isYou) {
        const own = document.createElement("a"); own.href = "#account"; own.className = "button button-quiet small";
        own.textContent = "Edit your profile"; actions.append(own);
      } else {
        const follow = document.createElement("button"); follow.type = "button";
        follow.className = "button " + (followed.has(person.id) ? "button-outline" : "button-primary") + " small";
        follow.textContent = session ? (followed.has(person.id) ? "Following ✓" : "Follow +") : "Sign in to follow";
        follow.disabled = !session;
        follow.addEventListener("click", () => toggleFollow(person.id, followed.has(person.id)));
        const message = document.createElement("button"); message.type = "button"; message.className = "button button-quiet small";
        message.textContent = "Message"; message.disabled = !session;
        message.addEventListener("click", () => startConversation(person));
        actions.append(follow, message);
      }
      card.append(actions);
      root.append(card);
    });
  }

  function openMemberProfile(person) {
    const modal = $("member-profile-modal");
    const content = $("member-profile-content");
    const actions = $("member-profile-actions");
    if (!modal || !content || !actions || !person) return;

    const isYou = !!session && person.id === session.user.id;
    content.innerHTML = "";
    actions.innerHTML = "";

    const heading = document.createElement("div");
    heading.className = "member-profile-heading";
    const avatarUrl = safeUrl(person.avatar_url);
    if (avatarUrl) {
      const image = document.createElement("img");
      image.className = "member-profile-avatar";
      image.src = avatarUrl;
      image.alt = "";
      heading.append(image);
    } else {
      const fallback = document.createElement("div");
      fallback.className = "member-profile-avatar member-profile-avatar-empty";
      fallback.setAttribute("aria-hidden", "true");
      fallback.textContent = "G";
      heading.append(fallback);
    }

    const identity = document.createElement("div");
    identity.className = "member-profile-identity";
    const name = document.createElement("h3");
    name.id = "member-profile-name";
    name.textContent = person.display_name || "Gigmate member";
    identity.append(name);
    if (person.username) {
      const handle = document.createElement("p");
      handle.className = "member-profile-handle";
      handle.textContent = "@" + String(person.username).replace(/^@+/, "");
      identity.append(handle);
    }
    heading.append(identity);
    content.append(heading);

    const bio = document.createElement("p");
    bio.className = "member-profile-bio";
    bio.textContent = String(person.bio || "").trim() || "This member hasn't added a bio yet.";
    content.append(bio);

    const place = [person.home_city, person.country].map(value => String(value || "").trim()).filter(Boolean).join(", ");
    if (place) {
      const location = document.createElement("p");
      location.className = "member-profile-location";
      location.textContent = "♫ " + place;
      content.append(location);
    }

    if (isYou) {
      const edit = document.createElement("a");
      edit.href = "#account";
      edit.className = "button button-primary";
      edit.textContent = "Edit your profile";
      edit.addEventListener("click", closeMemberProfile);
      actions.append(edit);
    } else {
      const message = document.createElement("button");
      message.type = "button";
      message.className = "button button-primary";
      message.textContent = session ? "Send a message" : "Sign in to message";
      message.disabled = !session;
      message.addEventListener("click", () => {
        closeMemberProfile();
        startConversation(person);
      });
      actions.append(message);
    }

    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("member-profile-open");
    $("member-profile-close")?.focus();
  }

  function closeMemberProfile() {
    const modal = $("member-profile-modal");
    if (!modal) return;
    modal.hidden = true;
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("member-profile-open");
  }

  async function loadCommunityEvents(term = "") {
    const root = $("community-events");
    if (!root || !supabase) return;
    const columns = "id,owner_id,title,artist,genre,event_type,venue,city,region,country,event_date,start_time,price_text,ticket_url,description,visibility";
    const { data, error } = await supabase.from("gigmate_events").select(columns)
      .eq("status", "published").eq("visibility", "public").gte("event_date", todayISO())
      .order("event_date", { ascending: true }).limit(100);
    if (error) {
      $("community-events-message").textContent = "Community events could not be loaded: " + error.message;
      root.innerHTML = "";
      return;
    }
    const needle = String(term || "").toLowerCase();
    const events = (data || []).filter(ev =>
      !needle || [ev.title, ev.artist, ev.genre, ev.venue, ev.city, ev.region, ev.country, ev.description]
        .some(value => String(value || "").toLowerCase().includes(needle))
    );
    root.innerHTML = "";
    if (!events.length) {
      $("community-events-message").textContent = needle
        ? "No community events matched that search."
        : "No upcoming member-created events yet. Post your gig in Host an event and it will appear here when set to Public.";
      return;
    }
    $("community-events-message").textContent = events.length + " upcoming community event" + (events.length === 1 ? "" : "s") + ".";
    events.forEach(ev => {
      const own = !!session && ev.owner_id === session.user.id;
      const visibilityLabel = ev.visibility === "public" ? "Public event" : (ev.visibility === "invite_only" ? "Invite-only" : "Private · only visible to you");
      const link = safeUrl(ev.ticket_url);
      const card = document.createElement("article");
      card.className = "community-event-card";
      card.innerHTML = '<div class="event-meta"><span>' + escapeHtml(new Date(ev.event_date + "T12:00:00").toLocaleDateString(undefined,{weekday:"short",day:"numeric",month:"short",year:"numeric"}) + (ev.start_time ? " · " + String(ev.start_time).slice(0,5) : "")) + '</span><span class="source-tag">' + escapeHtml(visibilityLabel) + '</span></div>' +
        '<h4>' + escapeHtml(ev.title) + '</h4>' +
        (ev.artist ? '<p class="event-artist">' + escapeHtml(ev.artist) + '</p>' : '') +
        '<p class="event-detail">' + escapeHtml([ev.venue,ev.city,ev.region,ev.country].filter(Boolean).join(" · ")) + '</p>' +
        (ev.price_text ? '<p class="event-detail">' + escapeHtml(ev.price_text) + '</p>' : '') +
        (ev.description ? '<p class="event-detail">' + escapeHtml(String(ev.description).slice(0,180)) + '</p>' : '') +
        '<div class="community-event-footer">' + (link ? '<a class="text-link" href="' + escapeHtml(link) + '" target="_blank" rel="noopener noreferrer">Event details ↗</a>' : '<span class="muted small-copy">Posted by a Gigmate member</span>') +
        (own ? '<a class="button button-quiet small" href="#create">Manage event</a>' : '') + '</div>';
      root.append(card);
    });
  }

  function appendExternalSpecialDirectories(root) {
    const wrap = document.createElement("div");
    wrap.className = "nearby-special-directory-links";
    const heading = document.createElement("p");
    heading.textContent = "Browse more live food & drink specials:";
    wrap.append(heading);
    [
      { label: "I'm Keen", url: "https://imkeen.com.au/" },
      { label: "Eat Drink Cheap", url: "https://www.eatdrinkcheap.com.au/" },
      { label: "The Happiest Hour", url: "https://thehappiesthour.com/" }
    ].forEach(item => {
      const link = document.createElement("a");
      link.className = "text-link";
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = item.label + " ↗";
      wrap.append(link);
    });
    root.append(wrap);
  }

  async function renderVenueSpecialSearch(locationText, page = 1, append = false) {
    const root = $("venue-specials");
    const message = $("venue-specials-message");
    const place = String(locationText || "").trim();
    if (!place) {
      message.textContent = "Enter a city or suburb to see actual local offers.";
      root.innerHTML = "";
      return;
    }
    if (!supabase) {
      message.textContent = "The specials service is unavailable until Gigmate connects to Supabase.";
      root.innerHTML = "";
      return;
    }
    if (!append) {
      activeSpecialsPage = 1;
      activeSpecialsOffers = [];
      root.innerHTML = '<div class="specials-start">Loading current venue offers and checking their published sources…</div>';
    } else {
      const loadButton = root.querySelector(".specials-load-more");
      if (loadButton) { loadButton.disabled = true; loadButton.textContent = "Loading more offers…"; }
    }
    message.textContent = "Finding current food and drink specials in " + place + "…";

    const { data, error } = await supabase.functions.invoke("search-nearby-specials", {
      body: { location: place, page }
    });
    if (error) {
      root.innerHTML = '<div class="specials-start">The verified offers feed could not be reached. Please try again.</div>';
      message.textContent = await invokeErrorMessage(error);
      return;
    }
    if (data?.error && !Array.isArray(data?.offers)) {
      root.innerHTML = '<div class="specials-start">' + escapeHtml(data.error) + '</div>';
      message.textContent = data.error;
      return;
    }
    if (data?.error && Array.isArray(data?.offers) && !data.offers.length && !data.city) {
      const supported = Array.isArray(data.supportedCities) ? data.supportedCities.join(", ") : "";
      root.innerHTML = '<div class="specials-start"><strong>No verified offers feed for ' + escapeHtml(place) +
        ' yet.</strong><p>' + escapeHtml(data.error) + '</p>' +
        (supported ? '<p class="specials-supported">Currently indexed cities: ' + escapeHtml(supported) + '.</p>' : '') +
        '</div>';
      message.textContent = "No source-verified deals are indexed for this location.";
      return;
    }

    const received = Array.isArray(data?.offers) ? data.offers : [];
    const unique = new Map();
    for (const offer of (append ? [...activeSpecialsOffers, ...received] : received)) {
      unique.set(String(offer.id), offer);
    }
    activeSpecialsOffers = [...unique.values()];
    activeSpecialsPage = Number(data?.page || page);

    if (!append) root.innerHTML = "";
    if (!activeSpecialsOffers.length) {
      root.innerHTML = '<div class="specials-start"><strong>No current verified food or drink specials found in ' +
        escapeHtml(data?.city?.name || place) + '.</strong><p>Gigmate only displays offers with an official source, current validity dates and a recent source check. It will not fill this space with search links or invented deals.</p></div>';
    } else {
      // Only add the new offers when loading another page. On a fresh search,
      // render the full list returned by the first response.
      const toRender = append ? received : activeSpecialsOffers;
      toRender.forEach(offer => {
        const card = document.createElement("article");
        card.className = "venue-special-card actual-special-card";
        const priceText = offer.price != null && Number.isFinite(Number(offer.price))
          ? new Intl.NumberFormat(undefined, { style: "currency", currency: offer.currency || "AUD", maximumFractionDigits: 2 }).format(Number(offer.price))
          : (offer.discountPercent != null ? Number(offer.discountPercent) + "% off" : "");
        const details = [offer.serving, offer.priceBasis && offer.priceBasis !== "nett" ? offer.priceBasis : ""].filter(Boolean).join(" · ");
        const locationLine = [offer.area, offer.address].filter(Boolean).join(" · ");
        const checked = offer.lastChecked
          ? "Source checked " + new Date(offer.lastChecked).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
          : "Official venue source";
        const source = safeUrl(offer.sourceUrl);
        const website = safeUrl(offer.venueWebsite);
        card.innerHTML =
          '<div class="special-offer-meta"><span class="special-kicker">✓ OFFICIAL SOURCE CHECKED</span>' +
          (offer.category ? '<span class="special-category">' + escapeHtml(offer.category) + '</span>' : '') + '</div>' +
          '<h4>' + escapeHtml(offer.venueName || "Local venue") + '</h4>' +
          '<p class="special-offer-location">' + escapeHtml(locationLine || data?.city?.name || place) + '</p>' +
          '<div class="actual-offer-title">' + escapeHtml(offer.title || "Current special") + '</div>' +
          (priceText ? '<div class="actual-offer-price">' + escapeHtml(priceText) + (details ? '<small>' + escapeHtml(details) + '</small>' : '') + '</div>' : '') +
          (offer.description ? '<p class="special-offer-description">' + escapeHtml(offer.description) + '</p>' : '') +
          (offer.schedule ? '<p class="special-offer-schedule"><strong>When:</strong> ' + escapeHtml(offer.schedule) + '</p>' : '') +
          (offer.conditions?.length ? '<p class="special-offer-conditions">' + escapeHtml(offer.conditions.join(" · ")) + '</p>' : '') +
          (offer.validUntil ? '<p class="special-offer-conditions">Valid until ' + escapeHtml(new Date(offer.validUntil + "T12:00:00").toLocaleDateString()) + '</p>' : '') +
          '<div class="special-offer-footer"><small>' + escapeHtml(checked) + '</small>' +
          (source ? '<a href="' + escapeHtml(source) + '" target="_blank" rel="noopener noreferrer">Offer source ↗</a>' : '') +
          (website && website !== source ? '<a href="' + escapeHtml(website) + '" target="_blank" rel="noopener noreferrer">Venue website ↗</a>' : '') +
          '</div>';
        root.append(card);
      });
    }

    const hasMore = Boolean(data?.hasMore);
    if (hasMore) {
      const footer = document.createElement("div");
      footer.className = "specials-pagination";
      const button = document.createElement("button");
      button.type = "button";
      button.className = "button button-quiet specials-load-more";
      button.textContent = "Load more venue specials";
      button.addEventListener("click", () => renderVenueSpecialSearch(place, activeSpecialsPage + 1, true));
      footer.append(button);
      root.append(footer);
    }
    const cityName = data?.city?.name || place;
    const count = activeSpecialsOffers.length;
    message.textContent = count
      ? count + " current official-source food and drink offers shown for " + cityName +
        (data?.area ? " · " + data.area : "") + ". Prices, times and source-check dates are shown on each card."
      : "No current official-source offers found for " + cityName + ".";
  }

  function searchVenueSpecialsFromInput(event) {
    if (event) event.preventDefault();
    renderVenueSpecialSearch($("specials-location").value.trim());
  }

  async function findNearbyVenueSpecials() {
    const input = $("specials-location");
    const root = $("venue-specials");
    const message = $("venue-specials-message");
    const button = $("use-my-location");
    if (!navigator.geolocation) {
      message.textContent = "Location is unavailable in this browser. Enter your city or suburb instead.";
      return;
    }
    button.disabled = true;
    message.textContent = "Finding your suburb…";
    root.innerHTML = "";
    navigator.geolocation.getCurrentPosition(async position => {
      try {
        const reverseUrl = new URL("https://nominatim.openstreetmap.org/reverse");
        reverseUrl.searchParams.set("format", "jsonv2");
        reverseUrl.searchParams.set("lat", String(position.coords.latitude));
        reverseUrl.searchParams.set("lon", String(position.coords.longitude));
        reverseUrl.searchParams.set("zoom", "10");
        reverseUrl.searchParams.set("addressdetails", "1");
        const response = await fetch(reverseUrl.toString(), { headers: { "Accept": "application/json" } });
        if (!response.ok) throw new Error("Could not identify your suburb.");
        const payload = await response.json();
        const address = payload?.address || {};
        const place = address.suburb || address.city_district || address.neighbourhood ||
          address.city || address.town || address.municipality || address.village || "";
        if (!place) throw new Error("No suburb or city name was returned for your location.");
        input.value = place;
        await renderVenueSpecialSearch(place);
      } catch (error) {
        message.textContent = (error?.message || "Location lookup failed.") + " Enter your city or suburb instead.";
      } finally {
        button.disabled = false;
      }
    }, error => {
      button.disabled = false;
      message.textContent = error.code === 1
        ? "Location permission was denied. Enter your city or suburb instead."
        : "Your location could not be determined. Enter your city or suburb instead.";
    }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 });
  }

  async function loadAdvertiserInbox() {
    const list = $("ad-enquiries-list");
    const message = $("ad-enquiries-message");
    if (!list || !supabase || !session || session.user.id !== GIGMATE_OWNER_ID) return;
    const { data, error } = await supabase.from("gigmate_ad_enquiries")
      .select("id,business_name,contact_email,website_url,placement,budget,message,status,created_at")
      .order("created_at", { ascending: false }).limit(100);
    list.innerHTML = "";
    if (error) { message.textContent = "Could not load enquiries: " + error.message; return; }
    if (!data?.length) { message.textContent = "No advertising enquiries yet. New enquiries will appear here."; return; }
    message.textContent = data.length + (data.length === 1 ? " advertising enquiry" : " advertising enquiries") + ". Only the Gigmate owner can see this inbox.";
    data.forEach(item => {
      const card = document.createElement("article");
      card.className = "ad-enquiry-card";
      const website = safeUrl(item.website_url);
      card.innerHTML = '<div class="event-meta"><span>' + escapeHtml(new Date(item.created_at).toLocaleString()) + '</span><span class="source-tag">' + escapeHtml(item.status || "new") + '</span></div>' +
        '<h4>' + escapeHtml(item.business_name) + '</h4>' +
        '<p class="event-detail">CONTACT · ' + escapeHtml(item.contact_email) + '</p>' +
        '<p class="event-detail">PLACEMENT · ' + escapeHtml(item.placement || "Not specified") + '</p>' +
        (item.budget ? '<p class="event-detail">BUDGET · ' + escapeHtml(item.budget) + '</p>' : '') +
        (item.message ? '<p class="event-detail">' + escapeHtml(item.message) + '</p>' : '') +
        (website ? '<p><a class="text-link" href="' + escapeHtml(website) + '" target="_blank" rel="noopener noreferrer">Business website ↗</a></p>' : '') +
        '<a class="button button-primary small" href="mailto:' + escapeHtml(item.contact_email) + '?subject=' + encodeURIComponent("Gigmate advertising enquiry") + '">Reply by email ↗</a>';
      list.append(card);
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
      resetEventForm(); setMessage("event-form-message", "Event saved.", "success"); notify("Your event has been saved."); await loadMyEvents(); await loadCommunity(); await runSearch();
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
      const row = document.createElement("div"); row.className = "my-event-row"; row.dataset.eventId = ev.id;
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
    if (error) notify(error.message); else { notify("Event deleted."); loadMyEvents(); loadCommunity(); runSearch(); }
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
    if (!result?.code) return notify("The invitation was created, but no password was returned. Please try again.");
    const link = location.origin + location.pathname + "?invite_event=" + encodeURIComponent(eventId) + "#invite-event-panel";
    const row = [...document.querySelectorAll(".my-event-row")].find(item => item.dataset.eventId === eventId);
    if (!row) return notify("Invitation created. Reload My Events to view the event password.");

    // The plaintext code is returned only once by the database. Keep it visible
    // in the owner's event row so the host can copy and share it separately.
    row.querySelector(".invite-credentials")?.remove();
    const panel = document.createElement("div");
    panel.className = "invite-credentials";
    const heading = document.createElement("strong");
    heading.textContent = "Invitation password — share separately";
    const password = document.createElement("code");
    password.className = "invite-credential-value";
    password.textContent = result.code;
    const linkLabel = document.createElement("span");
    linkLabel.className = "muted small-copy";
    linkLabel.textContent = "Invitation link (does not contain the password)";
    const linkValue = document.createElement("code");
    linkValue.className = "invite-credential-link";
    linkValue.textContent = link;
    const actions = document.createElement("div");
    actions.className = "row-actions";
    const copyPassword = document.createElement("button");
    copyPassword.type = "button";
    copyPassword.className = "button button-outline small";
    copyPassword.textContent = "Copy password";
    copyPassword.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(result.code); notify("Event password copied."); }
      catch (_) { notify("Select and copy the password shown above."); }
    });
    const copyLink = document.createElement("button");
    copyLink.type = "button";
    copyLink.className = "button button-outline small";
    copyLink.textContent = "Copy invitation link";
    copyLink.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(link); notify("Invitation link copied."); }
      catch (_) { notify("Select and copy the invitation link shown above."); }
    });
    actions.append(copyPassword, copyLink);
    panel.append(heading, password, linkLabel, linkValue, actions);
    row.append(panel);
    notify("Invitation created. The password and separate link are visible under this event.");
  }

  async function invokeErrorMessage(error) {
    const response = error?.context;
    if (response && typeof response.clone === "function") {
      try {
        const payload = await response.clone().json();
        if (payload?.error) return String(payload.error);
        if (payload?.message) return String(payload.message);
      } catch (_) {}
    }
    return error?.message || String(error || "Unknown search error.");
  }

  function showSearchFailure(error) {
    const message = String(error?.message || error || "Unexpected search error.").slice(0, 300);
    const root = $("results");
    if (root) {
      root.hidden = false;
      root.innerHTML = '<div class="empty-state" role="alert"><div class="empty-icon">⚠</div><h3>Gigmate could not complete this search</h3><p>Your search did not finish. Please try again. The technical detail is shown below so the failure is not silent.</p><p class="event-detail">' + escapeHtml(message) + '</p></div>';
    }
    const toolbar = $("results-toolbar");
    if (toolbar) toolbar.hidden = false;
    const summary = $("result-summary");
    if (summary) {
      summary.textContent = "Search failed — no results were returned.";
      summary.hidden = false;
      summary.setAttribute("role", "alert");
    }
    const sourceNote = $("source-note");
    if (sourceNote) sourceNote.hidden = true;
  }

  function renderSearchEmptyState({ query, location, genre, start, end, partial, searchError, providerErrors, communityError, setupRequired, unfilteredMatches }) {
    const root = $("results");
    root.innerHTML = "";

    const card = document.createElement("div");
    card.className = "empty-state";
    const icon = document.createElement("div");
    icon.className = "empty-icon";
    icon.textContent = partial || searchError || communityError ? "⚠" : "🎸";

    const heading = document.createElement("h3");
    heading.textContent = searchError
      ? "Gigmate couldn't complete this search"
      : partial || communityError
        ? "No gigs found — search may be incomplete"
        : "No gigs found for these filters";

    const filters = [];
    if (query) filters.push("“" + query + "”");
    if (genre) filters.push(genre);
    if (location && location.toLowerCase() !== "anywhere") filters.push("in " + location);
    if (start && end) filters.push(start + " to " + end);
    const detail = document.createElement("p");
    const broaderCount = Math.max(0, Number(unfilteredMatches || 0));
    detail.textContent = searchError
      ? "The event search service did not respond. Please try again. " + searchError
      : broaderCount > 0 && genre
        ? "We found " + broaderCount + " gigs for " + (location || "this location") +
          " during the selected dates, but none are reliably tagged " + genre +
          ". Clear the genre filter to see those gigs. " +
          (partial ? "Some providers also reached a limit or could not be checked." : "")
        : "We searched " + (filters.join(" · ") || "the selected date range") +
          ", but no matching gigs were returned. " +
          (partial || communityError
            ? "Some event sources could not be checked, so this result may be incomplete. Try again or broaden your search."
            : "Try widening the dates or removing the genre or artist filter.");
    card.append(icon, heading, detail);

    if (genre) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "button button-quiet";
      button.textContent = broaderCount > 0 ? "Show " + broaderCount + " gigs without genre filter" : "Search without the genre filter";
      button.addEventListener("click", () => {
        $("search-genre").value = "";
        runSearch(1, false).catch(error => notify(error?.message || "Could not retry the search."));
      });
      card.append(button);
    }

    if (Array.isArray(providerErrors) && providerErrors.length) {
      const note = document.createElement("p");
      note.className = "event-detail";
      note.textContent = "Unavailable sources: " + providerErrors.slice(0, 3).join(", ") +
        (providerErrors.length > 3 ? " and others" : "") + ".";
      card.append(note);
    }
    if (Array.isArray(setupRequired) && setupRequired.includes("OPENAGENDA_PUBLIC_API_KEY")) {
      const setupNote = document.createElement("p");
      setupNote.className = "event-detail";
      setupNote.textContent = "OpenAgenda is not activated yet. Add a free public read-only key (oa_pk_) as the Supabase Edge Function secret OPENAGENDA_PUBLIC_API_KEY to expand international listings.";
      card.append(setupNote);
    }
    if (Array.isArray(setupRequired) && setupRequired.includes("AE_API_KEY")) {
      const setupNote = document.createElement("p");
      setupNote.className = "event-detail";
      setupNote.textContent = "AllEvents city search is not activated yet. Create an API key at developer.allevents.in/keys, then add it in Supabase as the Edge Function secret AE_API_KEY. Gigmate uses shared cached city searches only; the free trial has 100 credits and is not used for bulk imports.";
      card.append(setupNote);
    }

    root.append(card);
    root.hidden = false;
  }

  async function runSearch(page = 1, append = false) {
    if (!supabase) {
      showSearchFailure("Supabase is not initialised. Check Gigmate's connection settings and reload the app.");
      return;
    }
    const { start, end } = currentSearchDates();
    const query = $("search-query").value.trim();
    const locationName = $("search-location").value.trim() || "anywhere";
    const genreName = $("search-genre").value.trim();
    if (end < start) return notify("The end date must be on or after the start date.");

    const signature = JSON.stringify([query, locationName, genreName, start, end]);
    if (!append || signature !== activeSearchSignature) {
      page = 1;
      append = false;
      activeSearchSignature = signature;
      activeSearchEvents = [];
      activeSearchPage = 1;
      activeSearchHasMore = false;
    }

    $("results-toolbar").hidden = true;
    $("result-summary").hidden = false;
    $("result-summary").textContent = "Searching the shared Gigmate catalogue and connected event sources…";
    $("result-summary").setAttribute("role", "status");
    $("source-note").hidden = true;
    $("results").hidden = false;
    if (!append) {
      $("results").innerHTML = '<div class="empty-state" role="status"><div class="empty-icon">♪</div><h3>Searching live music</h3><p>Checking saved gigs and available event providers.</p></div>';
    }

    const openPromise = supabase.functions.invoke("search-open-events", {
      body: { query, location: locationName, genre: genreName, startDate: start, endDate: end, page }
    }).catch(error => ({ data: null, error }));
    // Supabase PostgREST query builders are thenable, not native Promises.
    // They do not expose .catch(); assimilate the builder through Promise.resolve
    // so network/rejection failures are handled without breaking the whole search.
    const dbPromise = append
      ? Promise.resolve({ data: [], error: null })
      : Promise.resolve().then(() => supabase.from("gigmate_events")
        .select("id,title,artist,genre,event_type,venue,city,region,country,event_date,start_time,price_text,ticket_url,description,visibility")
        .eq("status", "published").eq("visibility", "public")
        .gte("event_date", start).lte("event_date", end)
        .order("event_date", { ascending: true }).limit(200))
        .catch(error => ({ data: [], error }));
    const [openResult, dbResult] = await Promise.all([openPromise, dbPromise]);

    let community = [];
    let communityError = null;
    if (dbResult.error) communityError = dbResult.error.message || String(dbResult.error);
    else community = dbResult.data || [];
    const q = query.toLowerCase();
    community = community.filter(ev =>
      (!q || [ev.title, ev.artist, ev.genre, ev.venue, ev.city, ev.description]
        .some(v => String(v || "").toLowerCase().includes(q))) &&
      matchesGenreFilter(ev, genreName) && matchesLocationFilter(ev, locationName)
    ).map(ev => ({
      id: "community-" + ev.id, source: "community", title: ev.title,
      artist: ev.artist, genre: ev.genre, eventType: ev.event_type,
      venue: ev.venue, city: ev.city,
      region: ev.region, country: ev.country, date: ev.event_date,
      time: ev.start_time, price: ev.price_text, url: ev.ticket_url,
      description: ev.description
    }));

    const openEvents = Array.isArray(openResult.data?.events) ? openResult.data.events : [];
    const pageEvents = [...community, ...openEvents];
    const merged = new Map();
    for (const event of (append ? [...activeSearchEvents, ...pageEvents] : pageEvents)) {
      merged.set(String(event.id), event);
    }
    const all = [...merged.values()].sort((x,y) =>
      String(x.date).localeCompare(String(y.date)) ||
      String(x.time || "").localeCompare(String(y.time || "")));
    activeSearchEvents = all;

    const pagination = openResult.data?.pagination || {};
    const diagnostics = Array.isArray(openResult.data?.providerDiagnostics)
      ? openResult.data.providerDiagnostics : [];
    const providerErrors = diagnostics
      .filter(item => item && item.error)
      .map(item => item.name || "Event provider");
    const scanIncomplete = Boolean(
      openResult.data?.rateLimited ||
      openResult.data?.partial ||
      pagination.quotaLimited ||
      pagination.scanTruncated
    );
    const sourceSetupRequired = diagnostics.filter(item => item && item.setupRequired).map(item => item.setupRequired);
    const hasPartialFailures = scanIncomplete || providerErrors.length > 0 || Boolean(communityError) || sourceSetupRequired.length > 0;
    const searchError = openResult.error ? await invokeErrorMessage(openResult.error) : "";
    activeSearchPage = Number(pagination.page || page);
    activeSearchHasMore = Boolean(pagination.hasMore);

    if (all.length) {
      $("results").hidden = false;
      $("results-toolbar").hidden = false;
      renderResults(all, {
        query, location: locationName, start, end,
        page: activeSearchPage,
        hasMore: activeSearchHasMore,
        pagination,
        partialScan: scanIncomplete,
        rateLimited: Boolean(openResult.data?.rateLimited),
        allEventsSetupRequired: Boolean(openResult.data?.allEventsSetupRequired),
        needsKey: (openResult.data?.setupRequired || []).includes("TICKETS_DEV_API_KEY")
      });
      $("source-note").hidden = false;
      let msg = all.length + " results shown";
      if (pagination.total != null) msg += " · " + String(pagination.total) + " matching gigs";
      if (activeSearchHasMore) msg += " · Load more for additional listings";
      if (hasPartialFailures) msg += sourceSetupRequired.length
        ? " · Some sources are not configured; results may be incomplete"
        : " · Some sources were unavailable; results may be incomplete";
      if (sourceSetupRequired.includes("AE_API_KEY")) msg += " · Add AE_API_KEY to activate AllEvents";
      const summary = $("result-summary");
      summary.textContent = msg;
      summary.hidden = false;
    } else {
      $("results-toolbar").hidden = false;
      $("result-summary").textContent = searchError
        ? "Search could not be completed"
        : Number(openResult.data?.unfilteredMatches || 0) > 0 && genreName
          ? "No " + genreName + " gigs are tagged for these filters · " + Number(openResult.data.unfilteredMatches) + " gigs found without genre"
          : hasPartialFailures
            ? "No gigs returned — search may be incomplete"
            : "No gigs found for these filters";
      $("result-summary").hidden = false;
      $("source-note").hidden = true;
      renderSearchEmptyState({
        query,
        location: locationName,
        genre: genreName,
        start,
        end,
        partial: hasPartialFailures,
        searchError,
        providerErrors,
        communityError,
        setupRequired: sourceSetupRequired,
        unfilteredMatches: openResult.data?.unfilteredMatches || 0
      });
    }
  }
  function renderResults(events, context = {}) {
    const root = $("results");
    root.innerHTML = "";
    if (!events.length) return;
    events.forEach(ev => {
        const card = document.createElement("article"); card.className = "event-card"; card.dataset.source = ev.source;
        const location = [ev.venue, ev.city, ev.region, ev.country].filter(Boolean).join(" · ");
        const dateText = ev.date ? new Date(ev.date + "T12:00:00").toLocaleDateString(undefined, { weekday:"short", day:"numeric", month:"short", year:"numeric" }) : "Date TBA";
        const link = safeUrl(ev.url);
        const image = safeUrl(ev.image);
        const originalSourceLink = safeUrl(ev.sourceUrl);
        const attributionName = String(ev.attributionName || ev.sourceName || "").trim();
        const attributionLink = safeUrl(ev.attributionUrl);
        const licenceName = String(ev.licenceName || ev.licenseName || "").trim();
        const licenceLink = safeUrl(ev.licenceUrl || ev.sourceInfoUrl);
        const sourceRefs = Array.isArray(ev.sourceRefs) ? ev.sourceRefs : [];
        const additionalSourceLinks = sourceRefs.map(ref => {
          const href = safeUrl(ref?.providerPageUrl || ref?.eventUrl);
          const label = String(ref?.attributionName || ref?.source || "Other source").trim().slice(0, 50);
          return href && href !== link && href !== originalSourceLink
            ? '<a href="' + escapeHtml(href) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(label) + ' ↗</a>'
            : '';
        }).filter(Boolean);
        const additionalSources = additionalSourceLinks.length
          ? '<p class="event-detail event-source-list">ALSO LISTED · ' + additionalSourceLinks.slice(0, 4).join(' · ') + '</p>'
          : '';
        const updatedDate = ev.updatedAt && !Number.isNaN(Date.parse(ev.updatedAt))
          ? new Date(ev.updatedAt).toLocaleDateString(undefined, { day:"numeric", month:"short", year:"numeric" })
          : "";
        card.innerHTML = (image
          ? '<div class="event-cover"><img src="' + escapeHtml(image) + '" alt="" loading="lazy" referrerpolicy="no-referrer"><span class="event-cover-date">' + escapeHtml(dateText) + '</span></div>'
          : '<div class="event-card-top"></div>') +
          '<div class="event-card-body"><div class="event-meta">' + (image ? '' : '<span>' + escapeHtml(dateText + (ev.time ? " · " + ev.time : "")) + '</span>') + '</div><h3>' + escapeHtml(ev.title || "Untitled event") + '</h3>' + (ev.artist ? '<p class="event-artist">' + escapeHtml(ev.artist) + '</p>' : '') + (ev.organizer ? '<p class="event-detail">ORGANISER · ' + escapeHtml(ev.organizer) + '</p>' : '') + (attributionName ? '<p class="event-detail event-attribution">SOURCE · ' + (attributionLink ? '<a href="' + escapeHtml(attributionLink) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(attributionName) + ' ↗</a>' : escapeHtml(attributionName)) + '</p>' : '') + (licenceName ? '<p class="event-detail event-licence">LICENCE · ' + (licenceLink ? '<a href="' + escapeHtml(licenceLink) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(licenceName) + ' ↗</a>' : escapeHtml(licenceName)) + '</p>' : '') + additionalSources + (updatedDate ? '<p class="event-detail">SOURCE UPDATED · ' + escapeHtml(updatedDate) + '</p>' : '') + (ev.genre ? '<p class="event-detail event-genre">GENRE · ' + escapeHtml(ev.genre) + '</p>' : '') + '<p class="event-detail event-location">' + escapeHtml(location || "Location not supplied") + (ev.time ? ' · ' + escapeHtml(ev.time) : '') + '</p>' + (ev.price ? '<p class="event-price">' + escapeHtml(ev.price) + '</p>' : '') + (ev.description ? '<p class="event-detail event-description">' + escapeHtml(String(ev.description).slice(0, 150)) + '</p>' : '') + '<div class="event-card-bottom">' + (link ? '<a href="' + escapeHtml(link) + '" target="_blank" rel="noopener noreferrer">EVENT INFO ↗</a>' : '<span class="event-detail">No external link</span>') + (originalSourceLink && originalSourceLink !== link ? '<a class="event-source-link" href="' + escapeHtml(originalSourceLink) + '" target="_blank" rel="noopener noreferrer">ORIGINAL SOURCE ↗</a>' : '') + '</div></div>';
        root.append(card);
    });

    if (context.hasMore) {
      const pagination = document.createElement("div");
      pagination.className = "results-pagination";
      const button = document.createElement("button");
      button.type = "button";
      button.className = "button button-quiet";
      button.textContent = "Load 100 more " + (context.query ? "search results" : "events");
      button.addEventListener("click", () => {
        button.disabled = true;
        button.textContent = "Loading next page…";
        runSearch((Number(context.page) || 1) + 1, true).catch(error => {
          button.disabled = false;
          button.textContent = "Retry loading more listings";
          notify(error?.message || "Could not load the next page.");
        });
      });
      pagination.append(button);
      root.append(pagination);
    }
  }
  async function processInviteIfPresent() {
    if (!pendingInvite.get("invite_event")) return;
    $("invite-event-panel").classList.remove("hidden");
    $("invite-password-step").classList.remove("hidden");
    $("invite-event-details").classList.add("hidden");
    $("invite-password").value = "";
    $("invite-password-message").textContent = session
      ? "Enter the password supplied by the event host."
      : "Sign in or create a Gigmate account, then enter the password supplied by the event host.";
    navigateTo("invite-event-panel");
  }

  async function redeemInviteFromUrl() {
    const eventId = pendingInvite.get("invite_event");
    const code = $("invite-password").value.trim();
    if (!eventId || !code) {
      $("invite-password-message").textContent = "Enter the event password supplied by the host.";
      return;
    }
    if (!session || !supabase) {
      $("invite-password-message").textContent = "Sign in first, then enter the password.";
      return;
    }
    $("unlock-event-btn").disabled = true;
    $("invite-password-message").textContent = "Checking password…";
    const { error } = await supabase.rpc("gigmate_redeem_event_invite", { p_event_id: eventId, p_code: code });
    if (error) {
      $("invite-password-message").textContent = "Password not accepted: " + error.message;
      $("unlock-event-btn").disabled = false;
      return;
    }
    const { data: event, error: eventError } = await supabase.from("gigmate_events").select("*").eq("id", eventId).single();
    if (eventError) {
      $("invite-password-message").textContent = "Password accepted, but the event could not be loaded: " + eventError.message;
      $("unlock-event-btn").disabled = false;
      return;
    }
    const { data: detail } = await supabase.from("gigmate_private_details").select("exact_address").eq("event_id", eventId).maybeSingle();
    $("invite-event-details").innerHTML = '<div class="event-meta"><span>PASSWORD ACCEPTED</span><span class="source-tag">Private Gigmate event</span></div><h3>' + escapeHtml(event.title) + '</h3><p>' + escapeHtml([event.artist, event.event_date, event.start_time, event.venue, event.city, event.region, event.country].filter(Boolean).join(" · ")) + '</p><p>' + escapeHtml(event.description || "") + '</p>' + (detail?.exact_address ? '<p><strong>Private address:</strong> ' + escapeHtml(detail.exact_address) + '</p>' : '') + '<p class="form-hint">This event was unlocked for your signed-in account after the host password was accepted.</p>';
    $("invite-password-step").classList.add("hidden");
    $("invite-event-details").classList.remove("hidden");
    history.replaceState({}, "", location.pathname + location.hash);
    pendingInvite.delete("invite_event");
    pendingInvite.delete("code");
    navigateTo("invite-event-panel");
    notify("Event unlocked.");
  }
  init().catch(err => { console.error(err); notify("Gigmate could not finish starting. Check your Supabase setup."); });
})();