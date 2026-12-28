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
  happyHours?: string;
  foodHappyHours?: string;
  openingHours?: string;
  searchUrl: string;
};

const cache = new Map<string, { expiresAt: number; data: OSMVenue[] }>();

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
    tags["addr:city"]
  ].filter(Boolean);
  const city = tags["addr:city"] || tags["addr:suburb"] || "";
  const happyHours = clean(tags.happy_hours || tags.happy_hour || tags["happy_hours:drinks"], 300);
  const foodHappyHours = clean(tags["happy_hours:kitchen"] || tags["happy_hour:food"] || tags["happy_hours:food"], 300);
  const searchTerm = [happyHours || foodHappyHours ? "specials" : "happy hour specials", name, city].filter(Boolean).join(" ");
  const distanceKm = haversineKm(userLat, userLon, lat, lon);

  return {
    id: String(element.type || "venue") + "-" + String(element.id || ""),
    name,
    category: categoryLabel[category] || category,
    lat,
    lon,
    distanceKm: Math.round(distanceKm * 100) / 100,
    address: addressParts.join(" ") || [city, tags["addr:postcode"]].filter(Boolean).join(" "),
    website: clean(tags.website || tags["contact:website"], 500) || undefined,
    happyHours: happyHours || undefined,
    foodHappyHours: foodHappyHours || undefined,
    openingHours: clean(tags.opening_hours, 300) || undefined,
    searchUrl: "https://www.google.com/search?q=" + encodeURIComponent(searchTerm)
  };
}

async function searchOpenStreetMap(latitude: number, longitude: number, radiusMeters: number): Promise<OSMVenue[]> {
  const cacheKey = [latitude.toFixed(3), longitude.toFixed(3), radiusMeters].join("|");
  const existing = cache.get(cacheKey);
  if (existing && existing.expiresAt > Date.now()) return existing.data;

  const query = `[out:json][timeout:25];
(
  nwr(around:${radiusMeters},${latitude},${longitude})["amenity"~"^(pub|bar|restaurant|cafe)$"];
);
out center tags;`;

  // Public Overpass mirrors sometimes return 502/time out from cloud regions.
  // Try the preferred no-key endpoint, then a separate global mirror.
  const endpoints = [
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter"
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
        signal: AbortSignal.timeout(18000)
      });
      if (!response.ok) {
        const detail = (await response.text()).slice(0, 160);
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
      failures.push(new URL(endpoint).host + ": " + String((error as Error)?.message || error));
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
    const withSpecials = venues.filter(venue => venue.happyHours || venue.foodHappyHours);
    return json({
      venues,
      specialsCount: withSpecials.length,
      venueCount: venues.length,
      radiusMeters,
      attribution: "© OpenStreetMap contributors",
      coverageNote: "A happy-hour listing appears only when a venue has that information mapped in OpenStreetMap. Other nearby venues are shown without claiming they have a current deal."
    });
  } catch (error) {
    return json({ error: String((error as Error)?.message || error) }, 502);
  }
});
