import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const source = readFileSync("supabase/functions/search-open-events/index.ts", "utf8");
const apiQueryLine = source.match(/const apiQuery = [^;]+;/)?.[0] || "";

assert.equal(
  apiQueryLine,
  "const apiQuery = userQuery || scopedLocation || genre;",
  "An unfiltered Anywhere search must not inject a restrictive keyword such as concert."
);
assert.match(
  source,
  /if \(query\) url\.searchParams\.set\("query", query\);/,
  "The provider request must omit its query parameter when browsing the global catalogue."
);
assert.match(
  source,
  /ticketsdev:global-query:" \+ normalQuery/,
  "Global browse requests must use the shared provider cache."
);

console.log("PASS: Anywhere + blank artist + blank genre browses the unfiltered global Tickets.dev catalogue.");
