# Gigmate — detailed beginner setup (start here)

This is a browser-based setup. You do **not** need to install Node.js, Git, VS Code or use a terminal.

Your repository is:
https://github.com/passitonapp-code/gigmate

The project is split between:
- **GitHub Pages:** hosts the website.
- **Supabase:** handles user accounts, database, private-event permissions and invitations.
- **Supabase Edge Function:** searches the free public event feeds.

The website files are already in this repository. It is not live until you finish the Supabase and GitHub Pages steps below.

---

## Part A — Check which Supabase project the app uses

1. Open https://github.com/passitonapp-code/gigmate
2. Open `supabase-config.js`.
3. The file is currently filled with the project URL and browser-safe publishable key from your earlier Gigmate project.
4. The project URL currently points to `zwkwvvgjuqqtsvztsthm.supabase.co`.

If you are continuing with that Supabase project, leave the file alone. If you made a different Supabase project, edit the file with GitHub's pencil icon and replace the URL and publishable key with the new project's values. In Supabase, find these under **Project Settings → API Keys** (or the project's Connect panel).

**Only use a publishable key** (or legacy anon/public key). Never put a secret key or service-role key in `supabase-config.js`, `app.js`, or any file served by the website. Secret/service-role keys bypass database security and must not be public.

## Part B — Create the Gigmate database

This migration creates new tables with the prefix `gigmate_`. It deliberately does not overwrite your old prototype tables named `profiles`, `events`, or `event_private_details`.

1. Open https://supabase.com/dashboard and sign in.
2. Open the project matching the URL in `supabase-config.js`.
3. In the left-hand menu click **SQL Editor**.
4. Click **New query**.
5. Open this file in another tab:
   https://github.com/passitonapp-code/gigmate/blob/main/supabase/migrations/001_gigmate.sql
6. On GitHub, click **Raw** (or click inside the file, press Ctrl+A, then Ctrl+C).
7. Copy the **entire** SQL file, from its first comment to its final GRANT statement.
8. Return to the Supabase SQL Editor and paste the SQL into the query box.
9. Click **Run**.
10. Wait for the success result. Do not paste the SQL in separate chunks unless Supabase specifically reports a line error.

To check that it worked, open **Table Editor**. You should now see:
- `gigmate_profiles`
- `gigmate_events`
- `gigmate_private_details`
- `gigmate_invites`
- `gigmate_invite_access`

The old prototype tables may still be there. That is expected. The new website uses the five `gigmate_` tables only.

### What the database permissions do

Public visitors can read published public events. Event owners can manage their own events. Invite-only events can be read only by the owner and users who have redeemed a valid invitation. Private exact addresses are stored in a separate table and are never part of public search. Invitation codes are stored as cryptographic hashes rather than readable passwords.

## Part C — Deploy the free event search function

The website calls a Supabase function named **search-open-events**. The source code lives in GitHub at:
https://github.com/passitonapp-code/gigmate/blob/main/supabase/functions/search-open-events/index.ts

Putting the source file in GitHub does not automatically deploy it to Supabase. Deploy it once using Supabase's dashboard editor:

1. Open your Supabase project.
2. In the left menu click **Edge Functions**.
3. Click **Deploy a new function**.
4. Choose **Via Editor**.
5. Name the function exactly `search-open-events`.
6. Select the Hello World template if Supabase asks you to choose one.
7. Delete the template code from the browser editor.
8. Open the GitHub source file above, click **Raw**, select all and copy it.
9. Paste the complete TypeScript file into the Supabase editor.
10. Make sure the function's **Verify JWT** setting is disabled. This particular function only searches public data, and public discovery must also work for visitors who are not signed in.
11. Click **Deploy function**.
12. Wait for Supabase to show deployment success.

Supabase's dashboard supports creating, editing, deploying and testing Edge Functions directly in the browser. The dashboard editor does not provide the same source-control/version history as GitHub, so keep the GitHub source file as the master copy. See the [Supabase dashboard Edge Function guide](https://supabase.com/docs/guides/functions/quickstart-dashboard).

### Test the Edge Function

1. In Supabase, open **Edge Functions → search-open-events**.
2. Click **Test**.
3. Set HTTP method to **POST**.
4. Add header: `Content-Type: application/json`.
5. In the request body paste:

```json
{
  "query": "",
  "location": "anywhere",
  "startDate": "2026-12-28",
  "endDate": "2027-01-03"
}
```

6. Click **Send Request**.

This is an example date range. Change the dates to the dates you want to test. The maximum range per Gigmate request is 31 days. The API function divides Live Music Locator requests into windows no longer than seven days.

A successful response is JSON with `events`, `errors` and `sources`. Empty events are possible when the providers have no matching published gigs. If you see a provider error, note which provider failed and its message.

## Part D — Configure account confirmation links

Supabase must know which website address is allowed after signup or email confirmation.

1. In Supabase open **Authentication**.
2. Open **URL Configuration**.
3. Set **Site URL** to:

   `https://passitonapp-code.github.io/gigmate/`

4. Add this to **Redirect URLs**:

   `https://passitonapp-code.github.io/gigmate/**`

5. Also add the optional local test URL:

   `http://localhost:5500/**`

6. Save the changes.

When someone signs up, Supabase may send them a confirmation email. They must click that link before signing in if email confirmation is enabled.

## Part E — Turn on GitHub Pages (this publishes the website)

1. Open https://github.com/passitonapp-code/gigmate
2. Click **Settings** (repository settings, not your personal account settings).
3. In the left-side navigation find **Pages** under **Code and automation**.
4. Find **Build and deployment**.
5. Set **Source** to **GitHub Actions**.
6. Do not choose Deploy from a branch. This repository already contains a Pages workflow.
7. Open the repository's **Actions** tab.
8. Find **Deploy Gigmate to GitHub Pages**.
9. Open the latest run.
10. A successful run ends with a green tick.

GitHub's official instructions for the Pages setting are here: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site

The live URL will be:

https://passitonapp-code.github.io/gigmate/

If the first run does not start automatically, open **Actions**, select the workflow and click **Run workflow**. If GitHub says Actions are disabled, go to **Settings → Actions → General**, allow actions for the repository, and save. If deployment still fails, open the failed run and inspect the first red step.

## Part F — Create your Gigmate account

1. Open https://passitonapp-code.github.io/gigmate/
2. Refresh the page.
3. Scroll to **Your account**.
4. Enter an email address and password of at least eight characters.
5. Click **New to Gigmate? Create an account**.
6. Click **Create account**.
7. Check your email and click the Supabase confirmation link if one arrives.
8. Return to the Gigmate site and choose **Sign in**.
9. Enter the same email and password.

The website should now show your email in the header. You can edit your display name and short bio in **Your profile**.

## Part G — Search for gigs

1. Scroll to **What's happening?**
2. Enter a band/artist, venue or event name in Search.
3. In Location, leave `anywhere` to search the global open-data feed and Gigmate community listings, or enter a city, region or country to narrow the results.
4. Enter a genre such as Rock, Metal, Punk, Indie, Electronic, Techno, Drum & Bass, Hip-Hop, Jazz or Country. You can also type another genre or subgenre.
5. Choose the date range and click **Search gigs**.

Each card identifies its provider. Gigmate searches several independent sources:
- **StungEvents** — international concerts and festivals. Public read endpoints need no API key.
- **Commusic Center** — worldwide live-music listings through a no-key API; its attribution link is displayed on the site.
- **Classical Concert Map** — specialist classical, orchestral, opera, chamber and choral listings.
- **MALRO open data** — a global, free, no-auth cultural-event database. It contains events that organisers or publishers have actually entered. It is not a full commercial concert-tour database.
- **Live Music Locator** — a regional supplementary feed; Gigmate only queries it when you search its described Victorian coverage.
- **Gigmate community** — public listings created by Gigmate members.

A missing event is not proof that the event does not exist. These free feeds are not exhaustive, and genre filters only work where an event's source data includes a genre or related description. The search screen includes suggested cities; clicking one fills the location filter and starts a search. For a major touring artist, also check the artist's official tour page.

## Part H — Create and manage your own event

1. Sign in.
2. Scroll to **Put a gig on the map**.
3. Fill in the event name, event type, city/suburb, country and date. Artist, genre, venue, price, link and description are optional.
4. Choose visibility:
   - **Public:** a published listing appears in public community search.
   - **Invite-only:** it does not appear in public search. People need a Gigmate login and a valid invitation code.
   - **Private:** only you, the owner, can see it.
5. For a house party, use Invite-only or Private. Enter the exact address only in **Private street address**. Enter the general suburb/city in the public location fields.
6. Click **Publish event**.
7. Your event appears below in **Your events**.
8. Use **Edit** to change it, or **Delete** to remove it.

If you add a private street address, do not select Public. The app also checks this in the form.

## Part I — Send a password-style invitation

Gigmate uses a cryptographically random invitation code as the event password. You do not need to invent or remember a code.

1. Create an event and set Visibility to **Invite-only**.
2. Publish it.
3. Under **Your events**, find the event.
4. Click **Generate invitation**.
5. Gigmate creates a random, hard-to-guess code and copies the invitation link to your clipboard. If clipboard access is blocked, a copy box appears.
6. Send that link privately to your guests. Do not post it publicly.
7. A guest opens the link.
8. They create a Gigmate account or sign into an existing account.
9. After sign-in, Gigmate redeems the invitation for that account.
10. The invitee can then view the event and its private address.

The default invitation expires after 30 days and allows up to 50 different accounts to redeem it. Generating a new invitation revokes the previous code and removes guest access granted by the previous invitation. Anyone with the current link can attempt to redeem it before it expires or reaches its limit, so send it only to people you trust.

## Part J — Test before sharing the website

Use two email accounts if possible (one for the host and one for the guest).

1. Open the site in a normal browser and sign in as the host.
2. Create a public test event and search for it. It should appear.
3. Edit the public test event and confirm it saves.
4. Create an invite-only test event and add a fake test address, such as `123 Example Street`.
5. Check public search. The invite-only event should not appear.
6. Generate an invitation.
7. Open the copied invitation link in a private/incognito browser window.
8. Sign in as the second user.
9. Confirm that the event and private address become visible only after redemption.
10. Sign out from the second user and confirm the invite-only record is no longer accessible to that signed-out session.
11. Delete your test events when done.

## Troubleshooting

**"Supabase is not configured"**  
Open `supabase-config.js`. Check that the URL and publishable key match the Supabase project. Do not use a secret/service-role key.

**Signup or login fails**  
Check that the SQL migration ran, that you are using the right project, and that the Site URL and Redirect URLs match this GitHub Pages address. Complete email confirmation if enabled.

**Gigmate community search is empty**  
Check that your event is Public and Published, and that its date is within the search date range.

**Open event search fails**  
Check that the Edge Function is deployed as `search-open-events`, that Verify JWT is disabled for it, and that the website's config matches the same Supabase project.

**Only one provider is failing**  
The function still returns any events from the working provider. The search status reports provider errors. Check the provider's own documentation and try a shorter date window.

**Pages deployment fails**  
Open GitHub **Actions**, click the failed run, and inspect the red step. Confirm Pages Source is **GitHub Actions**.

**I changed the Edge Function in GitHub but the live search did not change**  
The dashboard deployment is separate from GitHub. Paste the new GitHub source into the Supabase function editor and click **Deploy updates**. The SQL migration is also separate: database changes must be run in Supabase SQL Editor.

## What is free and what might cost money?

There is no JamBase or Ticketmaster dependency and the included open event sources do not need paid API keys. GitHub Pages is used for static website hosting. Supabase has its own plan and resource limits; charges may apply if your project exceeds its chosen plan's allowances. Check your current Supabase plan before launching to the public.

## Before announcing Gigmate publicly

This project is a working foundation, but complete these checks first:
- Test signup, confirmation and sign-in on the live URL.
- Test public event search and event creation.
- Test invitation access with a second account.
- Read and complete the Privacy and Terms pages for your operator details.
- Review current data provider terms and keep required attribution.


## Enable major-band and international tour searches

Gigmate includes a Ticketmaster Discovery API integration for artist, band, city and date searches. Ticketmaster documents public developer access with a default quota of 5,000 requests per day; a developer API key is required. Its developer pages do not publish a monthly API subscription price, but confirm the current terms and any commercial requirements before relying on the service.

1. Create a developer account at https://developer.ticketmaster.com/.
2. In the developer portal, open your default application and copy its **Consumer Key** (this is the API key).
3. Open the Supabase project's [Edge Function Secrets](https://supabase.com/dashboard/project/zwkwvvgjuqqtsvztsthm/functions/secrets) page.
4. Add a secret with **Key** `TICKETMASTER_API_KEY` and **Value** set to the Consumer Key you copied, then press **Save**.
5. Do not put the key in `supabase-config.js`, `app.js`, GitHub, or a message. It must remain in Supabase's server-side secrets.

Supabase makes a newly saved secret available to deployed Edge Functions without redeploying. After saving it, return to Gigmate and search an artist such as Metallica, Coldplay or Foo Fighters, set a city (or Anywhere), and choose the date range.

The integration searches Ticketmaster for music listings and merges those results with Gigmate's other sources. Coverage depends on the markets and events in Ticketmaster's catalogue; it does not guarantee every tour date or every venue.


**Important before monetising:** Ticketmaster's general API terms restrict deriving revenue from the API or its content except where separately permitted. Do not add paid placements, sponsorships or ad monetisation linked to Ticketmaster-sourced content until the relevant permission or commercial/affiliate arrangement is confirmed. The terms also require visitor-data and advertising disclosures in the privacy policy or page footer.


## Optional major-artist search provider: SeatGeek

Gigmate now supports SeatGeek as an alternative to Ticketmaster. It is strongest in the US and Canada, with less complete international coverage, so it cannot guarantee every major tour worldwide.

1. Create an account at https://developer.seatgeek.com/.
2. Create an application and obtain its `client_id` (do not put the client secret in the website).
3. Open https://supabase.com/dashboard/project/zwkwvvgjuqqtsvztsthm/functions/secrets
4. Add **Key** `SEATGEEK_CLIENT_ID` and **Value** your SeatGeek client ID.
5. Save, then refresh Gigmate.

The SeatGeek API documentation describes the API as free and open, but its current terms reserve the right to limit access or charge fees. The reviewed docs do not publish a fixed daily quota. SeatGeek also requires attribution and its terms may restrict how data is used. Do not assume unlimited requests or monetisation rights. The app caches provider responses to reduce repeated calls.

Ticketmaster remains optional. Gigmate can operate its other feeds without either provider, but broad major-artist coverage requires an authorised event-data source.


## Current event search and provider access

Gigmate no longer depends on Ticketmaster or SeatGeek. Both integrations are optional: skip the Ticketmaster and SeatGeek key instructions below unless those providers actually approve your developer accounts.

The no-key search currently uses Commusic Center's public, paginated global event API, MALRO, Classical Concert Map for classical searches, Live Music Locator for Victoria, and member-created events. Commusic Center returns up to 50 records per page; Gigmate fetches additional pages for Anywhere and artist searches to avoid only searching the first 50 entries. Results still depend on the source catalogues and are not guaranteed to cover every event worldwide.

**Important:** Live Music Locator's Anywhere is only its published Victorian gig guide, not the whole world. Gigmate now maps supported Victorian regional searches separately and no longer labels unlocated LML results as Melbourne.

An optional Australia-only provider, Musick Live Music API, lists 100 free requests/month and an A$9.99/month plan for 10,000 requests/month. It is not configured in Gigmate; don't subscribe until you decide that Australia-only coverage and the request allowance meet your needs.
