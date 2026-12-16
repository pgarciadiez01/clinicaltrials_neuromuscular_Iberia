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
