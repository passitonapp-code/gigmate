const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" }
});

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Use POST." }, 405);
  // The old OpenStreetMap Overpass lookup is intentionally retired. The
  // website now builds direct local searches and no longer depends on map APIs.
  return json({
    venues: [],
    offers: [],
    deprecated: true,
    message: "The old mapped-specials lookup has been retired. Use Gigmate's local specials search to open live venue and directory results."
  });
});
