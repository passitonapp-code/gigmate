const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json" }
});

type OSMVenue = {
  id: string;
  name: string;
  category: string;
  lat: number;
  lon: number;
  distanceKm: number;
  address: string;
  website?: string;
  menuUrl?: string;
  happyHours?: string;
  foodHappyHours?: string;
  openingHours?: string;
  mapUrl: string;
  searchUrl: string;
  deals: { kind: "drinks" | "food" | "food-and-drink"; label: string; schedule?: string; details?: string }[];
};

const cache = new Map<string, { expiresAt: number; data: OSMVenue[] }>();
let overpassRateLimitedUntil = 0;
let overpassRateLimitMessage = "";

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const radians = (value: number) => value * Math.PI / 180;
  const dLat = radians(lat2 - lat1);
  const dLon = radians(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function clean(value: unknown, max = 250): string {
  return String(value ?? "").replace(/[<>]/g, "").trim().slice(0, max);
}

function normaliseVenue(element: any, userLat: number, userLon: number): OSMVenue | null {
  const tags = element?.tags || {};
  const lat = Number(element.lat ?? element.center?.lat);
  const lon = Number(element.lon ?? element.center?.lon);
  const name = clean(tags.name || tags.brand || tags.operator || "Unnamed venue", 120);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

  const category = String(tags.amenity || "venue");
  const categoryLabel: Record<string, string> = {
    pub: "Pub",
    bar: "Bar",
    restaurant: "Restaurant",
    cafe: "Cafe"
  };
  const addressParts = [
    tags["addr:housenumber"],
    tags["addr:street"],
    tags["addr:suburb"],
    tags["addr:city"],
    tags["addr:postcode"]
  ].filter(Boolean);
  const city = tags["addr:city"] || tags["addr:suburb"] || "";
  const drinkSchedule = clean(tags.happy_hours || tags.happy_hour || tags["happy_hours:drinks"], 300);
  const foodSchedule = clean(tags["happy_hours:kitchen"] || tags["happy_hour:food"] || tags["happy_hours:food"], 300);
  const drinkDetails = clean(tags["happy_hours:description"] || tags["happy_hour:description"] ||
    tags["specials:drinks"] || tags.drink_specials, 300);
  const foodDetails = clean(tags["happy_hours:food:description"] || tags["specials:food"] ||
    tags.food_specials, 300);
  const genericSpecials = clean(tags.daily_specials || tags.specials, 300);
  const lunchSpecialValue = clean(tags["lunch:specials"], 100).toLowerCase();
  const lunchSpecialEnabled = !!lunchSpecialValue && !["no", "false", "0"].includes(lunchSpecialValue);
  const lunchMenuSchedule = clean(tags["lunch:menu"], 300);
  const lunchService = clean(tags.lunch, 300);
  const lunchSchedule = /\d{1,2}:\d{2}/.test(lunchMenuSchedule)
    ? lunchMenuSchedule
    : (/\d{1,2}:\d{2}/.test(lunchService) ? lunchService : "");
  const lunchDetails = clean(tags["lunch:specials:description"] || tags["lunch:menu:description"] ||
    tags["specials:lunch"], 300);

  const deals: OSMVenue["deals"] = [];
  if (drinkSchedule || drinkDetails) {
    deals.push({
      kind: "drinks",
      label: "Drinks happy hour",
      schedule: drinkSchedule || undefined,
      details: drinkDetails || undefined
    });
  }
  if (foodSchedule || foodDetails) {
    deals.push({
      kind: "food",
      label: "Food special",
      schedule: foodSchedule || undefined,
      details: foodDetails || undefined
    });
  }
  if (lunchSpecialEnabled) {
    deals.push({
      kind: "food",
      label: lunchSpecialValue !== "yes" ? "Lunch special · " + lunchSpecialValue : "Lunch special",
      schedule: lunchSchedule || undefined,
      details: lunchDetails || undefined
    });
  }
  if (!deals.length && genericSpecials) {
    deals.push({ kind: "food-and-drink", label: "Venue special", details: genericSpecials });
  }
  // Never show a venue as a special unless the map data actually records a
  // deal or a special schedule for it.
  if (!deals.length) return null;

  const distanceKm = haversineKm(userLat, userLon, lat, lon);
  const locationText = [name, addressParts.join(" "), city].filter(Boolean).join(", ");
  const searchTerm = [name, city, deals.map(deal => deal.label + " " + (deal.details || "")).join(" "), "current specials"].filter(Boolean).join(" ");

  return {
    id: String(element.type || "venue") + "-" + String(element.id || ""),
    name,
    category: categoryLabel[category] || category,
    lat,
    lon,
    distanceKm: Math.round(distanceKm * 100) / 100,
    address: addressParts.join(", ") || city,
    website: clean(tags.website || tags["contact:website"], 500) || undefined,
    menuUrl: clean(tags["lunch:menu:url"] || tags["website:menu"] || tags.menu_url, 500) || undefined,
    happyHours: drinkSchedule || undefined,
    foodHappyHours: foodSchedule || undefined,
    openingHours: clean(tags.opening_hours, 300) || undefined,
    mapUrl: "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(locationText),
    searchUrl: "https://www.google.com/search?q=" + encodeURIComponent(searchTerm),
    deals
  };
}

async function searchOpenStreetMap(latitude: number, longitude: number, radiusMeters: number): Promise<OSMVenue[]> {
  const cacheKey = [latitude.toFixed(3), longitude.toFixed(3), radiusMeters].join("|");
  const existing = cache.get(cacheKey);
  if (existing && existing.expiresAt > Date.now()) return existing.data;
  if (Date.now() < overpassRateLimitedUntil) {
    throw new Error(overpassRateLimitMessage || "The OpenStreetMap offers service is temporarily rate-limited.");
  }

  const query = `[out:json][timeout:25];
(
  nwr(around:${radiusMeters},${latitude},${longitude})["amenity"~"^(pub|bar|restaurant|cafe)$"]["happy_hours"];
  nwr(around:${radiusMeters},${latitude},${longitude})["amenity"~"^(pub|bar|restaurant|cafe)$"]["happy_hour"];
  nwr(around:${radiusMeters},${latitude},${longitude})["amenity"~"^(pub|bar|restaurant|cafe)$"]["happy_hours:kitchen"];
  nwr(around:${radiusMeters},${latitude},${longitude})["amenity"~"^(pub|bar|restaurant|cafe)$"]["happy_hours:food"];
  nwr(around:${radiusMeters},${latitude},${longitude})["amenity"~"^(pub|bar|restaurant|cafe)$"]["happy_hours:drinks"];
  nwr(around:${radiusMeters},${latitude},${longitude})["amenity"~"^(pub|bar|restaurant|cafe)$"]["daily_specials"];
  nwr(around:${radiusMeters},${latitude},${longitude})["amenity"~"^(pub|bar|restaurant|cafe)$"]["specials"];
  nwr(around:${radiusMeters},${latitude},${longitude})["amenity"~"^(pub|bar|restaurant|cafe)$"]["lunch:specials"];
);
out center tags;`;

  // Public Overpass mirrors sometimes return 502/time out from cloud regions.
  // Try the preferred no-key endpoint, then a separate global mirror.
  const endpoints = [
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass-api.de/api/interpreter"
  ];
  const failures: string[] = [];
  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
          "Accept": "application/json",
          "User-Agent": "Gigmate/1.0 (https://passitonapp-code.github.io/gigmate/)"
        },
        body: "data=" + encodeURIComponent(query),
        signal: AbortSignal.timeout(12000)
      });
      if (!response.ok) {
        const detail = (await response.text()).slice(0, 160);
        if (response.status === 429) {
          const retryHeader = response.headers.get("Retry-After") || "";
          const retryDate = Date.parse(retryHeader);
          let delayMs = /^\d+$/.test(retryHeader)
            ? Number(retryHeader) * 1000
            : (Number.isFinite(retryDate) ? retryDate - Date.now() : 300000);
          delayMs = Math.min(3600000, Math.max(60000, delayMs));
          overpassRateLimitedUntil = Date.now() + delayMs;
          overpassRateLimitMessage = "OpenStreetMap is rate-limiting nearby specials (HTTP 429). Retry in about " +
            Math.ceil(delayMs / 60000) + " minutes.";
          // Respect the rate-limit signal. Do not send the same query to more mirrors.
          throw new Error("RATE_LIMITED: " + overpassRateLimitMessage);
        }
        throw new Error("HTTP " + response.status + (detail ? " " + detail : ""));
      }
      const payload = await response.json();
      if (!Array.isArray(payload?.elements)) throw new Error("The map service returned an unexpected response.");
      const venues = payload.elements.map((element: any) => normaliseVenue(element, latitude, longitude))
        .filter((venue: OSMVenue | null): venue is OSMVenue => !!venue)
        .sort((a: OSMVenue, b: OSMVenue) => a.distanceKm - b.distanceKm)
        .slice(0, 80);

      if (cache.size > 100) {
        const firstKey = cache.keys().next().value;
        if (firstKey) cache.delete(firstKey);
      }
      cache.set(cacheKey, { expiresAt: Date.now() + 600000, data: venues });
      return venues;
    } catch (error) {
      const message = String((error as Error)?.message || error);
      if (message.startsWith("RATE_LIMITED:")) throw new Error(message.slice("RATE_LIMITED:".length).trim());
      failures.push(new URL(endpoint).host + ": " + message);
    }
  }
  throw new Error("Nearby venue data services are temporarily unavailable. " + failures.join(" | "));
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Use POST." }, 405);
  try {
    const input = await request.json();
    const latitude = Number(input.latitude);
    const longitude = Number(input.longitude);
    const radiusMeters = Number(input.radiusMeters || 3000);

    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
        !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      return json({ error: "A valid device location is required." }, 400);
    }
    if (![1500, 3000, 5000, 10000].includes(radiusMeters)) {
      return json({ error: "Choose a supported search radius." }, 400);
    }

    const venues = await searchOpenStreetMap(latitude, longitude, radiusMeters);
    return json({
      venues,
      specialsCount: venues.length,
      venueCount: venues.length,
      radiusMeters,
      attribution: "© OpenStreetMap contributors",
      coverageNote: "Only venues with an actual mapped special or happy-hour schedule are returned. OSM commonly stores the type of offer and its days/times, but many records do not include exact menu items or prices. Confirm details with the venue."
    });
  } catch (error) {
    // Upstream map providers can be rate-limited. Return a structured service
    // response so the browser can display the real reason and local fallbacks.
    return json({
      venues: [],
      specialsCount: 0,
      error: String((error as Error)?.message || error),
      retryable: true,
      attribution: "© OpenStreetMap contributors"
    });
  }
});
