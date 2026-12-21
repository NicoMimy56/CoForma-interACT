// CoForma · estensione del browser (piano B, senza app registrata su Onshape).
// Mostra il pannello CoForma (index.html dell'estensione) in un riquadro sopra la
// pagina di Onshape: si sposta trascinando la barra, si ridimensiona dall'angolo in
// basso a sinistra, si chiude con × e si riapre con il pulsante CoForma o Alt+Shift+C.

(() => {
  if (window.top !== window || document.getElementById('coforma-host')) return;

  const PANEL_URL = chrome.runtime.getURL('index.html');
  const PANEL_ORIGIN = new URL(PANEL_URL).origin;
  const GRIP = 22; // altezza della barra di trascinamento
  const MIN_W = 320;
  const MIN_H = 260;

  const defaultGeo = () => {
    const top = 92;
    const right = 48;
    return { right, top, width: 380, height: Math.max(MIN_H, innerHeight - top - 48) };
  };

  let geo = defaultGeo();
  let open = true;
  let collapsedHeight = null; // altezza del pannello ridotto alla sola barra

  /* —— Documento aperto, letto dall'indirizzo di Onshape —— */
  function readContext() {
    const m = location.pathname.match(/^\/documents\/([^/]+)\/([wvm])\/([^/]+)\/e\/([^/?#]+)/);
    return m
      ? { documentId: m[1], wvm: m[2], workspaceId: m[3], elementId: m[4], server: location.origin }
      : { documentId: null, wvm: null, workspaceId: null, elementId: null, server: location.origin };
  }
  const onDocument = () => location.pathname.startsWith('/documents/');

  /* —— Struttura (Shadow DOM: lo stile di Onshape non la tocca) —— */
  const host = document.createElement('div');
  host.id = 'coforma-host';
  host.style.cssText = 'all: initial; position: fixed; inset: 0; pointer-events: none; z-index: 2147483000;';
  const root = host.attachShadow({ mode: 'closed' });

  root.innerHTML = `
    <style>
      :host { all: initial; }
      * { box-sizing: border-box; }
      .frame {
        position: fixed; display: flex; flex-direction: column;
        background: #f3f5f8; border: 1px solid #dce2ea; border-radius: 10px; overflow: hidden;
        box-shadow: 0 2px 6px rgba(15, 28, 46, .10), 0 18px 48px rgba(15, 28, 46, .18);
        pointer-events: auto;
      }
      .frame[hidden], .launcher[hidden] { display: none; }
      .grip {
        height: ${GRIP}px; flex: none; display: flex; align-items: center; gap: 8px; padding: 0 4px 0 10px;
        background: #0f1c2e; color: #c9d3df; cursor: grab; user-select: none;
        font: 500 10px/1 "IBM Plex Mono", ui-monospace, monospace; letter-spacing: .08em; text-transform: uppercase;
      }
      .grip:active { cursor: grabbing; }
      .grip .dots { opacity: .55; letter-spacing: 0; }
      .grip .label { flex: 1; }
      .grip button {
        all: unset; width: 18px; height: 18px; display: grid; place-items: center; border-radius: 4px;
        color: #c9d3df; font: 400 15px/1 system-ui, sans-serif; cursor: pointer;
      }
      .grip button:hover { background: rgba(255, 255, 255, .12); color: #fff; }
      .grip button:focus-visible, .launcher:focus-visible { outline: 2px solid #0a7f8c; outline-offset: 2px; }
      iframe { flex: 1; width: 100%; border: 0; display: block; background: #f3f5f8; }
      .resize {
        position: absolute; left: 0; bottom: 0; width: 16px; height: 16px; cursor: nesw-resize;
        background: linear-gradient(45deg, transparent 50%, rgba(15, 28, 46, .28) 50%, rgba(15, 28, 46, .28) 58%, transparent 58%, transparent 70%, rgba(15, 28, 46, .28) 70%, rgba(15, 28, 46, .28) 78%, transparent 78%);
        transform: scaleX(-1);
      }
      .frame.is-collapsed .resize { display: none; }
      .frame.is-dragging iframe { pointer-events: none; }
      .launcher {
        all: unset; position: fixed; right: 56px; bottom: 56px; pointer-events: auto; cursor: pointer;
        display: inline-flex; align-items: center; gap: 8px; padding: 7px 14px 7px 8px; border-radius: 999px;
        background: #fff; color: #0f1c2e; border: 1px solid #dce2ea;
        box-shadow: 0 2px 6px rgba(15, 28, 46, .10), 0 10px 28px rgba(15, 28, 46, .16);
        font: 600 13px/1 "IBM Plex Sans", system-ui, sans-serif;
      }
      .launcher:hover { border-color: #0a7f8c; }
      .launcher img { width: 22px; height: 22px; border-radius: 5px; }
      .bubble {
        position: fixed; left: 50%; bottom: 72px; transform: translate(-50%, 8px); max-width: min(520px, 80vw);
        padding: 10px 16px; border-radius: 8px; background: #0f1c2e; color: #fff;
        font: 500 13px/1.4 "IBM Plex Sans", system-ui, sans-serif;
        box-shadow: 0 10px 28px rgba(15, 28, 46, .25);
        opacity: 0; transition: opacity .18s ease, transform .18s ease; pointer-events: none;
      }
      .bubble.is-on { opacity: 1; transform: translate(-50%, 0); }
    </style>
    <div class="frame" role="complementary" aria-label="CoForma">
      <div class="grip" title="Trascina per spostare CoForma · doppio clic per rimetterlo a posto">
        <span class="dots" aria-hidden="true">⋮⋮</span>
        <span class="label">CoForma</span>
        <button type="button" class="close" title="Chiudi CoForma (Alt+Shift+C)" aria-label="Chiudi CoForma">×</button>
      </div>
      <iframe title="CoForma" allow="clipboard-write"></iframe>
      <div class="resize" title="Ridimensiona" aria-hidden="true"></div>
    </div>
    <button type="button" class="launcher" title="Apri CoForma (Alt+Shift+C)" hidden>
      <img alt="" src="${chrome.runtime.getURL('icon.png')}"> CoForma
    </button>
    <div class="bubble" role="status" aria-live="polite"></div>`;

  const frame = root.querySelector('.frame');
  const grip = root.querySelector('.grip');
  const iframe = root.querySelector('iframe');
  const resize = root.querySelector('.resize');
  const launcher = root.querySelector('.launcher');
  const bubble = root.querySelector('.bubble');

  const ctx = readContext();
  const src = new URL(PANEL_URL);
  src.searchParams.set('host', 'extension');
  src.searchParams.set('origin', location.origin);
  Object.entries(ctx).forEach(([k, v]) => { if (v) src.searchParams.set(k === 'workspaceId' ? 'wvmId' : k, v); });
  iframe.src = src.href;

  document.documentElement.append(host);

  /* —— Lingua: quella del browser, poi quella che il pannello legge da Onshape —— */
  const TESTI = {
    it: { sposta: 'Trascina per spostare CoForma · doppio clic per rimetterlo a posto', chiudi: 'Chiudi CoForma', ridimensiona: 'Ridimensiona', apri: 'Apri CoForma' },
    en: { sposta: 'Drag to move CoForma · double-click to put it back', chiudi: 'Close CoForma', ridimensiona: 'Resize', apri: 'Open CoForma' },
  };
  function traduci(lingua) {
    const t = TESTI[lingua] || TESTI.en;
    const chiudi = root.querySelector('.close');
    grip.title = t.sposta;
    chiudi.title = `${t.chiudi} (Alt+Shift+C)`;
    chiudi.setAttribute('aria-label', t.chiudi);
    resize.title = t.ridimensiona;
    launcher.title = `${t.apri} (Alt+Shift+C)`;
  }
  traduci(/^it\b/i.test(navigator.language) ? 'it' : 'en');

  /* —— Posizione e dimensioni —— */
  function clamp() {
    geo.width = Math.min(Math.max(geo.width, MIN_W), innerWidth - 16);
    geo.height = Math.min(Math.max(geo.height, MIN_H), innerHeight - 16);
    geo.right = Math.min(Math.max(geo.right, 0), innerWidth - geo.width);
    geo.top = Math.min(Math.max(geo.top, 0), innerHeight - GRIP - 8);
  }

  function render() {
    clamp();
    const visible = onDocument();
    frame.hidden = !(visible && open);
    launcher.hidden = !(visible && !open);
    frame.classList.toggle('is-collapsed', collapsedHeight !== null);
    const h = collapsedHeight !== null ? GRIP + collapsedHeight + 2 : geo.height;
    Object.assign(frame.style, {
      right: `${geo.right}px`,
      top: `${geo.top}px`,
      width: `${geo.width}px`,
      height: `${Math.min(h, innerHeight - geo.top)}px`,
    });
  }

  const store = chrome.storage && chrome.storage.local;
  const save = () => { try { store && store.set({ coforma: { open, geo } }); } catch { /* niente */ } };

  try {
    store && store.get('coforma', (data) => {
      const saved = data && data.coforma;
      if (saved) {
        open = saved.open !== false;
        if (saved.geo) geo = { ...geo, ...saved.geo };
      }
      render();
    });
  } catch { /* niente */ }
  render();

  addEventListener('resize', render);

  function setOpen(value) {
    open = value;
    render();
    save();
    if (open) iframe.focus();
    else launcher.focus();
  }

  root.querySelector('.close').addEventListener('click', () => setOpen(false));
  launcher.addEventListener('click', () => setOpen(true));
  addEventListener('keydown', (e) => {
    if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyC' && onDocument()) {
      e.preventDefault();
      setOpen(!open);
    }
  }, true);

  // Trascinamento generico: onMove riceve lo spostamento dal punto di partenza
  function dragFrom(handle, onMove) {
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button')) return;
      e.preventDefault();
      const start = { x: e.clientX, y: e.clientY, geo: { ...geo } };
      handle.setPointerCapture(e.pointerId);
      frame.classList.add('is-dragging');
      const move = (ev) => { onMove(ev.clientX - start.x, ev.clientY - start.y, start.geo); render(); };
      const end = () => {
        frame.classList.remove('is-dragging');
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', end);
        handle.removeEventListener('pointercancel', end);
        save();
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', end);
      handle.addEventListener('pointercancel', end);
    });
  }

  dragFrom(grip, (dx, dy, g) => { geo.right = g.right - dx; geo.top = g.top + dy; });
  dragFrom(resize, (dx, dy, g) => { geo.width = g.width - dx; geo.height = g.height + dy; });
  grip.addEventListener('dblclick', (e) => {
    if (e.target.closest('button')) return;
    geo = defaultGeo();
    render();
    save();
  });

  /* —— Fumetto sopra Onshape (al posto di showMessageBubble) —— */
  let bubbleTimer;
  function showBubble(text) {
    bubble.textContent = String(text).slice(0, 200);
    bubble.classList.add('is-on');
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => bubble.classList.remove('is-on'), 3200);
  }

  /* —— Messaggi dal pannello —— */
  function sendContext() {
    iframe.contentWindow?.postMessage({ coforma: 'context', ctx: readContext() }, PANEL_ORIGIN);
  }

  addEventListener('message', (e) => {
    if (e.source !== iframe.contentWindow || e.origin !== PANEL_ORIGIN) return;
    const data = e.data || {};
    if (data.coforma === 'ready') { traduci(data.lingua); sendContext(); }
    if (data.coforma === 'bubble') showBubble(data.message);
    if (data.coforma === 'collapse') {
      collapsedHeight = data.collapsed ? Number(data.height) || 0 : null;
      render();
    }
  });

  // Onshape cambia pagina senza ricaricare: controllo l'indirizzo ogni tanto
  let lastHref = location.href;
  setInterval(() => {
    if (location.href === lastHref) return;
    lastHref = location.href;
    render();
    sendContext();
  }, 800);
})();
