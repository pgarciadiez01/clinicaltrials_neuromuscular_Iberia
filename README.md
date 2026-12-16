# Iberia Clinical Trials Tracker — neuromuscular & autoimmune (MVP)

Interactive map of clinical trials in Spain and Portugal for argenx-pipeline indications
(MG, CIDP, MMN, myositis, and others), sourced live from the ClinicalTrials.gov API v2.

- **Live app:** https://pgarciadiez01.github.io/clinicaltrials_neuromuscular_Iberia/
- **Refresh** button re-queries ClinicalTrials.gov; indications are configured in the `GROUPS` array in `index.html`.
- Manual trials and notes are stored in each user's browser (localStorage). Use Export/Import to share them.

Run locally: open `index.html`, or `python3 -m http.server 8000`.

## Nightly snapshot and change feed

A GitHub Action (`.github/workflows/snapshot.yml`) runs `scripts/snapshot.mjs` every day (and on demand from the Actions tab).
It queries ClinicalTrials.gov, writes `data/trials.json`, and records differences against the previous snapshot in `data/changes.json`
(new trials, status changes, sites added/removed). The app loads these files on startup and shows them under **What changed**.
The **Refresh** button still queries the registry live from your browser.

If you change the tracked indications, update `GROUPS` in both `index.html` and `scripts/snapshot.mjs`.

## EU CTIS (second data source)

The nightly snapshot also queries the EU Clinical Trials Information System public API (`euclinicaltrials.eu/ctis-public-api`) for the same
indications and keeps trials with a Spanish or Portuguese member-state part. Trials already tracked via ClinicalTrials.gov
(matched by NCT number or EU CT number in the registry's secondary IDs) are not duplicated; they get an "EU CTIS" link instead.

- Only organisation name, city and country of sites are stored. The public CTIS records also contain investigators' e-mails and phone numbers; these are deliberately **not** saved.
- Status is derived from CTIS's per-country public status code (2/3 authorised-not started, 4 recruiting, 5 ongoing-not recruiting, 6 halted, 8 ended). The mapping was inferred from the data, not from documentation. CTIS "Ended" can include early termination, so it is shown as "ended (CTIS)".
- This API is not officially documented and may change. If it fails, the previous CTIS entries are kept and the ClinicalTrials.gov data still updates.
- The browser Refresh button only queries ClinicalTrials.gov; CTIS entries come from the nightly snapshot.

## Center experience, unnamed centers and corrections

- **Map view → Experience** colours/sizes each pin by the number of distinct trials at that center (all statuses). **Centers** opens a ranked table
  with per-indication counts, recruiting-now and argenx trials, and gap filters ("has experience in MG but none in CIDP").
- About a third of registry sites use placeholder names ("Research Site", "Novartis Investigative Site", "Investigational Site Number…"). They are treated as
  separate *unidentified* centers (never merged by city) and flagged with a dashed orange outline. Use **✎ Name / pinpoint** on a center to enter the real
  hospital name (choosing an existing center merges them) and to click its exact location on the map.
- Approximate locations (city centre) are flagged the same way. Corrections are stored in the browser and included in Export/Import (`overrides`).
- Registry order is used to tell apart several placeholder sites of the same trial in the same city; if the registry reorders them, a correction could attach to the wrong one.

## Competitors & drugs

**Competitors & drugs** opens a landscape of the selected indications: sponsors rolled up to parent companies (with active/recruiting/ongoing/stopped counts,
indications, active centers and centers *shared with argenx*), and a mechanism × indication matrix with a per-drug table. “Show on map” (or a matrix cell) applies a
**Focus** filter to the map and lists. In **Centers**, the *Competing active* column and the “argenx + competitors together” filter show where argenx trials sit next to other sponsors' active trials.

Sponsor roll-ups (`SPONSOR_PARENTS`) and drug/mechanism recognition (`DRUGS`) are curated lists at the top of the script in `index.html`; anything not listed shows as an unfamiliar sponsor name or “unclassified”.
About two thirds of trials currently have a recognised drug.

## Automatic geocoding

Sites that the registries only place at city level (or not at all) are looked up on OpenStreetMap Nominatim by the nightly job (`applyGeocodes` in `scripts/snapshot.mjs`).
Results, including misses, are cached in `data/geocache.json`, so each site is queried once (misses are retried after 45 days); at most 150 requests are made per run (1 per ~1.1 s).
Placeholder names ("Research Site"…) are never geocoded. A match is accepted only if it is a hospital/clinic/university-type result inside Spain or Portugal and within 40 km of the known city.

- Matches on the site's own name are treated as exact (`geo: "osm"`).
- Matches on a name derived from it (e.g. "Hospital São João" for "Unidade Local de Saúde de São João") are only **suggestions** (`geo: "osm-guess"`): the pin moves to the match but stays flagged for verification.
- Manual corrections made in the app always win over automatic ones.

## Exports, shareable views, "new since you looked", curation

- **⤓ CSV** (sidebar, Centers, Competitors & drugs) downloads the current view as UTF-8 CSV that opens correctly in Excel.
- **🔗 Copy link** copies a URL whose `#hash` holds the view (indications, statuses, country, argenx filter, search, map view, focus, selected trial). Opening such a link restores that view.
- The **What changed** badge counts events newer than the last time you opened that window (browser-local); before the first visit it shows the last 7 days.
- **Competitors & drugs → To curate** lists interventions and sponsors not covered by the curated `DRUGS` / `SPONSOR_PARENTS` lists, so they can be classified.

## Timeline

**Timeline** draws start → primary completion for the trials in the current view (grouped by indication, sorted by start/completion/status), with a "today" line, argenx outlines and
"closing / starting within 6 months" tags and filters. Dashed bars are trials without a published completion date (EU CTIS does not publish one). Clicking a row opens the trial on the map; ⤓ CSV exports the list.
(Start/completion dates were missing in earlier snapshots because of a wrong field name in the registry query; fixed together with this view.)
