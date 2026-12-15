# Iberia Clinical Trials Tracker — neuromuscular & autoimmune (MVP)

Interactive map of clinical trials in Spain and Portugal for argenx-pipeline indications
(MG, CIDP, MMN, myositis, and others), sourced live from the ClinicalTrials.gov API v2.

- **Live app:** https://pgarciadiez01.github.io/clinicaltrials_neuromuscular_Iberia/
- **Refresh** button re-queries ClinicalTrials.gov; indications are configured in the `GROUPS` array in `index.html`.
- Manual trials and notes are stored in each user's browser (localStorage). Use Export/Import to share them.

Run locally: open `index.html`, or `python3 -m http.server 8000`.
