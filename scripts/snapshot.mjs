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
  palma:[39.5696,2.6502],'las palmas de gran canaria':[28.1235,-15.4363],'santa cruz de tenerife':[28.4636,-16.2518],'sant cugat del vallès':[41.4722,2.0864],
  donostia:[43.3183,-1.9812],'san sebastian':[43.3183,-1.9812],vitoria:[42.8467,-2.6716],'vitoria-gasteiz':[42.8467,-2.6716],caceres:[39.4753,-6.3724],'santa coloma de gramenet':[41.4515,2.208],'castello de la plana':[39.9864,-0.0513],castellon:[39.9864,-0.0513],pontevedra:[42.431,-8.6444],lleida:[41.6176,0.62],girona:[41.9794,2.8214],tarragona:[41.1189,1.2445],reus:[41.1548,1.1078],alicante:[38.3452,-0.481],elche:[38.2699,-0.7126],jaen:[37.7796,-3.7849],huelva:[37.2614,-6.9447],cadiz:[36.5271,-6.2886],badajoz:[38.8794,-6.9707],albacete:[38.9943,-1.8585],toledo:[39.8628,-4.0273],leon:[42.5987,-5.5671],burgos:[42.3439,-3.6969],logrono:[42.4627,-2.445],terrassa:[41.5632,2.0089],sabadell:[41.5463,2.1086],mataro:[41.5381,2.4445],manresa:[41.7254,1.8267],alcorcon:[40.3458,-3.8249],leganes:[40.3272,-3.7635],'pozuelo de alarcon':[40.4357,-3.8134],'alcala de henares':[40.4818,-3.3635],torrejon:[40.4553,-3.4727],fuenlabrada:[40.2842,-3.7942],'san sebastian de los reyes':[40.5444,-3.6269],amadora:[38.7538,-9.2308],almada:[38.679,-9.1569],setubal:[38.5244,-8.8882],aveiro:[40.6405,-8.6538],viseu:[40.661,-7.9097],funchal:[32.6669,-16.9241],leiria:[39.7437,-8.8071],guimaraes:[41.4425,-8.2918],evora:[38.5714,-7.9135],matosinhos:[41.1844,-8.6963],'vila nova de gaia':[41.1239,-8.6118]};

const API = 'https://clinicaltrials.gov/api/v2/studies';
const FIELDS = ['NCTId','BriefTitle','OfficialTitle','OverallStatus','LeadSponsorName','Phase','Condition','InterventionName','StartDate','PrimaryCompletionDate','EnrollmentCount','LastUpdatePostDate','WhyStopped',
  'SecondaryId','LocationFacility','LocationCity','LocationCountry','LocationStatus','LocationGeoPoint'].join(',');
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
    start:(st.startDateStruct||{}).date||'', primaryCompletion:(st.primaryCompletionDateStruct||{}).date||'', completion:(st.completionDateStruct||{}).date||'',
    enrollment:(dm.enrollmentInfo||{}).count??null, updated:(st.lastUpdatePostDateStruct||{}).date||'', whyStopped:st.whyStopped||'',
    secondaryIds:(id.secondaryIdInfos||[]).map(x=>x.id).filter(Boolean),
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


/* ------------------------------------------------------------------
   EU CTIS (EU Clinical Trials Information System) — public search API
   Only organisation name, city and country of sites are kept: the public
   records also contain investigators' e-mails/phones, which are NOT stored.
   ------------------------------------------------------------------ */
const CTIS = 'https://euclinicaltrials.eu/ctis-public-api/';
const CTIS_TERMS = {
  MG:['myasthenia gravis'], CIDP:['CIDP','chronic inflammatory demyelinating'], MMN:['multifocal motor neuropathy'],
  MYO:['myositis','dermatomyositis','necrotizing myopathy','antisynthetase'], TED:['thyroid eye disease','Graves orbitopathy','thyroid-associated ophthalmopathy'],
  SJS:['Sjogren'], SSC:['systemic sclerosis'], ITP:['immune thrombocytopenia'],
};
// CTIS public status code (per member state) -> CT.gov-style status used by the app.
// Codes observed in the public API: 2/3 authorised, recruitment not started; 4 ongoing, recruiting; 5 ongoing, not recruiting;
// 6 halted; 8 ended; 11 not authorised. (Mapping inferred from the data; the raw code is kept in `ctisStatus`.)
const CTIS_STATUS = {2:'NOT_YET_RECRUITING',3:'NOT_YET_RECRUITING',4:'RECRUITING',5:'ACTIVE_NOT_RECRUITING',6:'SUSPENDED',7:'SUSPENDED',8:'COMPLETED'};
const RANK = {RECRUITING:5,NOT_YET_RECRUITING:4,ACTIVE_NOT_RECRUITING:3,SUSPENDED:2,COMPLETED:1,UNKNOWN:0};
const strip = s => String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
const title = s => String(s||'').toLowerCase().replace(/(^|[\s\-'(])\p{L}/gu, m => m.toUpperCase());

async function ctisPost(body, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(CTIS + 'search', {method:'POST', headers:{'Content-Type':'application/json', Accept:'application/json'}, body:JSON.stringify(body)});
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (e) { if (i >= tries) throw new Error('CTIS search: ' + e.message); await new Promise(r => setTimeout(r, 2000 * i)); }
  }
}
async function ctisRetrieve(ct, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(CTIS + 'retrieve/' + ct, {headers:{Accept:'application/json'}});
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (e) { if (i >= tries) throw new Error('CTIS retrieve ' + ct + ': ' + e.message); await new Promise(r => setTimeout(r, 2000 * i)); }
  }
}
async function pool(items, n, fn) {
  const out = []; let i = 0;
  await Promise.all(Array.from({length:n}, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}
const phaseOf = s => { const m = [...String(s||'').matchAll(/Phase\s+(IV|III|II|I)\b/g)].map(x => ({I:'1',II:'2',III:'3',IV:'4'}[x[1]])); return m.length ? 'Phase ' + [...new Set(m)].join('/') : ''; };

async function buildCtis(ctgov) {
  // city centroids learned from CT.gov sites (accent-insensitive) -> approximate coordinates for CTIS sites
  const acc = new Map();
  for (const t of ctgov) for (const s of t.sites) if (s.lat != null && !s.approx) {
    const k = strip(s.city); const a = acc.get(k) || {la:0, lo:0, n:0}; a.la += s.lat; a.lo += s.lon; a.n++; acc.set(k, a);
  }
  const centroid = city => { const k = strip(city); const a = acc.get(k); if (a) return [a.la/a.n, a.lo/a.n]; const c = CITY_XY[k]; return c || null; };
  const siteByName = new Map();
  for (const t of ctgov) for (const s of t.sites) if (s.lat != null && !s.approx) siteByName.set(strip(s.name), s);
  const secIds = new Map();                                   // EU CT number prefix -> CT.gov trial
  for (const t of ctgov) for (const id of t.secondaryIds || []) for (const m of id.matchAll(/\d{4}-\d{6}-\d{2}/g)) secIds.set(m[0], t);
  const nctIds = new Map(ctgov.map(t => [t.id, t]));

  // 1) search
  const found = new Map();
  for (const g of GROUPS) for (const term of CTIS_TERMS[g.id]) {
    for (let page = 1, more = true; more && page <= 10; page++) {
      const d = await ctisPost({pagination:{page, size:100}, sort:{property:'decisionDate', direction:'DESC'}, searchCriteria:{containAny:term}});
      for (const x of d.data || []) {
        if (!(x.trialCountries || []).some(c => /^(Spain|Portugal):/.test(c))) continue;
        if (!g.re.test([x.ctTitle, x.shortTitle, x.conditions].join(' '))) continue;
        const f = found.get(x.ctNumber) || {x, groups:new Set()}; f.groups.add(g.id); found.set(x.ctNumber, f);
      }
      more = !!d.pagination?.nextPage;
    }
  }
  // 2) retrieve details (sites + per-country status)
  const out = [], links = [];
  await pool([...found.keys()], 4, async ct => {
    const d = await ctisRetrieve(ct), f = found.get(ct), x = f.x, a = d.authorizedApplication || {};
    const ncts = [...new Set(JSON.stringify(d).match(/NCT\d{8}/g) || [])];
    const prefix = ct.slice(0, 14);
    const dup = ncts.map(n => nctIds.get(n)).find(Boolean) || secIds.get(prefix);
    if (dup) { links.push({nct:dup.id, ct}); return; }       // already tracked via ClinicalTrials.gov
    const mscs = new Map((a.memberStatesConcerned || []).map(m => [m.mscName, m.mscPublicStatusCode]));
    const sites = []; let best = 'UNKNOWN', start = '';
    for (const p of a.authorizedPartsII || []) {
      const country = p.mscInfo?.countryName; if (!COUNTRIES.includes(country)) continue;
      const code = mscs.get(country) ?? p.mscInfo?.trialStatus, st = CTIS_STATUS[code] || 'UNKNOWN';
      if (code === 11) continue;                              // not authorised
      if (RANK[st] > RANK[best]) best = st;
      start = start || p.mscInfo?.activeTrialPeriod?.trialStartDate || '';
      for (const ts of p.trialSites || []) {
        const o = ts.organisationAddressInfo?.organisation || {}, ad = ts.organisationAddressInfo?.address || {};
        if (!o.name) continue;
        const city = title(String(ad.city||'').split(/[.;]/)[0]), name = title(o.name);
        let lat = null, lon = null, approx = false;
        const known = siteByName.get(strip(name));
        if (known) { lat = known.lat; lon = known.lon; }
        else { const c = centroid(city); if (c) { lat = c[0]; lon = c[1]; approx = true; } }
        sites.push({name, city, country, status:st, ctisStatus:code, lat, lon, approx});
      }
    }
    if (!sites.length) return;
    const clean = s => String(s||'').replace(/\s+/g, ' ').trim();
    out.push({
      id:ct, source:'ctis', title:clean(String(x.shortTitle ? x.ctTitle.split('\n')[0] : x.ctTitle)).slice(0, 300) || ct,
      sponsor:x.sponsor || '', phase:phaseOf(x.trialPhase), overall:best,
      conditions:String(x.conditions||'').split(/,\s*/).slice(0, 6), interventions:x.product ? [clean(x.product).slice(0, 200)] : [],
      start, primaryCompletion:'', enrollment:x.totalNumberEnrolled ? +x.totalNumberEnrolled || null : null, updated:(x.lastUpdated||'').slice(0,10), whyStopped:'',
      shortTitle:x.shortTitle || '', relatedNct:ncts, groups:[...f.groups].sort(), sites:sites.sort((p,q) => siteKey(p.name,p.city).localeCompare(siteKey(q.name,q.city)))
    });
  });
  for (const l of links) { const t = nctIds.get(l.nct); if (t) t.euct = l.ct; }
  return out.sort((p,q) => p.id.localeCompare(q.id));
}


/* ------------------------------------------------------------------
   Geocoding of approximate / missing site locations (OpenStreetMap Nominatim)
   - only named hospitals (placeholder names like "Research Site" are skipped)
   - every result (also failures) is cached in data/geocache.json, so each site is looked up once
   - polite: 1 request per ~1.1 s, identifying User-Agent, capped per run
   - matches on the site's own (cleaned) name are treated as exact; matches on a name derived from it (e.g. "Hospital X" for a Portuguese local health unit) are only suggestions and stay flagged as approximate
   - a match is accepted only if it is a facility-type result inside Spain/Portugal and near the expected city
   ------------------------------------------------------------------ */
const GENERIC_RE=/^\(facility not listed\)|^(research|clinical study|cinical study|study|trial|clinical trial|investigator|investigative|local institution|local)\s+(site|center|centre|institution|location)\b|investigat(or|ive|ional)s?\s+site|\b(trial|study)\s+site\b|\bsite in\b|\bsite\s*(no\.?|#|nº)?\s*\d+\b|^site\b/i;  // mirrors index.html
const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
const GEO_UA = 'iberia-clinical-trials-tracker/1.0 (open-source research tool; github pages project)';
const GEO_MAX_PER_RUN = 150, GEO_RETRY_DAYS = 45;
const BBOX = {Spain:[27,44.2,-18.5,4.6], Portugal:[32,42.3,-31.5,-6]};      // [latMin,latMax,lonMin,lonMax]
const FACILITY = /^(hospital|clinic|doctors|university|college|healthcare|medical_centre|centre|dentist|research_institute|institute)$/i;
const km = (a,b,c,d) => { const R=6371, r=x=>x*Math.PI/180, dl=r(c-a), dn=r(d-b); const h=Math.sin(dl/2)**2+Math.cos(r(a))*Math.cos(r(c))*Math.sin(dn/2)**2; return 2*R*Math.asin(Math.sqrt(h)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const geoKey = (s) => [strip(s.name), strip(s.city), s.country].join('|');

function geoQueries(s) {
  const city = s.city || '', out = [], guesses = new Set();
  const clean = x => x.replace(/\s+/g, ' ').replace(/^[\s,.\-]+|[\s,.\-]+$/g, '');
  const legal = x => clean(x.replace(/\b(e\.?p\.?e\.?|s\.?l\.?|s\.?a\.?|s\.?l\.?u\.?|consorcio|consorci|asociaci[oó]n?|associacao|associa[cç][aã]o)\b\.?/ig, ' ')
                           .replace(/\b(fundaci[oó]n?|fundacio)\s+(para la investigaci[oó]n biom[eé]dica|per a la investigaci[oó]).*? del?\s+/ig, ' ')
                           .replace(/^el\s+/i, ''));
  const name = clean(String(s.name)), base = legal(name);
  if (name.length <= 100) out.push(name + ', ' + city);
  if (base !== name && base.length <= 100) out.push(base + ', ' + city);
  // Portuguese local health units / hospital centres are named after their main hospital
  const uls = base.match(/^unidade local de sa[uú]de (?:de |do |da |dos |das )?(.+)$/i) || base.match(/^centro hospitalar (?:de |do |da |dos |das |universit[aá]rio )?(.+)$/i);
  if (uls) { const x = uls[1].replace(/[\/].*$/, '').trim(); for (const q of ['Hospital ' + x + ', ' + city, 'Hospital de ' + x + ', ' + city]) { out.push(q); guesses.add(q); } }
  // Galician / Basque / Catalan complexes: try the part that names the hospital
  for (const p of name.split(/[,;()\-–]| - /).map(clean).filter(Boolean))
    if (/hospital|hospitalar|cl[ií]nic|centro m[eé]dico|universit|instituto|institut|policl|complexo|complejo/i.test(p) && p.length <= 90 && p !== name) { const q = legal(p) + ', ' + city; out.push(q); guesses.add(q); }
  return [...new Set(out.map(x => x.replace(/,\s*$/, '')))].slice(0, 4).map(q => ({q, guess: guesses.has(q)}));
}
async function nominatim(q, country) {
  const p = new URLSearchParams({format:'jsonv2', limit:'3', countrycodes: country === 'Portugal' ? 'pt' : 'es', q});
  const r = await fetch(NOMINATIM + '?' + p, {headers:{'User-Agent':GEO_UA, 'Accept-Language':'es,pt,en'}});
  if (r.status === 429 || r.status >= 500) throw Object.assign(new Error('Nominatim HTTP ' + r.status), {stop:true});
  if (!r.ok) throw new Error('Nominatim HTTP ' + r.status);
  return r.json();
}
function acceptable(res, s) {
  const bb = BBOX[s.country]; if (!bb) return null;
  for (const x of res) {
    const lat = +x.lat, lon = +x.lon;
    if (!(lat >= bb[0] && lat <= bb[1] && lon >= bb[2] && lon <= bb[3])) continue;
    if (!(/^(amenity|healthcare|building|office|education)$/.test(x.category) || FACILITY.test(x.type))) continue;
    if (s.lat != null && km(lat, lon, s.lat, s.lon) > 40) continue;            // must be near the city we already know
    return {lat:+lat.toFixed(5), lon:+lon.toFixed(5), osm:x.category + '/' + x.type};
  }
  return null;
}
async function applyGeocodes(trials) {
  const cache = await readJson('data/geocache.json', {});
  const todo = new Map();
  for (const t of trials) for (const s of t.sites) {
    if ((s.lat != null && !s.approx) || GENERIC_RE.test(String(s.name).trim()) || !s.city) continue;
    const k = geoKey(s), c = cache[k];
    if (c && (c.ok || Date.now() - Date.parse(c.t) < GEO_RETRY_DAYS * 864e5)) continue;
    if (!todo.has(k)) todo.set(k, s);
  }
  let used = 0, found = 0, stopped = false;
  for (const [k, s] of todo) {
    if (stopped || used >= GEO_MAX_PER_RUN) break;
    let hit = null;
    try {
      for (const {q, guess} of geoQueries(s)) {
        await sleep(1100); used++;
        hit = acceptable(await nominatim(q, s.country), s);
        if (hit) { hit.q = q; hit.guess = guess; break; }
      }
    } catch (e) { console.warn('Geocoding stopped: ' + e.message); if (e.stop) stopped = true; continue; }
    cache[k] = hit ? {ok:true, ...hit, t:new Date().toISOString()} : {ok:false, t:new Date().toISOString()};
    if (hit) found++;
  }
  console.log(`Geocoding: ${todo.size} site(s) pending, ${used} request(s), ${found} located`);
  let applied = 0;
  for (const t of trials) for (const s of t.sites) {
    if ((s.lat != null && !s.approx) || GENERIC_RE.test(String(s.name).trim())) continue;
    const c = cache[geoKey(s)];
    if (c?.ok) { s.lat = c.lat; s.lon = c.lon; s.geoQ = c.q; if (c.guess) { s.approx = true; s.geo = 'osm-guess'; } else { s.approx = false; s.geo = 'osm'; } applied++; }
  }
  const sorted = Object.fromEntries(Object.entries(cache).sort(([a],[b]) => a.localeCompare(b)));
  await writeFile('data/geocache.json', JSON.stringify(sorted, null, 0).replace(/\},"/g, '},\n"') + '\n');
  console.log(`Geocoded locations applied to ${applied} site entries`);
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
const ctgov = await build();
const prev = await readJson('data/trials.json', null);
let ctisTrials = [];
try { ctisTrials = await buildCtis(ctgov); console.log(`CTIS: ${ctisTrials.length} additional trial(s)`); }
catch (e) {
  console.warn('CTIS failed, keeping previous CTIS entries: ' + e.message);
  ctisTrials = (prev?.trials || []).filter(t => t.source === 'ctis');
}
const trials = [...ctgov, ...ctisTrials].sort((a,b) => a.id.localeCompare(b.id));
await mkdir('data', { recursive: true });
try { await applyGeocodes(trials); } catch (e) { console.warn('Geocoding skipped: ' + e.message); }
if (prev?.trials?.length && trials.length < prev.trials.length * 0.7) {
  console.error(`Refusing to overwrite: ${trials.length} trials vs ${prev.trials.length} previously (>30% drop).`);
  process.exit(1);
}
if (trials.length === 0) { console.error('No trials returned'); process.exit(1); }

await mkdir('data', { recursive: true });
const changes = await readJson('data/changes.json', { events: [] });
const cutoff = Date.now() - 365 * 864e5;
if (prev && !process.argv.includes('--no-events')) {
  let fresh = diff(prev.trials, trials, now);
  // first import of a new source: its trials are not "new" in the registry, so don't report them as such
  if (!prev.trials.some(t => t.source === 'ctis')) fresh = fresh.filter(e => !(e.type === 'new_trial' && trials.find(t => t.id === e.id)?.source === 'ctis'));
  changes.events = [...fresh, ...changes.events].filter(e => Date.parse(e.date) >= cutoff).slice(0, 2000);
  console.log(`${fresh.length} change event(s)`);
} else console.log('No change events recorded (baseline or --no-events)');
changes.updated = now;
await writeFile('data/trials.json', JSON.stringify({ fetchedAt: now, sources: ['ClinicalTrials.gov API v2', 'EU CTIS public API'], trials }) + '\n');
await writeFile('data/changes.json', JSON.stringify(changes, null, 1) + '\n');
console.log(`Wrote ${trials.length} trials`);
