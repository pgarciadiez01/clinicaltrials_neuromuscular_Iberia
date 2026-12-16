// Nightly snapshot of ClinicalTrials.gov for Spain + Portugal.
// Writes data/trials.json and appends change events to data/changes.json.
// NOTE: GROUPS / COUNTRIES / CITY_XY mirror the constants in index.html — keep them in sync.
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const GROUPS = [
  {id:'MG',  q:'myasthenia gravis', re:/myasthenia|\bgMG\b/i},
  {id:'CIDP',q:'chronic inflammatory demyelinating polyneuropathy OR CIDP', re:/\bCIDP\b|chronic inflammatory demyelinating/i},
  {id:'MMN', q:'multifocal motor neuropathy', re:/multifocal motor neuropathy|\bMMN\b/i},
  {id:'MYO', q:'myositis OR dermatomyositis OR immune-mediated necrotizing myopathy OR antisynthetase syndrome', re:/myositis|necroti[sz]ing myopathy|\bIMNM\b|synthetase|inflammatory myopathy/i},
  {id:'TED', q:'thyroid eye disease OR Graves orbitopathy', re:/thyroid eye|graves.{0,3} (orbitopathy|ophthalmopathy)|thyroid.associated ophthalmopathy|\bTED\b/i},
  {id:'SJS', q:'Sjogren', re:/sj[oö]gren/i},
  {id:'SSC', q:'systemic sclerosis', re:/systemic sclerosis|scleroderma/i},
  {id:'ITP', q:'immune thrombocytopenia', re:/thrombocytopeni|\bITP\b/i},
];
const COUNTRIES = ['Spain','Portugal'];
const CITY_XY = {madrid:[40.4168,-3.7038],barcelona:[41.3874,2.1686],valencia:[39.4699,-0.3763],sevilla:[37.3891,-5.9845],seville:[37.3891,-5.9845],
  malaga:[36.7213,-4.4214],'málaga':[36.7213,-4.4214],bilbao:[43.263,-2.935],zaragoza:[41.6488,-0.8891],pamplona:[42.8125,-1.6458],
  santander:[43.4623,-3.81],oviedo:[43.3614,-5.8593],barakaldo:[43.2956,-2.9886],badalona:[41.45,2.2474],majadahonda:[40.4733,-3.8714],
  alcala:[40.4818,-3.3635],getafe:[40.3083,-3.7327],lisboa:[38.7223,-9.1393],lisbon:[38.7223,-9.1393],porto:[41.1579,-8.6291],coimbra:[40.2033,-8.4103],
  braga:[41.5454,-8.4265],faro:[37.0194,-7.9304],'hospitalet de llobregat':[41.3596,2.1002],"l'hospitalet de llobregat":[41.3596,2.1002],
  murcia:[37.9922,-1.1307],granada:[37.1773,-3.5986],cordoba:[37.8882,-4.7794],'córdoba':[37.8882,-4.7794],salamanca:[40.9701,-5.6635],
  valladolid:[41.6523,-4.7245],'a coruña':[43.3623,-8.4115],'santiago de compostela':[42.8782,-8.5448],vigo:[42.2406,-8.7207],
  palma:[39.5696,2.6502],'las palmas de gran canaria':[28.1235,-15.4363],'santa cruz de tenerife':[28.4636,-16.2518],'sant cugat del vallès':[41.4722,2.0864]};

const API = 'https://clinicaltrials.gov/api/v2/studies';
const FIELDS = ['NCTId','BriefTitle','OfficialTitle','OverallStatus','LeadSponsorName','Phase','Condition','InterventionName','StartDate','PrimaryCompletionDate','EnrollmentCount','LastUpdatePostDate','WhyStopped',
  'LocationFacility','LocationCity','LocationCountry','LocationStatus','LocationGeoPoint'].join(',');
const siteKey = (n,c) => (String(n||'').trim()+'|'+String(c||'').trim()).toLowerCase().replace(/\s+/g,' ');

async function getJson(url, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (e) {
      if (i >= tries) throw new Error(`${e.message} for ${url}`);
      await new Promise(r => setTimeout(r, 1500 * i));
    }
  }
}
async function fetchAll(cond, country) {
  const out = []; let token = null, guard = 0;
  do {
    const p = new URLSearchParams({'query.cond':cond,'query.locn':country,pageSize:'100',fields:FIELDS});
    if (token) p.set('pageToken', token);
    const j = await getJson(API + '?' + p);
    out.push(...(j.studies || [])); token = j.nextPageToken || null;
  } while (token && ++guard < 20);
  return out;
}
function normalize(study, groupId) {
  const ps=study.protocolSection||{}, id=ps.identificationModule||{}, st=ps.statusModule||{}, sp=ps.sponsorCollaboratorsModule||{},
        dm=ps.designModule||{}, cm=ps.conditionsModule||{}, am=ps.armsInterventionsModule||{}, cl=ps.contactsLocationsModule||{};
  const t = {
    id:id.nctId, source:'ctgov', title:id.briefTitle||id.officialTitle||id.nctId, sponsor:(sp.leadSponsor||{}).name||'',
    phase:(dm.phases||[]).map(p=>p.replace('PHASE','Phase ').replace('EARLY_Phase 1','Early Phase 1').replace('NA','N/A')).join('/')||'',
    overall:st.overallStatus||'UNKNOWN', conditions:cm.conditions||[], interventions:(am.interventions||[]).map(i=>i.name).filter(Boolean),
    start:(st.startDate||{}).date||'', primaryCompletion:(st.primaryCompletionDate||{}).date||'',
    enrollment:(dm.enrollmentInfo||{}).count??null, updated:st.lastUpdatePostDate||'', whyStopped:st.whyStopped||'',
    groups:[groupId], sites:[]
  };
  for (const l of (cl.locations||[])) {
    if (!COUNTRIES.includes(l.country)) continue;
    let lat=l.geoPoint?.lat, lon=l.geoPoint?.lon, approx=false;
    if (lat==null) { const c=CITY_XY[String(l.city||'').toLowerCase()]; if (c) { lat=c[0]; lon=c[1]; approx=true; } }
    t.sites.push({name:l.facility||('(facility not listed) '+(l.city||'')), city:l.city||'', country:l.country, status:l.status||null, lat:lat??null, lon:lon??null, approx});
  }
  return t;
}

async function build() {
  const byId = new Map();
  const jobs = GROUPS.flatMap(g => COUNTRIES.map(c => ({g,c})));
  await Promise.all(jobs.map(async ({g,c}) => {
    for (const s of await fetchAll(g.q, c)) {
      const t = normalize(s, g.id); if (!t.id) continue;
      if (!g.re.test([t.title, ...t.conditions].join(' '))) continue;
      const prev = byId.get(t.id);
      if (prev) {
        if (!prev.groups.includes(g.id)) prev.groups.push(g.id);
        const have = new Set(prev.sites.map(x => siteKey(x.name, x.city)));
        t.sites.forEach(x => { if (!have.has(siteKey(x.name, x.city))) prev.sites.push(x); });
      } else byId.set(t.id, t);
    }
  }));
  const trials = [...byId.values()].filter(t => t.sites.length).sort((a,b) => a.id.localeCompare(b.id));
  for (const t of trials) { t.groups.sort(); t.sites.sort((a,b) => siteKey(a.name,a.city).localeCompare(siteKey(b.name,b.city))); }
  return trials;
}

function diff(oldT, newT, date) {
  const ev = [], om = new Map(oldT.map(t => [t.id, t])), nm = new Map(newT.map(t => [t.id, t]));
  const base = t => ({date, id:t.id, title:t.title, groups:t.groups, sponsor:t.sponsor});
  for (const t of newT) {
    const o = om.get(t.id);
    if (!o) { ev.push({...base(t), type:'new_trial', status:t.overall, detail:`${t.sites.length} site(s) in Iberia`}); continue; }
    if (o.overall !== t.overall) ev.push({...base(t), type:'status_change', from:o.overall, to:t.overall, detail:t.whyStopped||''});
    const os = new Map(o.sites.map(s => [siteKey(s.name,s.city), s])), ns = new Map(t.sites.map(s => [siteKey(s.name,s.city), s]));
    const added = [...ns].filter(([k]) => !os.has(k)).map(([,s]) => `${s.name} (${s.city})`);
    const removed = [...os].filter(([k]) => !ns.has(k)).map(([,s]) => `${s.name} (${s.city})`);
    if (added.length) ev.push({...base(t), type:'sites_added', sites:added});
    if (removed.length) ev.push({...base(t), type:'sites_removed', sites:removed});
    // per-site status moves on recruiting trials (e.g. a center closes)
    const moved = [...ns].filter(([k,s]) => os.has(k) && os.get(k).status !== s.status && s.status && os.get(k).status)
      .map(([k,s]) => `${s.name} (${s.city}): ${os.get(k).status} → ${s.status}`);
    if (moved.length) ev.push({...base(t), type:'site_status', sites:moved});
  }
  for (const o of oldT) if (!nm.has(o.id)) ev.push({...base(o), type:'removed_trial', detail:'No longer returned by the registry search'});
  return ev;
}

const readJson = async (p, def) => { try { return JSON.parse(await readFile(p, 'utf8')); } catch { return def; } };

const now = new Date().toISOString();
const trials = await build();
const prev = await readJson('data/trials.json', null);
if (prev?.trials?.length && trials.length < prev.trials.length * 0.7) {
  console.error(`Refusing to overwrite: ${trials.length} trials vs ${prev.trials.length} previously (>30% drop).`);
  process.exit(1);
}
if (trials.length === 0) { console.error('No trials returned'); process.exit(1); }

await mkdir('data', { recursive: true });
const changes = await readJson('data/changes.json', { events: [] });
const cutoff = Date.now() - 365 * 864e5;
if (prev) {
  const fresh = diff(prev.trials, trials, now);
  changes.events = [...fresh, ...changes.events].filter(e => Date.parse(e.date) >= cutoff).slice(0, 2000);
  console.log(`${fresh.length} change event(s)`);
} else console.log('Baseline snapshot (no previous data)');
changes.updated = now;
await writeFile('data/trials.json', JSON.stringify({ fetchedAt: now, source: 'ClinicalTrials.gov API v2', trials }) + '\n');
await writeFile('data/changes.json', JSON.stringify(changes, null, 1) + '\n');
console.log(`Wrote ${trials.length} trials`);
