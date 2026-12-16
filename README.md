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
