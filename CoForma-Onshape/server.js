// CoForma · server.
// 1. Serve il pannello (al posto di `python3 -m http.server 8000`).
// 2. Legge il Part Studio aperto con le API REST di Onshape. Due modi di accesso:
//    - OAuth (ONSHAPE_CLIENT_ID e ONSHAPE_CLIENT_SECRET): ogni persona entra con il
//      proprio account Onshape. È il modo del server online.
//    - Chiavi API (ONSHAPE_ACCESS_KEY e ONSHAPE_SECRET_KEY): agiscono a nome di chi le
//      ha create, quindi solo in locale.
//    Chiavi e token restano qui: il browser riceve solo i dati del pezzo.
//
// Avvio:  node server.js        (Node 18 o più recente, nessuna dipendenza)

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { AsyncLocalStorage } = require('node:async_hooks');
const LINGUA_EN = require('./lingua-en.js');

const ROOT = __dirname;

/* —— Configurazione da .env —— */
function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    const value = m[2].replace(/^(['"])(.*)\1$/, '$2');
    if (!(m[1] in process.env)) process.env[m[1]] = value;
  }
}
loadEnv(path.join(ROOT, '.env'));

const PORT = Number(process.env.PORT) || 8000;
const ONSHAPE_URL = (process.env.ONSHAPE_URL || 'https://cad.onshape.com').replace(/\/$/, '');
if (!/^https:\/\//.test(ONSHAPE_URL) && !/^http:\/\/localhost(:\d+)?$/.test(ONSHAPE_URL)) {
  console.error('ONSHAPE_URL deve iniziare con https:// (le chiavi non devono viaggiare in chiaro).');
  process.exit(1);
}
const API_VERSION = process.env.ONSHAPE_API_VERSION || 'v10';
const ACCESS = process.env.ONSHAPE_ACCESS_KEY || '';
const SECRET = process.env.ONSHAPE_SECRET_KEY || '';

// Indirizzo pubblico del pannello. Render lo dà in RENDER_EXTERNAL_URL.
const PUBLIC_URL = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
if (!/^https:\/\//.test(PUBLIC_URL) && !/^http:\/\/localhost(:\d+)?$/.test(PUBLIC_URL)) {
  console.error('PUBLIC_URL deve iniziare con https:// (oppure essere http://localhost:<porta>).');
  process.exit(1);
}
const ONLINE = PUBLIC_URL.startsWith('https://') || Boolean(process.env.RENDER);

const CLIENT_ID = (process.env.ONSHAPE_CLIENT_ID || '').trim();
const CLIENT_SECRET = (process.env.ONSHAPE_CLIENT_SECRET || '').trim();
const OAUTH = Boolean(CLIENT_ID && CLIENT_SECRET);
const OAUTH_URL = (process.env.ONSHAPE_OAUTH_URL || 'https://oauth.onshape.com').replace(/\/$/, '');
const REDIRECT_URI = `${PUBLIC_URL}/oauth/redirect`;

// Le chiavi API agiscono a nome di chi le ha create: su un server pubblico chiunque
// modificherebbe i documenti di quella persona. Online si entra solo con OAuth.
if (ONLINE && (ACCESS || SECRET)) {
  console.error('Online le chiavi API non si usano: togli ONSHAPE_ACCESS_KEY e ONSHAPE_SECRET_KEY e imposta ONSHAPE_CLIENT_ID e ONSHAPE_CLIENT_SECRET (OAuth).');
  process.exit(1);
}
const CHIAVI = !OAUTH && Boolean(ACCESS && SECRET);
const configured = OAUTH || CHIAVI;
const EXTENSION_ID = (process.env.COFORMA_EXTENSION_ID || '').trim(); // ID dell'estensione del browser, se la usi
if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
  console.warn('ATTENZIONE: NODE_TLS_REJECT_UNAUTHORIZED=0 disattiva il controllo dei certificati: le chiavi Onshape potrebbero essere intercettate. Togli questa variabile dal terminale.');
}

/* —— Chiamate a Onshape —— */
let calls = 0; // con le chiavi: chiamate fatte da quando il server è acceso (il piano Student ne ha un numero limitato)

// Richiesta in corso: con OAuth porta la sessione di chi la fa
const contesto = new AsyncLocalStorage();
const sessioneCorrente = () => contesto.getStore()?.sessione || null;
// Chiamate di questa persona (OAuth) o del server (chiavi)
const chiamate = () => sessioneCorrente()?.chiamate ?? calls;
function contaChiamata() {
  const s = sessioneCorrente();
  if (s) s.chiamate++; else calls++;
}

class OnshapeError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
// Al pannello arrivano solo i messaggi nostri, mai dettagli interni di Node
const messaggioSicuro = (e) => (e instanceof OnshapeError ? e.message : 'Dato non disponibile.');

const ACCESSO_SCADUTO = 'Accesso a Onshape scaduto: chiudi e riapri il pannello di CoForma per entrare di nuovo.';

function explain(status) {
  if (status === 401) return OAUTH ? ACCESSO_SCADUTO : 'Onshape non accetta le chiavi: ricontrolla ONSHAPE_ACCESS_KEY e ONSHAPE_SECRET_KEY in .env.';
  if (status === 403) {
    return OAUTH
      ? 'Onshape non dà a CoForma il permesso per questo documento: serve un documento che puoi modificare.'
      : 'Le chiavi non hanno il permesso per questo documento (per leggere serve «Application can read your documents», per applicare le strategie anche «Application can write to your documents»).';
  }
  if (status === 404) return 'Onshape non trova il documento o l\'elemento: controlla gli ID.';
  if (status === 429) return 'Troppe chiamate: Onshape ha raggiunto il limite delle API. Riprova più tardi.';
  return `Onshape ha risposto con errore ${status}.`;
}

/* —— Accesso OAuth: una sessione per persona, solo in memoria ——
   Un riavvio del server (deploy, risveglio di Render) le cancella: la persona
   rientra con un clic, perché Onshape ricorda il permesso già dato. */
const sessioni = new Map(); // id del cookie → { access, refresh, scade, chiamate }
const accessi = new Map(); // state OAuth → { ritorno, quando }
const MAX_SESSIONI = 1000;
const SESSIONE_MS = 30 * 24 * 3600 * 1000;
const COOKIE_SESSIONE = 'coforma_sessione';
const COOKIE_ACCESSO = 'coforma_accesso';
const nuovoId = () => crypto.randomBytes(32).toString('base64url');

async function richiestaToken(campi) {
  const res = await fetch(`${OAUTH_URL}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({ ...campi, client_id: CLIENT_ID, client_secret: CLIENT_SECRET }),
    signal: AbortSignal.timeout(20000),
  }).catch(() => { throw new OnshapeError(504, 'Onshape non risponde: riprova tra poco.'); });
  const out = await res.json().catch(() => ({}));
  if (!res.ok || !out.access_token) throw new OnshapeError(401, ACCESSO_SCADUTO);
  return out;
}

function salvaToken(s, t) {
  s.access = t.access_token;
  if (t.refresh_token) s.refresh = t.refresh_token;
  s.scade = Date.now() + (Number(t.expires_in) || 3600) * 1000;
}

// Il token dura circa un'ora: poco prima della scadenza si rinnova (una volta sola
// anche se arrivano più chiamate insieme)
async function tokenValido(s) {
  if (Date.now() < s.scade - 60000) return s.access;
  if (!s.refresh) throw new OnshapeError(401, ACCESSO_SCADUTO);
  s.rinnovo ||= richiestaToken({ grant_type: 'refresh_token', refresh_token: s.refresh })
    .then((t) => salvaToken(s, t))
    .catch((e) => { sessioni.delete(s.id); throw e; })
    .finally(() => { s.rinnovo = null; });
  await s.rinnovo;
  return s.access;
}

async function autorizzazione() {
  if (CHIAVI) return `Basic ${Buffer.from(`${ACCESS}:${SECRET}`).toString('base64')}`;
  if (!OAUTH) {
    throw new OnshapeError(503, ONLINE
      ? 'Questo server di CoForma non ha ancora l\'accesso con Onshape: per ora il pannello funziona solo in anteprima.'
      : 'Chiavi API mancanti: copia .env.example in .env e incolla le tue chiavi.');
  }
  const s = sessioneCorrente();
  if (!s) throw new OnshapeError(401, ACCESSO_SCADUTO);
  return `Bearer ${await tokenValido(s)}`;
}

async function onshapeGet(apiPath, query = {}, body = undefined, method = undefined) {
  const auth = await autorizzazione();
  const qs = new URLSearchParams(query).toString();
  const url = `${ONSHAPE_URL}/api/${API_VERSION}${apiPath}${qs ? `?${qs}` : ''}`;
  contaChiamata();
  const res = await fetch(url, {
    method: method || (body ? 'POST' : 'GET'),
    headers: {
      // Chiavi API (Basic) in locale, token OAuth (Bearer) per chi entra con il proprio account
      Authorization: auth,
      Accept: 'application/json;charset=UTF-8; qs=0.09',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  }).catch((e) => {
    throw new OnshapeError(504, e.name === 'TimeoutError' ? 'Onshape non ha risposto in tempo: riprova.' : 'Connessione a Onshape non riuscita: controlla la rete.');
  });
  if (!res.ok) throw new OnshapeError(res.status, explain(res.status));
  // Risposta vuota (es. 204 di sessioninfo): Onshape non ha riconosciuto le chiavi
  const text = await res.text();
  if (!text) throw new OnshapeError(401, explain(401));
  try { return JSON.parse(text); } catch { throw new OnshapeError(502, 'Risposta di Onshape non leggibile.'); }
}

/* —— Lettura del Part Studio, riassunta per il pannello —— */
const ID = /^[0-9a-f]{24}$/;
const M_TO_MM = 1000;
const round = (n, d = 2) => (Number.isFinite(n) ? Math.round(n * 10 ** d) / 10 ** d : null);

// Nomi di documento ed elemento cambiano di rado: si chiedono una volta sola
const names = new Map();
// Ultima lettura di ogni Part Studio (ferma per 10 minuti, al massimo 20 pezzi in memoria)
const cache = new Map();
// Con OAuth ogni copia appartiene a chi l'ha letta: un altro non la riceve mai
const proprietario = () => sessioneCorrente()?.id || 'locale';
const MAX_CACHE = 50;
const CACHE_MS = 10 * 60 * 1000;
// Quando è stato riletto ogni pezzo: due «Ricontrolla» nello stesso secondo valgono uno
const ultimaLettura = new Map();
function cacheGet(key) {
  const e = cache.get(key);
  if (!e) return null;
  if (Date.now() - e.quando > CACHE_MS) { cache.delete(key); return null; }
  return e.valore;
}
function cacheSet(key, valore) {
  cache.delete(key);
  cache.set(key, { valore, quando: Date.now() });
  while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
}

async function readNames(did, wvm, wvmid, eid) {
  const key = `${proprietario()}|${did}/${eid}`;
  if (names.has(key)) return names.get(key);
  const [doc, elements] = await Promise.all([
    onshapeGet(`/documents/${did}`),
    onshapeGet(`/documents/d/${did}/${wvm}/${wvmid}/elements`, { elementId: eid }),
  ]);
  const value = { documento: doc.name, elemento: elements?.[0]?.name ?? null };
  if (names.size > 100) names.clear();
  names.set(key, value);
  return value;
}

async function readModel({ documentId: did, wvm, wvmId: wvmid, elementId: eid }) {
  const studio = `/partstudios/d/${did}/${wvm}/${wvmid}/e/${eid}`;
  const [nomi, parts, mass, box, features] = await Promise.allSettled([
    readNames(did, wvm, wvmid, eid),
    onshapeGet(`/parts/d/${did}/${wvm}/${wvmid}/e/${eid}`),
    onshapeGet(`${studio}/massproperties`, { massAsGroup: 'false' }),
    onshapeGet(`${studio}/boundingboxes`),
    onshapeGet(`${studio}/features`),
  ]);

  // Se fallisce tutto, il motivo è lo stesso (chiavi, permessi, documento): lo si riporta
  const all = [nomi, parts, mass, box, features];
  if (all.every((r) => r.status === 'rejected')) throw all[0].reason;

  const bodies = mass.status === 'fulfilled' ? mass.value.bodies || {} : {};
  const parti = parts.status === 'fulfilled'
    ? parts.value.map((p) => {
      const b = bodies[p.partId] || {};
      return {
        nome: p.name,
        id: p.partId,
        tipo: p.bodyType,
        materiale: p.material?.displayName ?? null,
        volume_mm3: round(b.volume?.[0] * M_TO_MM ** 3, 1),
        area_mm2: round(b.periphery?.[0] * M_TO_MM ** 2, 1),
        massa_g: b.hasMass ? round(b.mass?.[0] * 1000, 2) : null,
      };
    })
    : [];

  let bbox = null;
  if (box.status === 'fulfilled') {
    const b = box.value;
    bbox = {
      x: round((b.highX - b.lowX) * M_TO_MM),
      y: round((b.highY - b.lowY) * M_TO_MM),
      z: round((b.highZ - b.lowZ) * M_TO_MM),
    };
  }

  let feature = [];
  if (features.status === 'fulfilled') {
    const states = features.value.featureStates || {};
    feature = (features.value.features || []).map((f) => {
      const m = f.message || f; // le versioni vecchie avvolgono i campi in «message»
      return {
        nome: m.name,
        tipo: m.featureType,
        soppressa: Boolean(m.suppressed),
        stato: states[m.featureId]?.featureStatus || 'OK',
      };
    });
  }

  const errori = Object.fromEntries(
    [['nomi', nomi], ['parti', parts], ['massa', mass], ['ingombro', box], ['feature', features]]
      .filter(([, r]) => r.status === 'rejected')
      .map(([k, r]) => [k, messaggioSicuro(r.reason)]),
  );

  return {
    ...(nomi.status === 'fulfilled' ? nomi.value : { documento: null, elemento: null }),
    ingombro_mm: bbox,
    parti,
    feature,
    errori,
    letto: new Date().toISOString(),
  };
}

/* —— Dati per l'analisi del pezzo (calcolata nel pannello da analisi.js) —— */
const FS_SCRIPT = fs.readFileSync(path.join(ROOT, 'featurescript', 'analisi.fs'), 'utf8')
  .split('\n').filter((l) => !l.trimStart().startsWith('//')).join('\n');
const mm = (v) => Math.round(v * 1e5) / 100; // metri → mm con due decimali

// Mesh delle facce: triangoli in mm e normale di ogni triangolo, per faccia
function compactFaces(tess) {
  return (tess.bodies || []).filter((b) => b.bodyType === 'SOLID').map((b) => ({
    id: b.id,
    nome: b.name,
    facce: (b.faces || []).map((f) => {
      const p = [];
      const n = [];
      (f.facets || []).forEach((t) => {
        t.vertices.forEach((v) => p.push(mm(v.x), mm(v.y), mm(v.z)));
        const nn = t.normal || { x: 0, y: 0, z: 0 };
        n.push(Math.round(nn.x * 1e4) / 1e4, Math.round(nn.y * 1e4) / 1e4, Math.round(nn.z * 1e4) / 1e4);
      });
      return { id: f.id, p, n };
    }),
  }));
}

function compactEdges(tess) {
  const out = {};
  (tess.bodies || []).forEach((b) => (b.edges || []).forEach((e) => {
    out[e.id] = e.vertices.flatMap((v) => [mm(v.x), mm(v.y), mm(v.z)]);
  }));
  return out;
}

// Righe scritte da featurescript/analisi.fs
function parseMeasures(consoleText) {
  const spigoli = [];
  const facce = {};
  const nums = (s) => s.split(',').map(Number);
  for (const line of (consoleText || '').split('\n')) {
    const c = line.trim().split('|');
    if (c[0] === 'E') spigoli.push({ id: c[1], conv: c[2] || 'UNKNOWN', len: Number(c[3]), facce: c[4] ? c[4].split(',') : [] });
    if (c[0] === 'F') {
      facce[c[1]] = {
        tipo: c[2], area: Number(c[3]),
        ...(c[2] === 'CYLINDER' ? { r: Number(c[4]), cil: c[5], asse: nums(c[6]), origine: nums(c[7]) } : {}),
      };
    }
  }
  return { spigoli, facce };
}

// Versione corrente del documento: cambia a ogni modifica in Onshape. Costa una chiamata
// e dice se serve rileggere tutto. null se Onshape non la dà.
async function readMicroversion({ documentId: did, wvm, wvmId: wvmid }) {
  try {
    const r = await onshapeGet(`/documents/d/${did}/${wvm}/${wvmid}/currentmicroversion`);
    return typeof r?.microversion === 'string' ? r.microversion : null;
  } catch { return null; }
}

async function readAnalysis(q, microversione = undefined) {
  const { documentId: did, wvm, wvmId: wvmid, elementId: eid } = q;
  const studio = `/partstudios/d/${did}/${wvm}/${wvmid}/e/${eid}`;
  // Prima la versione, poi i dati: se il pezzo cambia durante la lettura, il controllo
  // successivo vede una versione diversa e rilegge.
  const mv = microversione !== undefined ? microversione : await readMicroversion(q);
  const [model, faces, edges, script] = await Promise.allSettled([
    readModel(q),
    onshapeGet(`${studio}/tessellatedfaces`, { outputFaceNormals: 'true', outputVertexNormals: 'false', chordTolerance: '0.0001', angleTolerance: '0.2' }),
    onshapeGet(`${studio}/tessellatededges`, { chordTolerance: '0.0001', angleTolerance: '0.2' }),
    onshapeGet(`${studio}/featurescript`, {}, { script: FS_SCRIPT }),
  ]);
  if (model.status === 'rejected') throw model.reason;
  const errori = { ...model.value.errori };
  if (faces.status === 'rejected') errori.mesh = messaggioSicuro(faces.reason);
  if (edges.status === 'rejected') errori.spigoli = messaggioSicuro(edges.reason);
  if (script.status === 'rejected') errori.misure = messaggioSicuro(script.reason);
  const notices = script.status === 'fulfilled' ? (script.value.notices || []).filter((n) => n.type !== 'INFO') : [];
  if (notices.length) errori.misure = 'Lo script di misura ha dato un errore su questo Part Studio: alcune verifiche mancano.';
  return {
    ...model.value,
    errori,
    microversione: mv,
    geometria: faces.status === 'fulfilled' ? compactFaces(faces.value) : [],
    linee: edges.status === 'fulfilled' ? compactEdges(edges.value) : {},
    misure: script.status === 'fulfilled' ? parseMeasures(script.value.console) : { spigoli: [], facce: {} },
  };
}

/* —— Modifiche al modello: solo quando la persona applica una strategia ——
   CoForma aggiunge in fondo alla Feature list delle normali feature «Move face»
   (offset delle facce indicate). Se Onshape segna una feature in errore, la toglie
   subito. Le feature si possono annullare da CoForma o cancellare in Onshape. */
const FACE_ID = /^[A-Za-z0-9]{1,24}$/;
const FEATURE_ID = /^[A-Za-z0-9_]{1,64}$/;
const nomeSicuro = (t) => String(t || 'CoForma').replace(/[^\p{L}\p{N} ·,.()×-]/gu, '').slice(0, 60) || 'CoForma';

function moveFace({ nome, facce, mm: dist }) {
  return {
    btType: 'BTFeatureDefinitionCall-1406',
    feature: {
      btType: 'BTMFeature-134',
      featureType: 'moveFace',
      name: nomeSicuro(nome),
      parameters: [
        { btType: 'BTMParameterQueryList-148', parameterId: 'moveFaces', queries: [{ btType: 'BTMIndividualQuery-138', deterministicIds: facce }] },
        { btType: 'BTMParameterEnum-145', parameterId: 'moveFaceType', enumName: 'MoveFaceType', value: 'OFFSET' },
        { btType: 'BTMParameterQuantity-147', parameterId: 'offsetDistance', expression: `${dist} mm` },
        { btType: 'BTMParameterBoolean-144', parameterId: 'oppositeDirection', value: false },
      ],
    },
  };
}

async function applyChanges({ documentId: did, wvm, wvmId: wvmid, elementId: eid }, modifiche) {
  if (wvm !== 'w') throw new OnshapeError(409, 'Stai guardando una versione: CoForma può modificare solo un workspace.');
  const studio = `/partstudios/d/${did}/w/${wvmid}/e/${eid}`;
  const fatte = [];
  for (const m of modifiche) {
    try {
      const r = await onshapeGet(`${studio}/features`, {}, moveFace(m));
      const fid = r.feature?.featureId;
      const stato = r.featureState?.featureStatus || 'OK';
      if (fid && stato !== 'OK') {
        // Onshape non ha accettato la modifica su questo pezzo: la si toglie subito
        await onshapeGet(`${studio}/features/featureid/${encodeURIComponent(fid)}`, {}, undefined, 'DELETE').catch(() => {});
        fatte.push({ nome: m.nome, ok: false, motivo: `Onshape ha segnato la feature come ${stato === 'ERROR' ? 'errore' : 'avviso'}: CoForma l'ha tolta.` });
      } else {
        fatte.push({ nome: m.nome, ok: Boolean(fid), featureId: fid || null, motivo: fid ? null : 'Onshape non ha restituito la feature.' });
      }
    } catch (e) {
      fatte.push({ nome: m.nome, ok: false, motivo: messaggioSicuro(e), status: e.status || 500 });
      // Senza permesso di scrittura è inutile provare le altre
      if (e.status === 401 || e.status === 403) break;
    }
  }
  return fatte;
}

async function undoChanges({ documentId: did, wvm, wvmId: wvmid, elementId: eid }, featureIds) {
  if (wvm !== 'w') throw new OnshapeError(409, 'Stai guardando una versione: CoForma può modificare solo un workspace.');
  const studio = `/partstudios/d/${did}/w/${wvmid}/e/${eid}`;
  const esiti = [];
  for (const fid of featureIds) {
    try {
      await onshapeGet(`${studio}/features/featureid/${encodeURIComponent(fid)}`, {}, undefined, 'DELETE');
      esiti.push({ featureId: fid, ok: true });
    } catch (e) {
      esiti.push({ featureId: fid, ok: false, motivo: messaggioSicuro(e) });
    }
  }
  return esiti;
}

// Dopo una modifica la copia letta non vale più
function dimenticaPezzo(q) {
  for (const k of [...cache.keys()]) if (k.endsWith(`/${q.documentId}/${q.wvm}/${q.wvmId}/${q.elementId}`)) cache.delete(k);
  for (const k of [...ultimaLettura.keys()]) if (k.endsWith(`/${q.documentId}/${q.wvm}/${q.wvmId}/${q.elementId}`)) ultimaLettura.delete(k);
}

function leggiCorpo(req, limite = 32 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const parti = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limite) { reject(new OnshapeError(413, 'Richiesta troppo grande.')); req.destroy(); return; }
      parti.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(parti).toString('utf8') || '{}')); } catch { reject(new OnshapeError(400, 'Richiesta non leggibile.')); }
    });
    req.on('error', () => reject(new OnshapeError(400, 'Richiesta interrotta.')));
  });
}

function pezzoValido(q) {
  return [q.documentId, q.wvmId, q.elementId].every((v) => ID.test(v || '')) && ['w', 'v', 'm'].includes(q.wvm);
}

async function handleWrite(req, res, url) {
  if (!(req.headers['content-type'] || '').startsWith('application/json')) return sendJson(res, 415, { errore: 'Serve una richiesta JSON.' });
  let body;
  try { body = await leggiCorpo(req); } catch (e) { return sendJson(res, e.status || 400, { errore: e.message }); }
  const q = body.pezzo || {};
  if (!pezzoValido(q)) return sendJson(res, 400, { errore: 'Servono documentId, wvm, wvmId ed elementId validi.' });
  try {
    if (url.pathname === '/api/applica') {
      const mods = Array.isArray(body.modifiche) ? body.modifiche : [];
      const valide = mods.length && mods.length <= 10 && mods.every((m) => Array.isArray(m.facce) && m.facce.length && m.facce.length <= 40
        && m.facce.every((f) => FACE_ID.test(f)) && Number.isFinite(m.mm) && m.mm > 0 && m.mm <= 3);
      if (!valide) return sendJson(res, 400, { errore: 'Modifiche non valide.' });
      const fatte = await applyChanges(q, mods.map((m) => ({ nome: m.nome, facce: m.facce, mm: Math.round(m.mm * 1000) / 1000 })));
      dimenticaPezzo(q);
      return sendJson(res, 200, { fatte, chiamate: chiamate() });
    }
    const ids = Array.isArray(body.featureIds) ? body.featureIds : [];
    if (!ids.length || ids.length > 10 || !ids.every((f) => FEATURE_ID.test(f))) return sendJson(res, 400, { errore: 'Feature non valide.' });
    const esiti = await undoChanges(q, ids);
    dimenticaPezzo(q);
    return sendJson(res, 200, { esiti, chiamate: chiamate() });
  } catch (e) {
    const noto = e instanceof OnshapeError;
    return sendJson(res, noto ? e.status : 500, { errore: noto ? e.message : 'Errore imprevisto del server.', chiamate: chiamate() });
  }
}

/* —— Server HTTP —— */
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.stl': 'model/stl',
};

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(body));
}

async function handleApi(req, res, url) {
  if (url.pathname === '/api/stato') {
    if (!configured) return sendJson(res, 200, { chiavi: false, chiamate: chiamate() });
    try {
      const me = await onshapeGet('/users/sessioninfo');
      return sendJson(res, 200, { chiavi: true, utente: me.name, chiamate: chiamate() });
    } catch (e) {
      return sendJson(res, 200, { chiavi: true, errore: messaggioSicuro(e), chiamate: chiamate() });
    }
  }

  // Lingua scelta in Onshape: il pannello la chiede solo se non la trova nell'indirizzo
  if (url.pathname === '/api/lingua') {
    try {
      const impostazioni = await onshapeGet('/users/settings');
      return sendJson(res, 200, { lingua: typeof impostazioni.locale === 'string' ? impostazioni.locale : null, chiamate: chiamate() });
    } catch (e) {
      return sendJson(res, 200, { lingua: null, errore: messaggioSicuro(e), chiamate: chiamate() });
    }
  }

  if (url.pathname === '/api/modello' || url.pathname === '/api/analisi') {
    const full = url.pathname === '/api/analisi';
    const q = Object.fromEntries(url.searchParams);
    if (![q.documentId, q.wvmId, q.elementId].every((v) => ID.test(v || '')) || !['w', 'v', 'm'].includes(q.wvm)) {
      return sendJson(res, 400, { errore: 'Servono documentId, wvm (w, v o m), wvmId ed elementId validi.' });
    }
    const key = `${proprietario()}|${full ? 'A' : 'M'}/${q.documentId}/${q.wvm}/${q.wvmId}/${q.elementId}`;
    const copia = cacheGet(key);
    const controllato = new Date().toISOString();
    if (!q.rileggi && copia) return sendJson(res, 200, { ...copia, dalla_cache: true, chiamate: chiamate() });
    try {
      // «Ricontrolla»: ogni clic chiede davvero a Onshape. Due clic nello stesso secondo
      // ricevono la stessa risposta (doppio clic, non un nuovo controllo).
      let mv;
      if (q.rileggi && copia) {
        if (Date.now() - (ultimaLettura.get(key) || 0) < 1500) return sendJson(res, 200, { ...copia, dalla_cache: true, controllato: copia.controllato, chiamate: chiamate() });
        mv = full ? await readMicroversion(q) : null;
        if (mv && copia.microversione === mv) {
          ultimaLettura.set(key, Date.now());
          copia.controllato = controllato;
          return sendJson(res, 200, { ...copia, dalla_cache: true, invariato: true, controllato, chiamate: chiamate() });
        }
      }
      ultimaLettura.set(key, Date.now());
      const model = full ? await readAnalysis(q, mv) : await readModel(q);
      model.controllato = controllato;
      cacheSet(key, model);
      return sendJson(res, 200, { ...model, dalla_cache: false, invariato: false, controllato, chiamate: chiamate() });
    } catch (e) {
      const noto = e instanceof OnshapeError;
      return sendJson(res, noto ? e.status : 500, { errore: noto ? e.message : 'Errore imprevisto del server.', chiamate: chiamate() });
    }
  }

  return sendJson(res, 404, { errore: 'API sconosciuta.' });
}

function serveFile(res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname === '/' ? '/index.html' : pathname); } catch { res.writeHead(400).end(); return; }
  const file = path.resolve(ROOT, `.${rel}`);
  const tipo = TYPES[path.extname(file)];
  // Solo file dentro la cartella, di un tipo previsto, mai file nascosti (.env) né il server stesso
  const inside = file.startsWith(ROOT + path.sep);
  const hidden = rel.split('/').some((part) => part.startsWith('.'));
  if (!inside || hidden || !tipo || path.basename(file) === 'server.js') {
    res.writeHead(404).end();
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end(); return; }
    const intestazioni = { 'Content-Type': tipo, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' };
    // Il pannello si mostra solo dentro Onshape (o da sé): nessun altro sito può incorniciarlo
    if (path.extname(file) === '.html') intestazioni['Content-Security-Policy'] = "frame-ancestors 'self' https://*.onshape.com";
    res.writeHead(200, intestazioni);
    res.end(data);
  });
}

/* —— Pagine e cookie dell'accesso con Onshape —— */
const escapeHtml = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Le pagine dell'accesso seguono la lingua di Onshape («locale» nell'indirizzo), poi quella del browser.
// I messaggi delle API restano in italiano: li traduce il pannello.
function linguaPagina(req, url, ritorno = '') {
  const locale = url.searchParams.get('locale') || new URLSearchParams(String(ritorno).split('?')[1] || '').get('locale');
  return /^\s*it\b/i.test((locale || req.headers['accept-language'] || '').replace('_', '-')) ? 'it' : 'en';
}

function paginaMessaggio(res, status, titolo, testo) {
  const t = (x) => escapeHtml(res.lingua === 'en' ? LINGUA_EN[x] || x : x);
  res.writeHead(status, {
    'Content-Type': TYPES['.html'], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'self' https://*.onshape.com",
  });
  res.end(`<!DOCTYPE html><html lang="${res.lingua || 'it'}"><head><meta charset="utf-8"><title>CoForma</title>
<style>body{font:15px/1.5 system-ui,sans-serif;color:#1d2b45;margin:0;padding:28px 22px}h1{font-size:17px;margin:0 0 10px}p{margin:0 0 10px}</style>
</head><body><h1>${t(titolo)}</h1>${testo.map((p) => `<p>${t(p)}</p>`).join('')}</body></html>`);
}

// Il pannello vive in un iframe dentro Onshape: il cookie deve valere anche lì
// (SameSite=None; Secure), separato per sito (Partitioned) e invisibile al codice (HttpOnly).
// Chrome e Brave accettano Secure anche su http://localhost.
const cookie = (nome, valore, secondi) => `${nome}=${valore}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${secondi}`;

function leggiCookie(req, nome) {
  for (const parte of (req.headers.cookie || '').split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === nome) return v.join('=');
  }
  return '';
}

function sessioneDa(req) {
  if (!OAUTH) return null;
  const s = sessioni.get(leggiCookie(req, COOKIE_SESSIONE));
  if (!s) return null;
  if (Date.now() - s.creata > SESSIONE_MS) { sessioni.delete(s.id); return null; }
  return s;
}

// Si torna solo al pannello, mai a un altro sito
const ritornoValido = (r) => (/^\/(index\.html)?(\?[^\\]*)?$/.test(r || '') ? r : '/');

function vaiAlLogin(res, ritorno) {
  const stato = nuovoId();
  const ora = Date.now();
  for (const [k, v] of accessi) if (ora - v.quando > 10 * 60 * 1000 || accessi.size > 5000) accessi.delete(k);
  accessi.set(stato, { ritorno: ritornoValido(ritorno), quando: ora });
  const q = new URLSearchParams({ response_type: 'code', client_id: CLIENT_ID, redirect_uri: REDIRECT_URI, state: stato });
  res.writeHead(302, { Location: `${OAUTH_URL}/oauth/authorize?${q}`, 'Set-Cookie': cookie(COOKIE_ACCESSO, stato, 600), 'Cache-Control': 'no-store' });
  res.end();
}

async function handleOAuth(req, res, url) {
  if (!OAUTH) return paginaMessaggio(res, 404, 'Accesso non disponibile', ['Questo server di CoForma non ha l\'accesso con Onshape configurato.']);

  if (url.pathname === '/oauth/signin') return vaiAlLogin(res, url.searchParams.get('ritorno'));

  if (url.pathname === '/oauth/esci') {
    sessioni.delete(leggiCookie(req, COOKIE_SESSIONE));
    res.setHeader('Set-Cookie', cookie(COOKIE_SESSIONE, '', 0));
    return paginaMessaggio(res, 200, 'Sei uscito da CoForma', ['Riaprendo il pannello in Onshape rientri con il tuo account.']);
  }

  if (url.pathname === '/oauth/redirect') {
    const stato = url.searchParams.get('state') || '';
    const atteso = accessi.get(stato);
    if (atteso) res.lingua = linguaPagina(req, url, atteso.ritorno);
    accessi.delete(stato);
    if (url.searchParams.get('error')) {
      return paginaMessaggio(res, 403, 'Accesso annullato', ['Senza il permesso di Onshape, CoForma non può leggere il tuo pezzo.', 'Chiudi e riapri il pannello per riprovare.']);
    }
    if (!atteso || Date.now() - atteso.quando > 10 * 60 * 1000) {
      return paginaMessaggio(res, 400, 'Accesso non riuscito', ['La richiesta di accesso è scaduta o non è valida. Chiudi e riapri il pannello di CoForma.']);
    }
    if (leggiCookie(req, COOKIE_ACCESSO) !== stato) {
      return paginaMessaggio(res, 400, 'Il browser blocca i cookie di CoForma', [
        'Dentro Onshape, CoForma ha bisogno di un cookie per ricordare il tuo accesso.',
        'In Brave: clicca sull\'icona del leone nella barra degli indirizzi e abbassa gli Shields per cad.onshape.com. In Chrome: Impostazioni → Privacy → Cookie di terze parti → consenti per cad.onshape.com.',
        'Poi chiudi e riapri il pannello.',
      ]);
    }
    let token;
    try {
      token = await richiestaToken({ grant_type: 'authorization_code', code: url.searchParams.get('code') || '', redirect_uri: REDIRECT_URI });
    } catch {
      return paginaMessaggio(res, 502, 'Accesso non riuscito', ['Onshape non ha confermato l\'accesso. Chiudi e riapri il pannello di CoForma.']);
    }
    const id = nuovoId();
    const s = { id, chiamate: 0, creata: Date.now() };
    salvaToken(s, token);
    sessioni.set(id, s);
    while (sessioni.size > MAX_SESSIONI) sessioni.delete(sessioni.keys().next().value);
    // Il segno «coforma_login» evita un giro infinito se il cookie non si salva
    const dest = new URL(atteso.ritorno, PUBLIC_URL);
    if (dest.searchParams.has('documentId')) dest.searchParams.set('coforma_login', String(Date.now()));
    res.writeHead(302, {
      Location: `${dest.pathname}${dest.search}`,
      'Set-Cookie': [cookie(COOKIE_SESSIONE, id, SESSIONE_MS / 1000), cookie(COOKIE_ACCESSO, '', 0)],
      'Cache-Control': 'no-store',
    });
    return res.end();
  }

  return paginaMessaggio(res, 404, 'Pagina non trovata', ['Questo indirizzo non esiste.']);
}

const PUBLIC_HOST = new URL(PUBLIC_URL).host;
const LOCAL_HOSTS = [`localhost:${PORT}`, `127.0.0.1:${PORT}`, `[::1]:${PORT}`];
const ALLOWED_HOSTS = new Set([...LOCAL_HOSTS, PUBLIC_HOST]);
const ALLOWED_ORIGINS = new Set([...LOCAL_HOSTS.map((h) => `http://${h}`), new URL(PUBLIC_URL).origin]);

async function handler(req, res) {
  const url0 = req.url || '/';
  // Controllo di Render (o di chiunque): il server risponde
  if (url0 === '/salute') { res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok'); return; }
  // Solo richieste indirizzate davvero a questo server
  if (!ALLOWED_HOSTS.has(req.headers.host)) { res.writeHead(421).end(); return; }
  const url = new URL(url0, `http://${req.headers.host}`);
  if (ONLINE) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  res.lingua = linguaPagina(req, url);
  if (url.pathname.startsWith('/oauth/')) {
    if (req.method !== 'GET') { res.writeHead(405).end(); return; }
    return handleOAuth(req, res, url);
  }
  const sessione = sessioneDa(req);
  // Pannello aperto da Onshape senza accesso: prima si entra con il proprio account
  if (OAUTH && !sessione && ['/', '/index.html'].includes(url.pathname) && url.searchParams.has('documentId')) {
    const appena = Date.now() - Number(url.searchParams.get('coforma_login') || 0) < 2 * 60 * 1000;
    if (appena) {
      return paginaMessaggio(res, 400, 'Il browser blocca i cookie di CoForma', [
        'L\'accesso con Onshape è riuscito, ma il browser non ha salvato il cookie che lo ricorda.',
        'In Brave: clicca sull\'icona del leone e abbassa gli Shields per cad.onshape.com. In Chrome: consenti i cookie di terze parti per cad.onshape.com.',
        'Poi chiudi e riapri il pannello.',
      ]);
    }
    url.searchParams.delete('coforma_login');
    return vaiAlLogin(res, `${url.pathname}${url.search}`);
  }
  if (url.pathname.startsWith('/api/')) {
    // Le API si usano solo dal pannello (stessa origine) o dall'estensione del browser
    const origin = req.headers.origin;
    const daEstensione = Boolean(EXTENSION_ID) && origin === `chrome-extension://${EXTENSION_ID}`;
    const scrittura = ['/api/applica', '/api/annulla'].includes(url.pathname);
    // Le scritture vogliono POST e un'origine dichiarata (il pannello o l'estensione)
    const ok = scrittura
      ? req.method === 'POST' && Boolean(origin) && (ALLOWED_ORIGINS.has(origin) || daEstensione)
      : req.method === 'GET' && (!origin || ALLOWED_ORIGINS.has(origin) || daEstensione);
    if (daEstensione && req.method === 'OPTIONS' && scrittura) {
      res.writeHead(204, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' });
      res.end();
      return;
    }
    if (!ok) {
      const estranea = origin?.startsWith('chrome-extension://') && !EXTENSION_ID;
      return sendJson(res, 403, { errore: estranea ? 'Per l\'estensione del browser imposta COFORMA_EXTENSION_ID in .env.' : 'Richiesta non ammessa.' });
    }
    res.setHeader('Vary', 'Origin');
    if (daEstensione) res.setHeader('Access-Control-Allow-Origin', origin);
    // Ogni chiamata a Onshape di questa richiesta usa l'accesso di chi la fa
    return contesto.run({ sessione }, () => (scrittura ? handleWrite(req, res, url) : handleApi(req, res, url)));
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
  serveFile(res, url.pathname);
}

function gestisci(req, res) {
  handler(req, res).catch((e) => {
    console.error('Errore:', e && e.message);
    if (!res.headersSent) sendJson(res, 500, { errore: 'Errore imprevisto del server.' });
    else res.end();
  });
}

// In locale ascolta solo su questo computer (IPv4 e IPv6); online (Render) sulla rete
for (const host of ONLINE ? ['0.0.0.0'] : ['127.0.0.1', '::1']) {
  http.createServer(gestisci)
    .on('error', (e) => { if (host !== '::1' || e.code !== 'EADDRNOTAVAIL') { console.error(e.message); process.exit(1); } })
    .listen(PORT, host);
}

console.log(`CoForma su ${ONLINE ? PUBLIC_URL : `http://localhost:${PORT}`}`);
if (OAUTH) console.log(`API Onshape: accesso OAuth, ognuno con il proprio account (ritorno su ${REDIRECT_URI}).`);
else if (CHIAVI) console.log(`API Onshape: chiavi caricate da .env (${ONSHAPE_URL}, API ${API_VERSION}).`);
else if (ONLINE) console.log('API Onshape: OAuth non configurato. Imposta ONSHAPE_CLIENT_ID e ONSHAPE_CLIENT_SECRET su Render. Intanto il pannello funziona solo in anteprima.');
else console.log('API Onshape: chiavi mancanti. Copia .env.example in .env e incolla le chiavi, poi riavvia.');
