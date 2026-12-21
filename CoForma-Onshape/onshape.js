// Collegamento con Onshape. CoForma può girare in tre modi:
// - app registrata: Onshape apre CoForma in un iframe e aggiunge al link i parametri
//   del documento; il pannello parla con Onshape tramite postMessage (linked);
// - estensione del browser: CoForma è mostrato sopra la pagina di Onshape da
//   estensione/content.js; conosce il documento aperto ma non può parlare con il
//   modello (hosted);
// - anteprima: pagina aperta da sola nel browser.

const Onshape = (() => {
  const params = new URLSearchParams(location.search);

  // Origine della pagina di Onshape che contiene l'iframe (ancestorOrigins in Chrome
  // e Brave, altrimenti il referrer). Se non si sa, si assume cad.onshape.com.
  function referrerOrigin() {
    const candidates = [location.ancestorOrigins?.[0], document.referrer];
    for (const c of candidates) {
      try {
        const o = new URL(c).origin;
        if (/(^|\.)onshape\.com$/.test(new URL(o).hostname)) return o;
      } catch { /* non è un indirizzo */ }
    }
    return window.parent !== window && params.get('documentId') ? 'https://cad.onshape.com' : null;
  }

  const ctx = {
    documentId: params.get('documentId'),
    // L'Action URL usa {$workspaceOrVersion} e {$workspaceOrVersionId}
    wvm: params.get('wvm') || 'w',
    workspaceId: params.get('wvmId') || params.get('workspaceId'),
    elementId: params.get('elementId'),
    // Gli iframe delle estensioni non ricevono «server»: si ricava da chi apre il pannello
    server: params.get('server') || referrerOrigin(),
    userId: params.get('userId'),
    locale: params.get('locale'),
  };

  const hosted = params.get('host') === 'extension' && window.parent !== window;
  const hostOrigin = hosted ? params.get('origin') : null;
  const linked = !hosted && window.parent !== window && !!ctx.documentId && !!ctx.server;
  const origin = (() => {
    try { return new URL(ctx.server).origin; } catch { return null; }
  })();

  const log = [];
  const listeners = new Set();
  const pending = new Map();
  let nextId = 1;

  function record(direction, data) {
    log.unshift({ direction, data, time: new Date() });
    if (log.length > 60) log.pop();
    listeners.forEach((fn) => fn({ direction, data }));
  }

  // Messaggi per estensione/content.js (solo in modalità estensione)
  function toHost(type, data = {}) {
    if (!hosted || !hostOrigin) return;
    window.parent.postMessage({ coforma: type, ...data }, hostOrigin);
  }

  // Ogni messaggio deve contenere documentId, workspaceId ed elementId.
  function send(messageName, extra = {}) {
    const msg = {
      documentId: ctx.documentId,
      workspaceId: ctx.workspaceId,
      elementId: ctx.elementId,
      messageName,
      ...extra,
    };
    record('out', msg);
    if (linked) window.parent.postMessage(msg, origin || '*');
    // Senza app registrata il fumetto lo disegna l'estensione sopra Onshape
    else if (hosted && messageName === 'showMessageBubble') toHost('bubble', { message: extra.message });
  }

  // Messaggio con risposta (es. requestSelection): risolve quando Onshape risponde
  // con lo stesso messageId. Fuori dall'app registrata risolve subito con null.
  function request(messageName, extra = {}) {
    if (!linked) {
      send(messageName, extra);
      return Promise.resolve(null);
    }
    const messageId = `coforma-${nextId++}`;
    return new Promise((resolve) => {
      // Se Onshape non risponde, la richiesta si chiude da sola dopo 30 secondi
      const timer = setTimeout(() => { pending.delete(messageId); resolve(null); }, 30000);
      pending.set(messageId, (data) => { clearTimeout(timer); resolve(data); });
      send(messageName, { messageId, ...extra });
    });
  }

  // Evidenzia nel Part Studio facce e spigoli (ID deterministici delle API REST).
  // Onshape non lascia alle app muovere la vista: l'evidenziazione è il massimo
  // che si può fare dentro Onshape. Solo con l'app registrata.
  function highlight({ facce = [], spigoli = [] } = {}) {
    const selections = [
      ...facce.map((id) => ({ selectionType: 'ENTITY', selectionId: id, entityType: 'FACE' })),
      ...spigoli.map((id) => ({ selectionType: 'ENTITY', selectionId: id, entityType: 'EDGE' })),
    ].slice(0, 80);
    if (!linked || !selections.length) return false;
    send('requestSelectionHighlight', { messageId: `coforma-${nextId++}`, selections });
    return true;
  }

  window.addEventListener('message', (e) => {
    const data = e.data || {};

    // Estensione: la pagina di Onshape comunica il documento aperto
    if (hosted) {
      if (e.source !== window.parent || e.origin !== hostOrigin) return;
      if (data.coforma === 'context') {
        Object.assign(ctx, data.ctx);
        record('in', data);
      }
      return;
    }

    if (!linked || e.origin !== origin) return;
    record('in', data);
    if (data.messageId && pending.has(data.messageId)) {
      pending.get(data.messageId)(data);
      pending.delete(data.messageId);
    }
  });

  /* —— API REST, tramite server.js (le chiavi stanno lì, mai nel browser) —— */
  // Dal server (locale o online) si usa la stessa origine; dall'estensione si chiama localhost
  const API_BASE = location.protocol.startsWith('http') ? '' : 'http://localhost:8000';
  // Messaggio quando il server non risponde: in locale va acceso, online si sta svegliando
  const SPENTO = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || Boolean(API_BASE)
    ? T('Server locale spento: avvia «node server.js» nella cartella di CoForma.')
    : T('Il server di CoForma non risponde: forse si sta riavviando. Riprova tra un minuto.');
  const api = { stato: null, modello: null, analisi: null, errore: null, chiamate: 0 };

  async function getJson(path) {
    let res;
    try {
      res = await fetch(`${API_BASE}${path}`, { cache: 'no-store' });
    } catch {
      throw new Error(SPENTO);
    }
    let body = {};
    try { body = await res.json(); } catch { /* risposta non JSON: es. python http.server */ }
    if (typeof body.chiamate === 'number') api.chiamate = body.chiamate;
    if (res.status === 404 && !body.errore) throw new Error(T('Le API non rispondono: avvia CoForma con «node server.js», non con python.'));
    if (!res.ok) throw new Error(Lingua.messaggio(body.errore) || T`Errore ${res.status}`);
    return body;
  }

  // Scritture sul modello (solo /api/applica e /api/annulla): JSON in POST.
  // L'errore porta lo status: 0 = server spento, 403 = permesso o origine non ammessa.
  async function scrivi(path, body = {}) {
    const { documentId, wvm, workspaceId, elementId } = ctx;
    if (!documentId || !workspaceId || !elementId) throw Object.assign(new Error(T('Nessun documento Onshape aperto.')), { status: 0 });
    let res;
    try {
      res = await fetch(`${API_BASE}${path}`, {
        method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, pezzo: { documentId, wvm, wvmId: workspaceId, elementId } }),
      });
    } catch {
      throw Object.assign(new Error(SPENTO), { status: 0 });
    }
    let out = {};
    try { out = await res.json(); } catch { /* risposta non JSON */ }
    if (typeof out.chiamate === 'number') api.chiamate = out.chiamate;
    if (!res.ok) throw Object.assign(new Error(Lingua.messaggio(out.errore) || (res.status === 501 || res.status === 405 ? T('Per modificare il modello avvia CoForma con «node server.js», non con python.') : T`Errore ${res.status}`)), { status: res.status });
    return out;
  }

  // Legge il Part Studio aperto. rileggi=true ignora la copia già letta dal server.
  async function readModel({ rileggi = false, percorso = '/api/modello' } = {}) {
    const { documentId, wvm, workspaceId, elementId } = ctx;
    if (!documentId || !workspaceId || !elementId) {
      api.errore = T('Nessun documento Onshape: il pannello è in anteprima.');
      return null;
    }
    const q = new URLSearchParams({ documentId, wvm, wvmId: workspaceId, elementId });
    if (rileggi) q.set('rileggi', '1');
    try {
      const body = await getJson(`${percorso}?${q}`);
      api.modello = body;
      api.analisi = percorso === '/api/analisi' ? body : null;
      api.errore = null;
    } catch (e) {
      api.errore = e.message;
    }
    return api.modello;
  }

  // Modello più analisi: geometria, spigoli e misure per la diagnosi e la mappa
  function readAnalysis(opts = {}) {
    return readModel({ ...opts, percorso: '/api/analisi' });
  }

  async function readStatus() {
    try { api.stato = await getJson('/api/stato'); } catch (e) { api.stato = { errore: e.message }; }
    return api.stato;
  }

  // Lingua dell'account Onshape: serve solo se non è arrivata nell'indirizzo («locale»)
  const readLingua = async () => (await getJson('/api/lingua')).lingua;

  return {
    ctx,
    api,
    readLingua,
    readModel,
    readAnalysis,
    readStatus,
    scrivi,
    linked,
    hosted,
    log,
    send,
    request,
    highlight,
    toHost,
    onMessage: (fn) => listeners.add(fn),
    // Fumetto dentro Onshape (in anteprima finisce solo nel log)
    bubble: (message) => send('showMessageBubble', { message }),
    // Onshape non manda nulla finché l'app non invia applicationInit
    init: () => (hosted ? toHost('ready', { lingua: Lingua.codice }) : send('applicationInit')),
  };
})();
