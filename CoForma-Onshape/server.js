// CoForma · server locale.
// 1. Serve il pannello (al posto di `python3 -m http.server 8000`).
// 2. Legge il Part Studio aperto con le API REST di Onshape, usando le chiavi API
//    scritte in .env. Le chiavi restano qui: il browser riceve solo i dati del pezzo.
//
// Avvio:  node server.js        (Node 18 o più recente, nessuna dipendenza)

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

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
const configured = Boolean(ACCESS && SECRET);
const EXTENSION_ID = (process.env.COFORMA_EXTENSION_ID || '').trim(); // ID dell'estensione del browser, se la usi
if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
  console.warn('ATTENZIONE: NODE_TLS_REJECT_UNAUTHORIZED=0 disattiva il controllo dei certificati: le chiavi Onshape potrebbero essere intercettate. Togli questa variabile dal terminale.');
}

/* —— Chiamate a Onshape —— */
let calls = 0; // chiamate fatte da quando il server è acceso (il piano Student ne ha un numero limitato)

class OnshapeError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
// Al pannello arrivano solo i messaggi nostri, mai dettagli interni di Node
const messaggioSicuro = (e) => (e instanceof OnshapeError ? e.message : 'Dato non disponibile.');

function explain(status) {
  if (status === 401) return 'Onshape non accetta le chiavi: ricontrolla ONSHAPE_ACCESS_KEY e ONSHAPE_SECRET_KEY in .env.';
  if (status === 403) return 'Le chiavi non hanno il permesso per questo documento (per leggere serve «Application can read your documents», per applicare le strategie anche «Application can write to your documents»).';
  if (status === 404) return 'Onshape non trova il documento o l\'elemento: controlla gli ID.';
  if (status === 429) return 'Troppe chiamate: Onshape ha raggiunto il limite delle API. Riprova più tardi.';
  return `Onshape ha risposto con errore ${status}.`;
}

async function onshapeGet(apiPath, query = {}, body = undefined, method = undefined) {
  if (!configured) throw new OnshapeError(503, 'Chiavi API mancanti: copia .env.example in .env e incolla le tue chiavi.');
  const qs = new URLSearchParams(query).toString();
  const url = `${ONSHAPE_URL}/api/${API_VERSION}${apiPath}${qs ? `?${qs}` : ''}`;
  calls++;
  const res = await fetch(url, {
    method: method || (body ? 'POST' : 'GET'),
    headers: {
      // Autenticazione Basic con le chiavi API: quella indicata da Onshape per l'uso in locale
      Authorization: `Basic ${Buffer.from(`${ACCESS}:${SECRET}`).toString('base64')}`,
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
const MAX_CACHE = 20;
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
  const key = `${did}/${eid}`;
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
      return sendJson(res, 200, { fatte, chiamate: calls });
    }
    const ids = Array.isArray(body.featureIds) ? body.featureIds : [];
    if (!ids.length || ids.length > 10 || !ids.every((f) => FEATURE_ID.test(f))) return sendJson(res, 400, { errore: 'Feature non valide.' });
    const esiti = await undoChanges(q, ids);
    dimenticaPezzo(q);
    return sendJson(res, 200, { esiti, chiamate: calls });
  } catch (e) {
    const noto = e instanceof OnshapeError;
    return sendJson(res, noto ? e.status : 500, { errore: noto ? e.message : 'Errore imprevisto del server.', chiamate: calls });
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
    if (!configured) return sendJson(res, 200, { chiavi: false, chiamate: calls });
    try {
      const me = await onshapeGet('/users/sessioninfo');
      return sendJson(res, 200, { chiavi: true, utente: me.name, chiamate: calls });
    } catch (e) {
      return sendJson(res, 200, { chiavi: true, errore: messaggioSicuro(e), chiamate: calls });
    }
  }

  if (url.pathname === '/api/modello' || url.pathname === '/api/analisi') {
    const full = url.pathname === '/api/analisi';
    const q = Object.fromEntries(url.searchParams);
    if (![q.documentId, q.wvmId, q.elementId].every((v) => ID.test(v || '')) || !['w', 'v', 'm'].includes(q.wvm)) {
      return sendJson(res, 400, { errore: 'Servono documentId, wvm (w, v o m), wvmId ed elementId validi.' });
    }
    const key = `${full ? 'A' : 'M'}/${q.documentId}/${q.wvm}/${q.wvmId}/${q.elementId}`;
    const copia = cacheGet(key);
    const controllato = new Date().toISOString();
    if (!q.rileggi && copia) return sendJson(res, 200, { ...copia, dalla_cache: true, chiamate: calls });
    try {
      // «Ricontrolla»: ogni clic chiede davvero a Onshape. Due clic nello stesso secondo
      // ricevono la stessa risposta (doppio clic, non un nuovo controllo).
      let mv;
      if (q.rileggi && copia) {
        if (Date.now() - (ultimaLettura.get(key) || 0) < 1500) return sendJson(res, 200, { ...copia, dalla_cache: true, controllato: copia.controllato, chiamate: calls });
        mv = full ? await readMicroversion(q) : null;
        if (mv && copia.microversione === mv) {
          ultimaLettura.set(key, Date.now());
          copia.controllato = controllato;
          return sendJson(res, 200, { ...copia, dalla_cache: true, invariato: true, controllato, chiamate: calls });
        }
      }
      ultimaLettura.set(key, Date.now());
      const model = full ? await readAnalysis(q, mv) : await readModel(q);
      model.controllato = controllato;
      cacheSet(key, model);
      return sendJson(res, 200, { ...model, dalla_cache: false, invariato: false, controllato, chiamate: calls });
    } catch (e) {
      const noto = e instanceof OnshapeError;
      return sendJson(res, noto ? e.status : 500, { errore: noto ? e.message : 'Errore imprevisto del server.', chiamate: calls });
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

const ALLOWED_HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`, `[::1]:${PORT}`]);
const ALLOWED_ORIGINS = new Set([...ALLOWED_HOSTS].map((h) => `http://${h}`));

async function handler(req, res) {
  // Solo richieste indirizzate davvero a questo computer
  if (!ALLOWED_HOSTS.has(req.headers.host)) { res.writeHead(421).end(); return; }
  const url = new URL(req.url, `http://${req.headers.host}`);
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
    return scrittura ? handleWrite(req, res, url) : handleApi(req, res, url);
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

// In ascolto solo su questo computer (IPv4 e IPv6), mai sulla rete
for (const host of ['127.0.0.1', '::1']) {
  http.createServer(gestisci)
    .on('error', (e) => { if (host === '127.0.0.1' || e.code !== 'EADDRNOTAVAIL') { console.error(e.message); process.exit(1); } })
    .listen(PORT, host);
}

console.log(`CoForma su http://localhost:${PORT}`);
console.log(configured
  ? `API Onshape: chiavi caricate da .env (${ONSHAPE_URL}, API ${API_VERSION}).`
  : 'API Onshape: chiavi mancanti. Copia .env.example in .env e incolla le chiavi, poi riavvia.');
