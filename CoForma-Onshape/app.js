// CoForma · interfaccia del pannello, con la struttura del prototipo Figma:
// Vincoli → Strategie → Analisi → Confronto → Esportazione, più la Chat.
// Dipende da lingua.js (T traduce i testi), onshape.js, analisi.js, regole.js, data.js ed esporta.js.
//
// Chi fa cosa:
// - una strategia la applica CoForma, solo quando la persona la seleziona: aggiunge in
//   Onshape una feature Move face per ogni gruppo di pareti, la verifica e si può annullare;
// - i punti dell'Analisi li sistema la persona: CoForma guida il comando passo per passo
//   e poi ricontrolla il pezzo.
// Funziona anche senza Onshape (anteprima sull'ingranaggio d'esempio), senza server,
// con chiavi solo in lettura e su una versione: in quei casi non scrive sul modello e lo dice.

Lingua.traduciNodo(document.body);

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}
// Elemento con figli (testo o nodi); i testi sono sempre testo, mai HTML
function h(tag, className, ...figli) {
  const node = el(tag, className);
  figli.flat().forEach((f) => { if (f != null && f !== false) node.append(f instanceof Node ? f : String(f)); });
  return node;
}
function bottone(testo, classe, azione) {
  const b = el('button', classe, testo);
  b.type = 'button';
  if (azione) b.addEventListener('click', azione);
  return b;
}
function link(url, testo) {
  const a = el('a', 'source-link', testo);
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}

const num = (v, d = 1) => (v == null || !Number.isFinite(v) ? '—' : v.toLocaleString(Lingua.locale, { maximumFractionDigits: d }));
const mmT = (v) => `${num(v, 2)} mm`;
const euro = (v) => `${Lingua.decimali(v.toFixed(2))} €`;
const ora = (d) => d.toLocaleTimeString(Lingua.locale, { hour: '2-digit', minute: '2-digit' });
const profiloNome = (p) => (p ? T`${p.materiale} · riempimento ${p.riempimento}% · ${p.perimetri} perimetri · layer ${num(p.layer, 2)} mm` : T('standard (3 perimetri)'));

/* —— Memoria del browser: comandi imparati, calibrazione 1:1, ipotesi €/kg e flusso —— */
const MEMORIA = 'coforma.pannello.v2';
const memoria = (() => {
  try { return JSON.parse(localStorage.getItem(MEMORIA)) || {}; } catch { return {}; }
})();
function salvaMemoria() {
  try { localStorage.setItem(MEMORIA, JSON.stringify(memoria)); } catch { /* memoria non disponibile: si va avanti */ }
}
memoria.comandi = memoria.comandi || [];
memoria.ipotesi = memoria.ipotesi || {};
Object.entries(memoria.ipotesi).forEach(([m, v]) => {
  if (!MATERIALI[m]) return;
  if (Number(v.prezzo) > 0) MATERIALI[m].prezzo = Number(v.prezzo);
  if (Number(v.flusso) > 0) MATERIALI[m].flusso = Number(v.flusso);
});

/* —— Stato —— */
const state = {
  tab: 'vincoli',
  priorita: { ...PRIORITA_DEFAULT },
  uso: null, // la sceglie la persona: nessun valore già selezionato
  generate: false,
  modificaVincoli: false,
  applicando: null, // id della strategia che si sta applicando
  scelta: null, // strategia applicata: { id, nome, modo, fatte, featureIds, consigliata, forzata, quando, ... }
  profilo: null, // profilo di stampa in uso
  prova: null, // profilo in prova nel Confronto
  bloccati: new Set(),
  attivo: null, // punto aperto nell'Analisi
  guida: null, // { id, passo, esito }
  risolti: new Map(), // id → { numero, w, da, prima, dopo, quando, simulato }
  ignorati: new Map(), // id → { numero, w, motivo }
  numeri: new Map(), // id del punto aperto → numero (1 = il più grave)
  history: [],
  scala: false,
  bisogno: '', // filtro dei materiali nel Confronto: chiave di BISOGNI o '' per vederli tutti
  esportato: false,
  pezzoKey: null,
};

let avvisi = []; // punti dell'Analisi con il profilo in uso
let strategie = []; // le tre strategie calcolate sul pezzo
let esempio = null; // analisi dell'ingranaggio d'esempio (modello/ingranaggio-z24.json)
let apiLoading = false;
const tipiNoti = new Map(); // tipo riconosciuto (es. ingranaggio) per ogni pezzo
const chiavePezzo = () => (pezzoReale() ? [Onshape.ctx.documentId, Onshape.ctx.elementId].join('/') : 'esempio');
/* —— Memoria interna per l'AI ——
   Diario di tutto quello che la persona fa e decide nel pannello (e di cosa risponde
   CoForma). Non si mostra: va all'AI con ogni messaggio della Chat, così sa già cosa è
   successo e da dove ripartire. Resta nel browser, un diario per pezzo; le voci delle
   sessioni precedenti sono segnate come tali. */
const DIARIO = 'coforma.diario.v1';
const SESSIONE = Date.now().toString(36);
const MAX_DIARIO = 150;
const chiaveDiario = () => (Onshape.ctx.documentId ? `${Onshape.ctx.documentId}/${Onshape.ctx.elementId}` : 'esempio');
let diario = [];
function caricaDiario() {
  try { diario = (JSON.parse(localStorage.getItem(DIARIO)) || {})[chiaveDiario()] || []; } catch { diario = []; }
}
function salvaDiario() {
  try {
    const tutti = JSON.parse(localStorage.getItem(DIARIO)) || {};
    tutti[chiaveDiario()] = diario;
    const chiavi = Object.keys(tutti);
    if (chiavi.length > 20) chiavi.slice(0, chiavi.length - 20).forEach((k) => delete tutti[k]);
    localStorage.setItem(DIARIO, JSON.stringify(tutti));
  } catch { /* memoria non disponibile: il diario vale solo per questa sessione */ }
}
function annota(testo, chi = 'persona') {
  diario.push({ ora: new Date().toISOString(), chi, testo: String(testo).slice(0, 300), sessione: SESSIONE });
  if (diario.length > MAX_DIARIO) diario.splice(0, diario.length - MAX_DIARIO);
  salvaDiario();
}

/* —— Toast con azione (es. Annulla) e fumetto in Onshape —— */
let toastTimer;
function toast(message, { bubble = false, azione = null, durata = 2600 } = {}) {
  $('#toast-text').textContent = message;
  const b = $('#toast-action');
  b.hidden = !azione;
  b.onclick = azione ? () => { $('#toast').hidden = true; azione.run(); } : null;
  if (azione) b.textContent = azione.label;
  $('#toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('#toast').hidden = true; }, azione ? 7000 : durata);
  if (bubble) Onshape.bubble(`CoForma · ${message}`);
}

/* —— Cronologia delle decisioni —— */
// tipo: 'proposta' (di CoForma), 'tu' (scelta della persona), 'ai' (l'AI su richiesta), 'coforma' (esito)
function addHistory(text, tipo = 'tu') {
  state.history.unshift({ text, tipo, time: new Date() });
  $('#decisioni-n').textContent = String(state.history.length);
  annota(text, { tu: 'persona', ai: 'AI su richiesta della persona', proposta: 'CoForma (proposta)', coforma: 'CoForma (esito)' }[tipo] || 'persona');
}

/* —— Schede —— */
const TABS = ['vincoli', 'analisi', 'confronto', 'chat'];
function vaiTab(nome, { keepSheet = false } = {}) {
  if (!TABS.includes(nome)) return;
  if (state.tab !== nome) annota(`Aperta la scheda ${nome[0].toUpperCase()}${nome.slice(1)}`);
  state.tab = nome;
  TABS.forEach((t) => {
    $(`#tab-${t}`).hidden = t !== nome;
    $(`#tabbtn-${t}`).setAttribute('aria-selected', String(t === nome));
    $(`#tabbtn-${t}`).tabIndex = t === nome ? 0 : -1;
  });
  $('#workspace').scrollTop = 0;
  if (!keepSheet) closeSheet();
  if (nome === 'analisi') renderAnalisi();
  if (nome === 'confronto') renderConfronto();
  if (nome === 'chat') generalChat.focus();
}

$('.tabs').addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab]');
  if (t) vaiTab(t.dataset.tab);
});
$('.tabs').addEventListener('keydown', (e) => {
  if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  const i = TABS.indexOf(state.tab);
  const j = (i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length;
  vaiTab(TABS[j]);
  $(`#tabbtn-${TABS[j]}`).focus();
});

document.addEventListener('click', (e) => {
  const go = e.target.closest('[data-tab-go]');
  if (go) vaiTab(go.dataset.tabGo);
  const sheet = e.target.closest('[data-sheet]');
  if (sheet) openSheet(sheet.dataset.sheet, sheet);
});

/* —— Il pezzo: letto da Onshape, oppure l'ingranaggio d'esempio —— */
const pezzoReale = () => Boolean(Onshape.api.analisi);
const datiPezzo = () => (pezzoReale() ? Onshape.api.analisi : esempio);
const inEsempio = () => !pezzoReale();

function infoPezzo() {
  const m = datiPezzo();
  if (!m) {
    const d = DEMO.modello;
    return { nome: d.documento, tipo: d.tipo, ingombro: d.ingombro_mm, volume: d.volume_mm3, area: d.area_mm2, altezza: d.ingombro_mm.z, foro: d.foro, esempio: true };
  }
  const parti = (m.parti || []).filter((p) => p.volume_mm3 != null);
  const volume = parti.reduce((s, p) => s + p.volume_mm3, 0) || null;
  const area = parti.reduce((s, p) => s + (p.area_mm2 || 0), 0) || null;
  const fori = Object.values(m.misure?.facce || {}).filter((f) => f.cil === 'hole').sort((a, b) => b.r - a.r);
  const denti = avvisi.find((a) => a.problema.tipo === 'denti')?.problema.dati;
  if (denti) tipiNoti.set(chiavePezzo(), T`Ingranaggio · ${denti.denti} denti, modulo ${num(denti.modulo)}`);
  return {
    nome: ((n) => (inEsempio() ? T(n) : n))(m.parti?.length === 1 ? m.parti[0].nome : m.documento || T('Pezzo')),
    documento: m.documento,
    tipo: tipiNoti.get(chiavePezzo()) || (m.parti?.length > 1 ? T`${m.parti.length} parti` : T('Parte singola')),
    ingombro: m.ingombro_mm,
    volume,
    area,
    altezza: m.ingombro_mm?.z,
    foro: fori.length ? `Ø ${num(fori[0].r * 2)} mm` : null,
    esempio: inEsempio(),
  };
}

function renderPezzo() {
  const p = infoPezzo();
  $('#pezzo-nome').textContent = p.nome;
  $('#pezzo-tipo').textContent = p.tipo || '';
  const modo = $('#pezzo-modo');
  modo.textContent = apiLoading ? T('Lettura…') : p.esempio ? T('Esempio') : Onshape.linked ? T('Onshape · app') : Onshape.hosted ? T('Onshape · estensione') : 'Onshape';
  modo.className = `chip ${p.esempio ? '' : 'teal'}`;

  const dl = $('#pezzo-dati');
  dl.replaceChildren();
  const riga = (k, v) => { if (v) dl.append(el('dt', null, k), el('dd', null, v)); };
  if (p.ingombro) riga(T('Ingombro'), `${num(p.ingombro.x)} × ${num(p.ingombro.y)} × ${num(p.ingombro.z)} mm`);
  if (p.volume) riga('Volume', `${num(p.volume / 1000, 2)} cm³`);
  riga(T('Foro principale'), p.foro);

  const m = Onshape.api.modello;
  const fonte = $('#pezzo-fonte');
  if (!p.esempio) {
    fonte.textContent = T`Letto da Onshape alle ${ora(new Date(m.letto))}${Onshape.api.errore ? T` · ultima rilettura non riuscita: ${Onshape.api.errore}` : ''}`;
  } else if (Onshape.ctx.documentId && Onshape.api.errore) {
    fonte.textContent = T`Non riesco a leggere il tuo pezzo: ${Onshape.api.errore} Intanto vedi l'ingranaggio d'esempio.`;
  } else {
    fonte.textContent = T('Questo è un pezzo d\'esempio. Apri un Part Studio in Onshape per leggere il tuo.');
  }
}

/* —— Vincoli: uso previsto e priorità 0–100 —— */
function costruisciVincoli() {
  const uso = $('#uso');
  const vuota = el('option', null, T('Scegli l\'uso del pezzo…'));
  vuota.value = '';
  vuota.disabled = true;
  uso.append(vuota);
  Object.entries(USI).forEach(([k, v]) => {
    const o = el('option', null, v);
    o.value = k;
    uso.append(o);
  });
  uso.value = state.uso || '';
  uso.addEventListener('change', () => {
    state.uso = uso.value;
    if (state.generate) addHistory(T`Uso previsto: ${USI[state.uso]}`);
    syncOrdine();
  });

  const host = $('#sliders');
  PRIORITA.forEach((p) => {
    const box = el('div', 'slider');
    const id = p.input;
    box.innerHTML = '<div class="slider-head"><label></label><span><span class="liv"></span> · <span class="val"></span></span></div><input type="range" min="0" max="100" step="5">';
    const lab = $('label', box);
    lab.htmlFor = id;
    lab.append(el('strong', null, p.nome));
    const input = $('input', box);
    input.id = id;
    input.value = String(state.priorita[p.k]);
    input.addEventListener('input', () => {
      state.priorita[p.k] = Number(input.value);
      syncOrdine();
    });
    host.append(box);
  });
  $('#pri-reset').addEventListener('click', () => {
    PRIORITA.forEach((p) => { state.priorita[p.k] = 0; });
    syncOrdine();
  });
  $('#genera').addEventListener('click', () => generaStrategie());
  syncOrdine();
}

// Priorità in ordine, dalla più alta
function ordinePriorita() {
  return PRIORITA.map((p) => ({ ...p, v: state.priorita[p.k] })).sort((a, b) => b.v - a.v);
}
const nessunaPriorita = () => PRIORITA.every((p) => !state.priorita[p.k]);
function testoOrdine() {
  const o = ordinePriorita();
  return o.map((p, i) => `${i ? (o[i - 1].v === p.v ? ' = ' : ' > ') : ''}${p.breve || p.nome} (${p.v})`).join('');
}

function syncOrdine() {
  PRIORITA.forEach((p) => {
    const input = $(`#${p.input}`);
    const v = state.priorita[p.k];
    input.value = String(v);
    const box = input.closest('.slider');
    const liv = $('.liv', box);
    liv.textContent = v ? livello(v) : T('Nessuna');
    liv.className = `liv ${v >= 67 ? T('Alta') : v >= 34 ? T('Media') : T('Bassa')}`;
    $('.val', box).textContent = String(v);
    input.setAttribute('aria-valuetext', T`${v} su 100, ${v ? livello(v).toLowerCase() : T('nessuna')}`);
  });
  const box = $('#ordine');
  const vuoto = nessunaPriorita();
  box.className = 'box neutral';
  box.replaceChildren(vuoto
    ? h('p', 'small', T('Muovi almeno un cursore per dare un ordine alle priorità.'))
    : h('p', 'small', h('strong', null, T('Ordine: ')), testoOrdine()));
  const manca = [!state.uso ? T('l\'uso del pezzo') : null, vuoto ? T('almeno una priorità') : null].filter(Boolean);
  $('#genera').disabled = manca.length > 0;
  $('#genera-help').textContent = manca.length ? T`Per generare le strategie manca ${manca.join(T(' e '))}.` : T('Il modello non cambia finché non applichi una strategia.');
}

/* —— Strategie: tre ricette adattate al pezzo letto —— */
const SOGLIA_CRITICA = () => Analisi.SOGLIE.critico;

// Problemi del pezzo con un profilo di stampa (senza dati: quelli dell'esempio scritto)
function problemiCon(profilo) {
  const dati = datiPezzo();
  if (dati && window.Analisi) return Analisi.analizza(dati, { priorita: state.priorita, uso: state.uso, profilo }).problemi;
  const soglia = window.Analisi ? Analisi.sogliePer(profilo).parete : 1.2;
  return DEMO.problemi
    .map((p) => (p.tipo === 'parete' ? { ...p, dati: { ...p.dati, soglia } } : p))
    .filter((p) => p.tipo !== 'parete' || p.dati.spessore < soglia)
    .map((p) => ({ ...p, id: `${p.tipo}:esempio`, sev: window.Analisi ? Analisi.gravita(p, state.priorita, state.uso, profilo) : 'mid' }));
}

// Le modifiche al modello di una strategia: una Move face per problema (stessa distanza)
function modifichePer(s, problemi) {
  if (s.parete == null) return [];
  const facceInfo = datiPezzo()?.misure?.facce || {};
  const out = [];
  problemi.forEach((p) => {
    const parete = p.tipo === 'parete';
    const boss = p.tipo === 'boss' && s.bossParete;
    if ((!parete && !boss) || !p.ritocchi?.length) return;
    const attuale = parete ? p.dati.spessore : p.dati.parete;
    if (s.soloCritiche && !(attuale < SOGLIA_CRITICA())) return;
    const target = parete ? s.parete : s.bossParete;
    const manca = target - attuale;
    if (manca <= 0.05) return;
    const perMm = new Map();
    p.ritocchi.forEach((r) => {
      // 0,02 mm in più: la misura dopo la modifica non deve finire appena sotto la soglia
      const mm = Math.round(((manca + 0.02) / (r.lati || 1)) * 1000) / 1000;
      if (!(mm > 0 && mm <= 3)) return;
      perMm.set(mm, [...(perMm.get(mm) || []), ...r.facce]);
    });
    perMm.forEach((facce, mm) => {
      const area = facce.reduce((sum, f) => sum + (facceInfo[f]?.area || 0), 0) || (p.dati.area || 0);
      out.push({
        nome: `CoForma ${s.id} · ${parete ? T('parete') : 'boss'} ${num(attuale, 2)} → ${num(target, 2)} mm`,
        facce: facce.slice(0, 40), mm, chiave: p.id, tipo: p.tipo, prima: attuale, target,
        quanti: p.dati.quanti || 1, volume: area * mm,
      });
    });
  });
  return out.slice(0, 10);
}

function descriviModifiche(mods) {
  return mods.map((m) => T`${m.quanti > 1 ? `${m.quanti} ${m.tipo === 'boss' ? 'boss' : T('pareti')}` : m.tipo === 'boss' ? T('il boss') : T('la parete')} da ${num(m.prima, 2)} a ${num(m.target, 2)} mm`).join(', ');
}

// Quanto una strategia segue l'ordine delle priorità (0–100), con l'uso previsto che pesa un po'
function pesi() {
  const p = { ...state.priorita };
  if (state.uso === 'carico') p.resistenza *= 1.25;
  if (state.uso === 'montaggio') p.velocita *= 1.25;
  if (state.uso === 'estetico') p.estetica *= 1.25;
  return p;
}
function adatta(s) {
  const p = pesi();
  const tot = PRIORITA.reduce((a, x) => a + p[x.k], 0) || 1;
  return Math.round((PRIORITA.reduce((a, x) => a + p[x.k] * s.livelli[x.k], 0) / (4 * tot)) * 100);
}

function calcolaStrategie() {
  const info = infoPezzo();
  const base = Object.values(STRATEGIE).map((s) => {
    const problemi = problemiCon(s.profilo);
    const modifiche = modifichePer(s, problemi);
    const volumeAgg = modifiche.reduce((a, m) => a + m.volume, 0);
    const stima = info.volume ? stimaStampa({ volume: info.volume + volumeAgg, area: info.area, altezza: info.altezza }, s.profilo, s.profilo.materiale) : null;
    const pareti = problemi.filter((p) => p.tipo === 'parete');
    return { ...s, modifiche, volumeAgg, stima, fit: adatta(s), pareti };
  });
  // A pari percentuale vince la strategia più forte nella priorità più alta; se non ce n'è una sola, la B
  const p = pesi();
  const max = Math.max(...PRIORITA.map((x) => p[x.k]));
  const prime = PRIORITA.filter((x) => p[x.k] === max);
  const spareggio = (s) => (prime.length === 1 ? s.livelli[prime[0].k] : Number(s.id === 'B'));
  const migliore = base.reduce((a, b) => (b.fit > a.fit || (b.fit === a.fit && spareggio(b) > spareggio(a)) ? b : a));
  const veloce = base.filter((s) => s.stima).reduce((a, b) => (!a || b.stima.minuti < a.stima.minuti ? b : a), null);
  const ord = ordinePriorita();
  return base.map((s) => {
    const m = MATERIALI[s.profilo.materiale];
    const cosa = T`${s.modifiche.length ? T`Modifica il modello: ${descriviModifiche(s.modifiche)}.` : T('Il modello non cambia.')} Stampa in ${profiloNome(s.profilo)}.`;
    const pro = [];
    const contro = [];
    if (s.modifiche.length) pro.push(T('Le pareti sottili le ispessisce CoForma, poi le rimisura.'));
    if (s.profilo.perimetri >= 4) pro.push(T`${s.profilo.perimetri} perimetri: pareti piene fino a ${num(s.profilo.perimetri * 0.4, 1)} mm.`);
    if (s.profilo.materiale === 'PETG') pro.push(T('PETG: tra gli strati regge un po\' più del PLA (42,8 contro 40,5 MPa sulla scheda).'));
    if (s.id === 'B') pro.push(T('Buon compromesso tra tempo e robustezza.'));
    if (s.id === 'C') pro.push(T('È la più rapida: strati da 0,28 mm e poco riempimento.'));
    if (veloce && s.stima && s.stima.minuti > veloce.stima.minuti * 1.15) contro.push(T`Più lenta: circa ${fmtMin(s.stima.minuti)} contro ${fmtMin(veloce.stima.minuti)} della ${veloce.id}.`);
    if (s.modifiche.length) contro.push(T('Aggiunge funzioni Sposta faccia al tuo modello (le puoi annullare).'));
    if (!s.modifiche.length && s.pareti.length) contro.push(T`Non sistema ${s.pareti.length === 1 ? T('la parete sottile') : T('le pareti sottili')}: ${s.pareti.length === 1 ? T('resta') : T('restano')} nell'Analisi e ${s.pareti.length === 1 ? T('la sistemi') : T('le sistemi')} tu.`);
    if (s.profilo.perimetri <= 2) contro.push(T('Due perimetri e poco riempimento: il pezzo è più fragile sotto carico.'));
    if (s.profilo.materiale === 'PETG') contro.push(T`Il PETG si stampa più lentamente del PLA (CoForma ipotizza ${MATERIALI.PETG.flusso} contro ${MATERIALI.PLA.flusso} mm³/s).`);
    const primo = ord[0];
    const secondo = ord[1];
    const perche = T`La tua priorità più alta è ${primo.nome.toLowerCase()}${secondo.v === primo.v ? T`, alla pari con ${secondo.nome.toLowerCase()}` : ''}: qui la ${s.id} vale ${s.livelli[primo.k]} su 4. In ${secondo.nome.toLowerCase()} vale ${s.livelli[secondo.k]} su 4.`;
    return {
      ...s, cosa, pro, contro, perche, consigliata: s.id === migliore.id,
      materialePerche: m.perche,
      incertezza: T('Stime ±25%. La robustezza è un indice, non una simulazione.'),
    };
  });
}

function generaStrategie({ daAssistente = false } = {}) {
  if (nessunaPriorita() || !state.uso) return false;
  state.generate = true;
  state.modificaVincoli = false;
  strategie = calcolaStrategie();
  const best = strategie.find((s) => s.consigliata);
  addHistory(T`Vincoli: ${USI[state.uso].split(' (')[0]} · ${testoOrdine()}`, daAssistente ? 'ai' : 'tu');
  addHistory(T`Proposta: ${best.id} · ${best.nome} (adatta al ${best.fit}%)`, 'proposta');
  renderVincoli();
  return true;
}

function renderVincoli() {
  renderPezzo();
  const lista = state.generate && !state.modificaVincoli;
  $('#vincoli-form').hidden = lista;
  $('#vincoli-strategie').hidden = !lista;
  if (!lista) { syncOrdine(); return; }

  const rie = $('#riepilogo');
  rie.replaceChildren(
    h('div', null,
      h('p', null, h('strong', null, T('Uso: ')), USI[state.uso]),
      h('p', null, h('strong', null, T('Priorità: ')), PRIORITA.map((p) => `${p.breve || p.nome} ${state.priorita[p.k] ? livello(state.priorita[p.k]).toLowerCase() : T('nessuna')}`).join(' · '))),
    bottone(T('Modifica vincoli'), 'btn ghost small', () => { state.modificaVincoli = true; renderVincoli(); }),
  );

  renderApplicata();

  const host = $('#strategie');
  host.replaceChildren();
  strategie.forEach((s) => {
    const applicata = state.scelta?.id === s.id;
    const card = h('article', `strategia${s.consigliata ? ' consigliata' : ''}${applicata ? ' applicata' : ''}`);
    card.setAttribute('role', 'listitem');
    const tags = h('div', 'chips', s.consigliata ? el('span', 'chip teal', T('Consigliata')) : null, applicata ? el('span', 'chip ok', T('Scelta')) : null);
    card.append(
      h('div', 'strategia-top', el('h3', null, `${s.id} · ${s.nome}`), tags),
      el('p', 'small muted', T`Adatta alle tue priorità al ${s.fit}%`),
      el('p', 'cosa', s.cosa),
      h('div', 'livelli', PRIORITA.map((p) => {
        const pall = el('span', 'pallini');
        pall.setAttribute('aria-label', T`${s.livelli[p.k]} su 4`);
        for (let i = 1; i <= 4; i++) pall.append(el('i', i <= s.livelli[p.k] ? 'on' : null));
        return h('div', 'livello', el('span', null, p.breve || p.nome), pall);
      })),
      s.stima ? h('div', 'stime',
        h('span', null, T('Tempo '), el('strong', null, `~${fmtMin(s.stima.minuti)}`)),
        h('span', null, T('Peso '), el('strong', null, `~${Math.round(s.stima.grammi)} g`)),
        h('span', null, T('Costo '), el('strong', null, `~${euro(s.stima.costo)}`))) : null,
      h('div', 'strategia-azioni',
        bottone(T('Più dettagli'), 'btn ghost small', (e) => openSheet('strategia', e.currentTarget, { id: s.id })),
        (() => {
          const b = bottone(state.applicando === s.id ? T('Applico…') : applicata ? T('Già scelta') : etichettaApplica(s), 'btn primary small', () => seleziona(s.id));
          b.disabled = Boolean(state.applicando) || applicata;
          return b;
        })()),
    );
    host.append(card);
  });
}

// La strategia scelta: in Vincoli (sopra le schede) e in cima all'Analisi
function renderApplicata() {
  $('#applicata').replaceChildren(...(state.scelta ? [cartaApplicata({ inAnalisi: false })] : []));
  const top = $('#strategia-scelta');
  if (top) top.replaceChildren(...(state.scelta ? [cartaApplicata({ inAnalisi: true })] : []));
}

// Cosa è successo al modello, in due parole
const esitoModello = (sc) => ({
  modello: ['ok', T('Modello modificato')],
  simulata: ['ok', T('Modifica simulata')],
  profilo: ['', T('Modello invariato')],
}[sc.modo] || ['mid', T('Modello non modificato')]);

function cartaApplicata({ inAnalisi }) {
  const sc = state.scelta;
  const s = strategie.find((x) => x.id === sc.id) || STRATEGIE[sc.id] || {};
  const ok = ['modello', 'simulata', 'profilo'].includes(sc.modo);
  const box = h('section', `box ${ok ? 'neutral' : 'warn'} applicata-card${inAnalisi ? ' in-analisi' : ''}`);
  const [tono, stato] = esitoModello(sc);
  box.append(h('div', 'applicata-head',
    el('p', 'box-title', T`Strategia ${sc.id} · ${sc.nome}`),
    el('span', `chip ${tono}`, stato)));

  const testo = {
    modello: T('CoForma ha aggiunto queste funzioni al tuo modello (le trovi nell\'elenco Funzioni):'),
    simulata: T('Questo è un esempio. Sul tuo pezzo CoForma aggiungerebbe in Onshape:'),
    profilo: T('Questa strategia cambia solo le impostazioni di stampa.'),
    permesso: T('Onshape non ha dato il permesso di modificare il modello: il documento deve essere tuo o condiviso con te in modifica (in locale, anche le chiavi API devono avere «Application can write to your documents»). Intanto CoForma usa il profilo di stampa: le pareti da sistemare restano nell\'Analisi e le puoi fare tu con la guida.'),
    versione: T('Stai guardando una versione del documento: CoForma può modificare solo un workspace. Usa il profilo di stampa; le pareti restano nell\'Analisi.'),
    server: T`Non ho potuto modificare il modello: ${sc.nota || T('il server di CoForma non risponde')}. CoForma usa il profilo di stampa; le pareti restano nell'Analisi.`,
    fallita: T('Onshape non ha accettato le modifiche, quindi il modello non è cambiato. Le pareti restano nell\'Analisi e le puoi sistemare tu con la guida.'),
  }[sc.modo];
  const lista = el('ul', 'feature-list');
  (sc.fatte || []).forEach((f) => {
    const li = el('li', f.ok ? '' : 'ko');
    li.append(h('span', null, h('strong', null, f.nome), f.ok
      ? T` · Sposta faccia di ${num(f.mm, 3)} mm${f.verifica ? ` · ${f.verifica}` : ''}`
      : ` · ${Lingua.messaggio(f.motivo) || T('non applicata')}`));
    lista.append(li);
  });
  const prof = el('li', 'prof');
  prof.append(h('span', null, h('strong', null, T('Stampa: ')), profiloNome(state.profilo)));
  lista.append(prof);

  if (inAnalisi) {
    // In Analisi: due righe sempre visibili, il resto a richiesta. Se la modifica non è riuscita, il motivo si vede subito
    box.append(ok ? el('p', 'small', profiloNome(state.profilo)) : el('p', 'small', testo));
    const det = el('details', 'applicata-dettagli');
    det.append(el('summary', null, T('Dettagli, cambia o annulla')));
    if (s.perche) det.append(el('p', 'small', s.perche));
    if (ok) det.append(el('p', 'small', testo));
    det.append(lista, h('div', 'row',
      bottone(T('Cambia strategia'), 'btn ghost small', () => { annota('Torna ai Vincoli per cambiare strategia'); vaiTab('vincoli'); }),
      bottone(T('Annulla strategia'), 'btn ghost small', () => annullaStrategia())));
    box.append(det);
    return box;
  }

  box.append(el('p', 'small', testo), lista);
  const aperti = puntiAperti().length;
  box.append(h('div', 'row',
    bottone(aperti ? T`Guarda ${aperti === 1 ? T('il punto') : T`i ${aperti} punti`} dell'Analisi` : T('Vai al Confronto'), 'btn primary small', () => vaiTab(aperti ? 'analisi' : 'confronto')),
    bottone(T('Annulla strategia'), 'btn ghost small', () => annullaStrategia())));
  return box;
}

/* —— Selezione e applicazione di una strategia —— */
// Se la strategia cambia il modello il pulsante lo dice prima del clic
const etichettaApplica = (s) => (s.modifiche?.length ? T('Applica al modello') : T('Usa questa strategia'));
function seleziona(id, { forzata = false } = {}) {
  const s = strategie.find((x) => x.id === id);
  if (!s || state.applicando) return;
  // L'avviso compare solo se un'altra strategia segue davvero meglio le priorità, non a pari merito
  const best = strategie.find((x) => x.consigliata);
  if (best && best.fit > s.fit && !forzata) { openSheet('avviso', document.activeElement, { id }); return; }
  applica(id, { forzata });
}

const pezzoQuery = () => ({ documentId: Onshape.ctx.documentId, wvm: Onshape.ctx.wvm, wvmId: Onshape.ctx.workspaceId, elementId: Onshape.ctx.elementId });

// Toglie dal modello le feature aggiunte da una strategia
async function togliFeature(ids) {
  if (!ids?.length) return { ok: true };
  try {
    const r = await Onshape.scrivi('/api/annulla', { featureIds: ids });
    return { ok: (r.esiti || []).every((x) => x.ok), esiti: r.esiti };
  } catch (e) {
    return { ok: false, errore: e.message };
  }
}

async function applica(id, { forzata = false } = {}) {
  const s = strategie.find((x) => x.id === id);
  if (!s || state.applicando) return;
  state.applicando = id;
  closeSheet();
  renderVincoli();

  // Una strategia alla volta: quella di prima si toglie
  if (state.scelta) await annullaStrategia({ silenzioso: true });

  const best = strategie.find((x) => x.consigliata);
  const sc = { id: s.id, nome: s.nome, modo: 'profilo', fatte: [], featureIds: [], consigliata: best?.id, forzata, quando: new Date(), simulate: [], volumeAgg: 0 };
  const mods = s.modifiche;
  sc.titoli = new Map(avvisi.map((a) => [a.id, a.title]));

  if (!mods.length) {
    sc.modo = 'profilo';
  } else if (inEsempio()) {
    sc.modo = 'simulata';
    sc.simulate = mods.map((m) => m.chiave);
    sc.volumeAgg = s.volumeAgg;
    sc.fatte = mods.map((m) => ({ nome: m.nome, ok: true, mm: m.mm, verifica: T`${num(m.prima, 2)} → ${num(m.target, 2)} mm (simulato)` }));
  } else if (Onshape.ctx.wvm !== 'w') {
    sc.modo = 'versione';
  } else {
    try {
      const r = await Onshape.scrivi('/api/applica', { modifiche: mods.map(({ nome, facce, mm }) => ({ nome, facce, mm })) });
      sc.fatte = (r.fatte || []).map((f, i) => ({ ...f, mm: mods[i]?.mm, mod: mods[i] }));
      sc.featureIds = sc.fatte.filter((f) => f.ok && f.featureId).map((f) => f.featureId);
      if (sc.fatte.some((f) => f.status === 401 || f.status === 403)) sc.modo = 'permesso';
      else sc.modo = sc.featureIds.length ? 'modello' : 'fallita';
    } catch (e) {
      sc.modo = e.status === 409 ? 'versione' : 'server';
      sc.nota = e.message;
    }
    if (sc.featureIds.length) await verificaModifiche(sc);
    if (!sc.featureIds.length && sc.modo === 'modello') sc.modo = 'fallita';
  }

  state.scelta = sc;
  state.profilo = { ...s.profilo };
  state.prova = { ...s.profilo };
  state.bloccati.clear();
  state.applicando = null;
  state.attivo = null;
  state.guida = null;
  addHistory(T`Strategia ${s.id} · ${s.nome} scelta${forzata ? T` al posto della ${best?.id}` : ''}`, 'tu');
  const esito = {
    modello: T`in Onshape: ${sc.featureIds.length} ${sc.featureIds.length === 1 ? T('funzione') : T('funzioni')} Sposta faccia`,
    simulata: T('simulata sull\'esempio'), profilo: T('solo profilo di stampa, modello invariato'),
    permesso: T('modello non modificato: manca il permesso di scrittura'), versione: T('modello non modificato: è una versione'),
    server: T('modello non modificato: server non raggiungibile'), fallita: T('modello non modificato: Onshape ha rifiutato le modifiche'),
  }[sc.modo];
  addHistory(T`Esito: ${esito}`, 'coforma');
  ricalcola();
  renderVincoli();
  vaiTab('analisi');
  const riuscite = sc.fatte.filter((f) => f.ok).length;
  const avviso = {
    modello: T`Modello modificato in Onshape: ${riuscite < sc.fatte.length ? T`${riuscite} su ${sc.fatte.length} riuscite` : riuscite === 1 ? T('1 modifica') : T`${riuscite} modifiche`}`,
    simulata: T`Strategia ${s.id} scelta · modifica simulata sull'esempio`,
    profilo: T`Strategia ${s.id} scelta · il modello non cambia`,
  }[sc.modo] || T`Strategia ${s.id} scelta, ma il modello non è stato modificato`;
  toast(avviso, { bubble: true, azione: { label: T('Annulla'), run: () => annullaStrategia() } });
}

// Dopo la scrittura: rilegge il pezzo e misura le pareti spostate. Se una è peggiorata,
// CoForma toglie quella feature.
async function verificaModifiche(sc) {
  await loadModel({ rileggi: true, silenzioso: true, attribuisci: false });
  const dati = Onshape.api.analisi;
  const peggiori = [];
  sc.fatte.filter((f) => f.ok).forEach((f) => {
    const misure = (f.mod?.facce || []).map((id) => Analisi.spessoreFaccia(dati, id)).filter(Number.isFinite);
    if (!misure.length) { f.verifica = T('da controllare: CoForma non ritrova le facce'); return; }
    const dopo = Math.min(...misure);
    if (dopo < f.mod.prima - 0.05) {
      peggiori.push(f);
      return;
    }
    if (dopo < f.mod.target - 0.1) {
      f.verifica = T`misura ${num(f.mod.prima, 2)} → ${num(dopo, 2)} mm: non arriva a ${num(f.mod.target, 2)}, controlla la funzione in Onshape`;
      return;
    }
    f.verifica = T`verificato ${num(f.mod.prima, 2)} → ${num(dopo, 2)} mm`;
    f.dopo = dopo;
  });
  if (peggiori.length) {
    const r = await togliFeature(peggiori.map((f) => f.featureId));
    peggiori.forEach((f) => { f.ok = !r.ok; f.motivo = r.ok ? T('la parete risultava più sottile: CoForma l\'ha tolta') : T`la parete risultava più sottile e non sono riuscito a toglierla (${r.errore || T('errore')}): cancellala dall'elenco Funzioni`; });
    sc.featureIds = sc.fatte.filter((f) => f.ok && f.featureId).map((f) => f.featureId);
    await loadModel({ rileggi: true, silenzioso: true, attribuisci: false });
  }
  // I punti sistemati dalla strategia vanno nell'archivio, con prima → dopo
  sc.fatte.filter((f) => f.ok && f.dopo != null).forEach((f) => {
    state.risolti.set(f.mod.chiave, { numero: state.numeri.get(f.mod.chiave) ?? null, w: { title: sc.titoli?.get(f.mod.chiave) || f.nome }, da: `strategia:${sc.id}`, prima: mmT(f.mod.prima), dopo: mmT(f.dopo), quando: new Date() });
  });
}

async function annullaStrategia({ silenzioso = false } = {}) {
  const sc = state.scelta;
  if (!sc) return;
  if (sc.featureIds?.length) {
    const r = await togliFeature(sc.featureIds);
    if (!r.ok) {
      toast(T('Non sono riuscito a togliere tutte le funzioni: cancellale dall\'elenco Funzioni di Onshape'));
      addHistory(T`Annullamento incompleto della ${sc.id}: ${r.errore || T('alcune funzioni restano')}`, 'coforma');
    }
    await loadModel({ rileggi: true, silenzioso: true, attribuisci: false });
  }
  [...state.risolti].forEach(([k, v]) => { if (String(v.da).startsWith('strategia:')) state.risolti.delete(k); });
  state.scelta = null;
  if (silenzioso) return;
  state.profilo = null;
  state.prova = null;
  state.attivo = null;
  state.guida = null;
  addHistory(T`Strategia ${sc.id} annullata${sc.featureIds?.length ? T(': funzioni tolte da Onshape') : ''}`, 'tu');
  ricalcola();
  renderVincoli();
  vaiTab('vincoli');
  toast(T`Strategia ${sc.id} annullata`);
}

/* —— Analisi: punti misurati sul pezzo, spiegati da regole.js —— */
const SEV = {
  high: { nome: T('Da sistemare'), titolo: T('Da sistemare prima di stampare') },
  mid: { nome: T('Da valutare'), titolo: T('Da valutare') },
  low: { nome: T('Da sapere'), titolo: T('Da sapere') },
};
// «da te», «dalla strategia A»
const daChi = (da) => (!da || da === 'te' ? T('da te') : T`dalla strategia ${String(da).split(':')[1]}`);
const aperto = (a) => !state.risolti.has(a.id) && !state.ignorati.has(a.id);
const puntiAperti = () => avvisi.filter(aperto);
const attivo = () => avvisi.find((x) => x.id === state.attivo) || null;

// I punti aperti si numerano sempre da 1, dal più grave: 1 è il primo da sistemare.
// Risolti e ignorati escono dalla numerazione (nell'archivio hanno ✓ o –).
const SEV_RANGO = { high: 0, mid: 1, low: 2 };
function numera() {
  state.numeri.clear();
  avvisi.sort((a, b) => SEV_RANGO[a.sev] - SEV_RANGO[b.sev]);
  let n = 0;
  avvisi.forEach((a) => {
    a.numero = aperto(a) ? ++n : null;
    if (a.numero) state.numeri.set(a.id, a.numero);
  });
}
const numeroDi = (id) => state.numeri.get(id) ?? null;

function ricalcola() {
  let problemi;
  let ctx = { orientamento: '', profiloNome: profiloNome(state.profilo) };
  const dati = datiPezzo();
  if (dati && window.Analisi) {
    const r = Analisi.analizza(dati, { priorita: state.priorita, uso: state.uso, profilo: state.profilo });
    problemi = r.problemi;
    ctx.orientamento = Analisi.ORIENTAMENTI[r.orientamento]?.nome ?? '';
  } else {
    problemi = problemiCon(state.profilo);
    ctx = { ...ctx, orientamento: T('sul fondo') };
  }
  // Nell'esempio le pareti sistemate dalla strategia sono simulate: si tolgono dalla lista
  const simulate = new Set(state.scelta?.simulate || []);
  avvisi = problemi.map((p) => {
    const r = Regole.descrivi(p, ctx);
    return {
      id: p.id, problema: p, ctx, sev: p.sev,
      title: r.titolo, breve: r.breve, dove: r.dove, cosa: r.cosa, perche: r.perche,
      incertezza: r.incertezza, comando: r.comando, sintesi: r.sintesi, passi: r.passi,
      suggerimento: r.suggerimento, verifica: r.verifica, valore: r.valore, misura: r.misura,
      fonti: r.fonti, origine: inEsempio() ? T('Esempio: misure dell\'ingranaggio di prova, non del tuo pezzo') : r.origine,
      entity: r.entity, facce: p.facce, spigoli: p.spigoli, pin: p.pin,
    };
  });
  simulate.forEach((k) => {
    const a = avvisi.find((x) => x.id === k);
    if (a && !state.risolti.has(k)) {
      state.risolti.set(k, { numero: null, w: a, da: `strategia:${state.scelta.id}`, prima: a.misura?.prima, dopo: mmT(strategie.find((s) => s.id === state.scelta.id)?.parete ?? 0), simulato: true, quando: new Date() });
    }
  });
  numera();
  if (state.attivo && !avvisi.some((a) => a.id === state.attivo) && !state.risolti.has(state.attivo)) state.attivo = null;
  renderBadge();
  renderAnalisi();
  renderConfronto();
  renderStato();
}

function renderBadge() {
  numera();
  const b = $('#tab-badge');
  if (!state.scelta) { b.hidden = true; return; }
  const n = puntiAperti().length;
  b.hidden = false;
  b.textContent = n ? `${n} ${n === 1 ? T('aperto') : T('aperti')}` : '✓';
  b.className = `tab-badge${n ? '' : ' ok'}`;
}

function renderAnalisi() {
  numera();
  const pronta = Boolean(state.scelta);
  $('#analisi-vuota').hidden = pronta;
  $('#analisi-piena').hidden = !pronta;
  if (!pronta || state.tab !== 'analisi') return;

  const aperti = puntiAperti();
  renderApplicata();
  renderUltimoControllo();
  const ric = $('#ricontrolla-tutto');
  ric.hidden = !Onshape.ctx.documentId; // nell'esempio non c'è niente da rileggere
  ric.disabled = apiLoading;
  ric.title = T('Rilegge il pezzo da Onshape e rifà l\'analisi');

  const w = attivo();
  const dettaglio = Boolean(state.attivo);
  $('#analisi-testa').hidden = dettaglio;
  $('#torna-punti').hidden = !dettaglio;
  $('.mappa-box').classList.toggle('in-dettaglio', dettaglio);
  $('#analisi-lista').hidden = dettaglio;
  $('#analisi-dettaglio').hidden = !dettaglio;
  if (dettaglio) renderDettaglio(w); else renderLista(aperti);
  aggiornaMappa();
}

// Con tante zone l'elenco non si legge: basta la mappa
const doveBreve = (w) => (String(w.dove || '').split('; ').length > 2 ? T('colorate sulla mappa') : w.dove);

function renderLista(aperti) {
  const host = $('#analisi-lista');
  host.replaceChildren();
  if (!aperti.length) {
    host.append(h('div', 'box ok', el('p', 'box-title', T('Nessun punto aperto')), el('p', 'small', T('Puoi passare al Confronto.'))));
  }
  ['high', 'mid', 'low'].forEach((sev) => {
    const membri = aperti.filter((a) => a.sev === sev);
    if (!membri.length) return;
    host.append(el('p', 'overline', `${SEV[sev].titolo} · ${membri.length}`));
    const ul = el('ul', 'punti');
    membri.forEach((w) => {
      const b = bottone(null, 'punto', () => apriPunto(w.id));
      b.append(el('span', `num ${w.sev}`, String(w.numero)),
        h('span', null, el('strong', null, w.title), el('em', null, [w.breve, doveBreve(w)].filter(Boolean).join(' · '))),
        el('span', 'muted', '›'));
      ul.append(h('li', null, b));
    });
    host.append(ul);
  });

  const archivio = [...state.risolti.entries()].map(([id, r]) => ({ id, ...r, tipo: 'risolto' }))
    .concat([...state.ignorati.entries()].map(([id, r]) => ({ id, ...r, tipo: 'ignorato' })));
  if (archivio.length) {
    const det = el('details', 'archivio');
    det.append(el('summary', null, T`Risolti e ignorati (${archivio.length})`));
    const ul = el('ul');
    archivio.forEach((r) => {
      const desc = r.tipo === 'risolto'
        ? T`Risolto ${daChi(r.da)}${r.prima && r.dopo ? ` · ${r.prima} → ${r.dopo}` : ''}${r.simulato ? T(' · simulato nell\'esempio') : ''}${r.manuale ? T(' · segnato a mano') : ''}`
        : r.motivo ? T`Ignorato: ${r.motivo}` : T('Ignorato, senza motivo');
      const li = h('li', null,
        el('span', `num ${r.tipo === 'risolto' ? 'done' : 'ign'}`, r.tipo === 'risolto' ? '✓' : '–'),
        h('span', null, el('strong', null, r.w?.title || T('Punto')), el('em', null, desc)));
      const puoRiaprire = r.tipo === 'ignorato' || r.manuale || (r.simulato === undefined && avvisi.some((a) => a.id === r.id));
      if (puoRiaprire) {
        li.append(bottone(T('Riapri'), 'btn ghost small', () => {
          (r.tipo === 'risolto' ? state.risolti : state.ignorati).delete(r.id);
          addHistory(T`Punto riaperto · ${r.w?.title || ''}`);
          renderBadge(); renderAnalisi();
        }));
      } else li.append(el('span'));
      ul.append(li);
    });
    det.append(ul);
    host.append(det);
  }

  host.append(h('div', 'lista-fine',
    el('p', 'micro', T('Misure sulla forma del pezzo, non una simulazione.')),
    bottone(T('Vai al Confronto'), `btn ${aperti.length ? 'ghost' : 'primary'}`, () => vaiTab('confronto'))));
}

function apriPunto(id, { vai = true } = {}) {
  const p = avvisi.find((x) => x.id === id);
  if (p && state.attivo !== id) annota(`Apre il punto ${p.numero ?? ''} · ${p.title}`);
  state.attivo = id;
  if (state.guida?.id !== id) state.guida = null;
  if (vai && state.tab !== 'analisi') vaiTab('analisi', { keepSheet: true });
  renderAnalisi();
  $('#workspace').scrollTop = 0;
}

$('#torna-punti').addEventListener('click', chiudiPunto);
function chiudiPunto() {
  state.attivo = null;
  state.guida = null;
  renderAnalisi();
}

// Il primo punto aperto dopo quello indicato
function prossimo(id) {
  const ap = puntiAperti();
  const i = ap.findIndex((x) => x.id === id);
  return ap[i + 1] || ap.find((x) => x.id !== id) || null;
}

function sezione(titolo, ...contenuto) {
  return h('section', 'det-sez', el('h3', null, titolo), ...contenuto);
}

// Contenuto a richiesta: resta chiuso finché non serve
function tendina(titolo, ...contenuto) {
  const d = el('details', 'tendina');
  d.append(el('summary', null, titolo), ...contenuto.filter(Boolean));
  return d;
}

function fontiCard(chiavi, origine) {
  const ul = el('ul', 'fonti-card');
  if (origine) ul.append(h('li', 'fonte interna', el('strong', null, T('Misura di CoForma')), el('span', null, origine)));
  pickSources(...chiavi).forEach((s) => {
    const li = h('li', 'fonte', el('strong', null, s.title), el('span', null, `${s.editore} · ${s.detail}`));
    if (s.usatoPer) li.append(el('span', null, T`Usata per: ${s.usatoPer} · affidabilità ${s.reliability}`));
    if (/^https:\/\//.test(s.url || '')) li.append(link(s.url, `${s.link} ↗`));
    ul.append(li);
  });
  return ul;
}

function renderDettaglio(w) {
  const host = $('#analisi-dettaglio');
  host.replaceChildren();
  host.className = 'dettaglio';

  // Punto già risolto (sparito dopo la rilettura) o segnato a mano: mostra l'esito
  const ris = state.risolti.get(state.attivo);
  if (!w || ris) {
    const r = ris || {};
    const box = h('section', 'box ok esito',
      el('p', 'box-title', T`Punto risolto ${daChi(r.da)}`),
      el('p', null, r.w?.title || ''),
      r.prima && r.dopo ? h('p', 'prima-dopo', el('span', null, r.prima), el('span', null, '→'), el('span', null, r.dopo)) : null,
      el('p', 'small', r.simulato ? T('Nell\'esempio è una simulazione: sul tuo pezzo CoForma lo verifica rileggendo il modello.') : r.manuale ? T('Segnato a mano: CoForma non l\'ha verificato sul modello.') : T('CoForma ha riletto il pezzo da Onshape e il punto non c\'è più.')));
    host.append(box);
    const p = prossimo(state.attivo);
    host.append(h('div', 'row', p ? bottone(T`Prossimo punto: ${p.numero}`, 'btn primary', () => apriPunto(p.id)) : bottone(T('Vai al Confronto'), 'btn primary', () => vaiTab('confronto'))));
    return;
  }

  const ign = state.ignorati.get(w.id);
  host.append(h('header', 'det-head',
    h('div', 'chips', el('span', `num ${w.sev}`, String(w.numero ?? '–')), el('span', `chip ${w.sev}`, SEV[w.sev].nome), ign ? el('span', 'chip', T('Ignorato')) : null),
    el('h2', 'h2', w.title),
    w.dove ? el('p', 'small muted', T`Dove: ${doveBreve(w)}`) : null));

  // Prima il problema e cosa fare; spiegazione, fonti e AI vengono dopo, a richiesta
  const inGuida = state.guida?.id === w.id;
  const cosaFare = sezione(T('Cosa puoi fare'), el('p', null, w.sintesi || ''));
  if (w.valore) cosaFare.append(bottone(w.valore.domanda, 'link', (e) => openSheet('valore', e.currentTarget, { id: w.id })));
  if (!inGuida) {
    // Il pulsante della guida sta subito sotto il titolo: si vede senza scorrere
    if (w.passi?.length) {
      host.append(bottone(w.comando ? T`Guidami con ${w.comando}` : T('Guidami passo per passo'), 'btn primary', () => {
        state.guida = { id: w.id, passo: 0, esito: null };
        addHistory(T`Guida avviata: ${w.comando || 'passi'} sul punto ${w.numero}`);
        renderAnalisi();
        $('#analisi-dettaglio .stepper')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }));
    }
    host.append(sezione(T('Cosa succede'), el('p', null, w.cosa)), cosaFare);
  }

  // Guida al comando: passo per passo, oppure il promemoria se il comando è già noto
  if (inGuida) host.append(stepper(w));
  else if (w.comando && memoria.comandi.includes(w.comando) && w.passi?.length) {
    const ol = el('ol', 'passi-ricordo');
    w.passi.forEach((p) => ol.append(el('li', null, p.t)));
    host.append(h('section', 'box info', el('p', 'box-title', T`Hai già usato ${w.comando}: ecco solo il promemoria`), ol));
  }

  const azioni = el('div', 'det-azioni');
  if (w.facce?.length || w.spigoli?.length || w.pin) azioni.append(bottone(T('Mostra dove in Onshape'), 'btn ghost small', () => mostraInOnshape(w)));
  azioni.append(bottone(T('Segna come sistemato'), 'btn ghost small', () => segnaSistemato(w)));
  if (ign) {
    azioni.append(bottone(T('Riapri il punto'), 'btn ghost small', () => { state.ignorati.delete(w.id); addHistory(T`Punto ${w.numero} riaperto`); renderBadge(); renderAnalisi(); }));
  } else {
    azioni.append(bottone(T('Ignora'), 'btn ghost small', (e) => openSheet('ignora', e.currentTarget, { id: w.id })));
  }
  host.append(azioni);

  if (inGuida) host.append(tendina(T('Il problema in breve'), el('p', null, w.cosa), el('p', null, w.sintesi || '')));
  host.append(tendina(T('Perché conta'), el('p', null, w.perche)));
  host.append(tendina(T('Fonti e incertezza'),
    w.incertezza ? el('p', 'small', T`Incertezza ${w.incertezza.testo}`) : null,
    fontiCard(w.fonti || [], w.origine)));

  // Approfondimento con l'AI (quella della chiave salvata): si continua nella Chat
  // La persona scrive cosa non le è chiaro; il riassunto del punto parte comunque insieme
  const domanda = el('textarea', 'approfondisci-testo');
  domanda.id = `approfondisci-${w.numero ?? 'x'}`;
  domanda.rows = 2;
  domanda.maxLength = 400;
  domanda.placeholder = T('Cosa non ti è chiaro? Es. «perché proprio 45°?», «dove trovo Smusso?»');
  domanda.value = bozzeDomanda.get(w.id) || '';
  domanda.addEventListener('input', () => bozzeDomanda.set(w.id, domanda.value));
  const etichetta = el('label', 'sr-only', T('Cosa non ti è chiaro di questo punto'));
  etichetta.htmlFor = domanda.id;
  const spunti = h('div', 'chips approfondisci-spunti', ...[
    T('Non capisco perché è un problema'),
    T('Come lo faccio in Onshape?'),
    T('Fammi un esempio concreto'),
    T('Da dove viene questo numero?'),
  ].map((t) => bottone(t, 'suggest', () => { domanda.value = t; bozzeDomanda.set(w.id, t); domanda.focus(); })));
  const invia = () => { const q = domanda.value.trim(); bozzeDomanda.delete(w.id); approfondisci(w, q); };
  domanda.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); invia(); } });
  const ai = tendina(T`Non ti è chiaro? Chiedi ${aNomeAI()}`,
    etichetta, domanda, spunti,
    h('div', 'row', bottone(T`Chiedi ${aNomeAI()}`, 'btn primary small', invia)));
  ai.classList.add('approfondisci');
  ai.open = Boolean(domanda.value); // una domanda iniziata resta in vista
  host.append(ai);
}
const bozzeDomanda = new Map(); // domanda scritta ma non ancora mandata, per punto

function stepper(w) {
  const g = state.guida;
  const n = w.passi.length;
  const passo = w.passi[Math.min(g.passo, n - 1)];
  const ultimo = g.passo >= n - 1;
  const box = el('section', 'stepper');
  const barra = el('div', 'passi-barra');
  for (let i = 0; i < n; i++) barra.append(el('i', i <= g.passo ? 'on' : null));
  const info = bottone('i', 'info-btn', (e) => openSheet('guidaOnshape', e.currentTarget, { id: w.id }));
  info.setAttribute('aria-label', T('Come funziona la guida e dove trovi i comandi in Onshape'));
  info.title = T('Come funziona la guida');
  box.append(h('div', 'stepper-head', h('span', 'passo-n', el('span', 'overline', T`Passo ${g.passo + 1} di ${n}`), info)), barra);
  box.append(el('p', 'passo-t', passo.t));
  if (passo.d) box.append(el('p', 'small', passo.d));
  if (passo.sel) box.append(bottone(passo.sel === 'EDGE' ? T('Mostrami lo spigolo in Onshape') : T('Mostrami la faccia in Onshape'), 'btn ghost small', () => mostraInOnshape(w, { solo: passo.sel })));
  if (w.suggerimento && g.passo > 0 && !ultimo) box.append(h('div', 'box neutral', h('p', 'small', h('strong', null, T('Suggerimento: ')), w.suggerimento)));

  if (g.esito) {
    const e = g.esito;
    const tono = e.tipo === 'ancora' ? 'warn' : e.tipo === 'errore' ? 'danger' : 'neutral';
    const esito = h('div', `box ${tono} esito`, el('p', 'box-title', e.titolo), el('p', 'small', e.testo));
    if (e.tipo !== 'errore' || !Onshape.ctx.documentId) esito.append(bottone(T('Segna come sistemato'), 'btn ghost small', () => segnaSistemato(w)));
    if (e.tipo === 'ancora') esito.append(bottone(T('Rivedi i passi'), 'link', () => { g.passo = 0; g.esito = null; renderAnalisi(); }));
    box.append(esito);
  }

  const azioni = el('div', 'stepper-azioni');
  azioni.append(bottone(T('Interrompi'), 'btn ghost small', () => { state.guida = null; renderAnalisi(); }));
  const nav = el('div', 'row');
  if (g.passo > 0) nav.append(bottone(T('← Indietro'), 'btn ghost small', () => { g.passo -= 1; g.esito = null; renderAnalisi(); }));
  if (ultimo) {
    const b = bottone(apiLoading ? T('Rileggo il pezzo…') : T('Ho fatto: ricontrolla'), 'btn primary small', () => ricontrollaPunto(w));
    b.disabled = apiLoading;
    nav.append(b);
  } else {
    nav.append(bottone(T('Avanti →'), 'btn primary small', () => { annota(`Guida del punto ${w.numero ?? ''}: fatto il passo ${g.passo + 1} di ${n} («${passo.t.slice(0, 90)}»)`); g.passo += 1; renderAnalisi(); }));
  }
  azioni.append(nav);
  box.append(azioni);
  return box;
}

// Rilegge il pezzo e dice se il punto è risolto, con la misura prima → dopo
async function ricontrollaPunto(w) {
  const g = state.guida;
  if (!Onshape.ctx.documentId) {
    g.esito = { tipo: 'anteprima', titolo: T('Nell\'esempio non posso rileggere il pezzo'), testo: T('Sul tuo pezzo in Onshape il controllo è automatico. Qui, se hai provato il comando, puoi segnarlo come sistemato a mano.') };
    renderAnalisi();
    return;
  }
  renderAnalisi();
  await loadModel({ rileggi: true, silenzioso: true, attribuisci: false });
  if (Onshape.api.errore) {
    g.esito = { tipo: 'errore', titolo: T('Non sono riuscito a rileggere il pezzo'), testo: T`${Onshape.api.errore} Riprova; se il server è spento puoi segnarlo a mano.` };
    renderAnalisi();
    return;
  }
  const ancora = ancoraPresente(w);
  const mod = Onshape.api.modello;
  const quando = T`Controllato su Onshape alle ${oraSec(mod?.controllato || Date.now())}. `;
  if (ancora) {
    const invariato = mod?.invariato
      ? T('In Onshape il pezzo non è cambiato dall\'ultima lettura: il comando non è stato confermato con ✓, oppure è in un altro Part Studio. ')
      : T('Il pezzo è cambiato, ma questo punto c\'è ancora. ');
    g.esito = { tipo: 'ancora', titolo: T`Punto ${w.numero}: ancora da sistemare`, testo: T`${quando}${invariato}${ancora.misura?.etichetta ? T`${ancora.misura.etichetta}: ora ${ancora.misura.prima}. ` : ''}${ancora.breve ? `${ancora.breve[0].toUpperCase()}${ancora.breve.slice(1)}. ` : ''}Controlla il comando e riprova.` };
    if (ancora.id !== w.id) { state.attivo = ancora.id; state.guida = { ...g, id: ancora.id }; }
    addHistory(T`Ricontrollo del punto ${w.numero}: ancora da sistemare`, 'coforma');
    renderAnalisi();
    return;
  }
  const dopo = misuraDopo(w);
  state.risolti.set(w.id, { numero: w.numero, w, da: 'te', prima: w.misura?.prima, dopo, quando: new Date() });
  if (w.comando && !memoria.comandi.includes(w.comando)) { memoria.comandi.push(w.comando); salvaMemoria(); }
  state.guida = null;
  addHistory(T`Punto ${w.numero} risolto da te · ${w.title}${w.misura?.prima && dopo ? ` (${w.misura.prima} → ${dopo})` : ''}`, 'tu');
  toast(T`Punto ${w.numero} risolto`, { bubble: true });
  renderBadge();
  renderAnalisi();
  renderVincoli();
}

function ancoraPresente(w) {
  const suoi = new Set([...(w.facce || []), ...(w.spigoli || [])]);
  return avvisi.find((a) => a.problema.tipo === w.problema.tipo
    && (a.id === w.id || [...(a.facce || []), ...(a.spigoli || [])].some((x) => suoi.has(x)))) || null;
}

function misuraDopo(w) {
  const dati = Onshape.api.analisi;
  const t = w.problema.tipo;
  if (['parete', 'boss', 'radice'].includes(t) && dati) {
    const m = (w.facce || []).map((id) => Analisi.spessoreFaccia(dati, id)).filter(Number.isFinite);
    if (m.length) return mmT(Math.min(...m));
  }
  if (t === 'denti' || t === 'radice' || t === 'spigoli') return T('raccordo presente');
  if (t === 'sbalzo') return T('sotto 45°');
  return T('sistemato');
}

function segnaSistemato(w) {
  state.risolti.set(w.id, { numero: w.numero, w, da: 'te', manuale: true, prima: w.misura?.prima, quando: new Date() });
  state.ignorati.delete(w.id);
  state.guida = null;
  addHistory(T`Punto ${w.numero} segnato come sistemato · ${w.title}`, 'tu');
  renderBadge();
  renderAnalisi();
  renderVincoli();
}

$('#ricontrolla-tutto').addEventListener('click', () => loadModel({ rileggi: true }));

// «Mostra dove in Onshape»: porta la vista vicino al punto.
// - Nella mappa di CoForma la vista si avvicina e gira verso il punto.
// - In Onshape le facce e gli spigoli del punto vengono evidenziati (requestSelectionHighlight):
//   Onshape non permette a un'app di muovere la sua vista, quindi CoForma dice come
//   avvicinarsi con un clic (selezione + «Zoom to selection»).
// solo: 'FACE' o 'EDGE' per mostrare solo quel tipo (passo della guida)
async function mostraInOnshape(w, { solo = null } = {}) {
  if (!w) return;
  const facce = solo === 'EDGE' ? [] : (w.facce || []);
  const spigoli = solo === 'FACE' ? [] : (w.spigoli || []);
  annota(`Chiede di vedere in Onshape il punto ${w.numero ?? ''} · ${w.title}`);
  // La mappa di CoForma: subito, anche fuori da Onshape
  const m = mappe.analisi ? await mappe.analisi : null;
  m?.inquadra?.(w.pin || null);
  $('#mappa')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  const cosa = spigoli.length && !facce.length
    ? (spigoli.length > 1 ? T('gli spigoli evidenziati') : T('lo spigolo evidenziato'))
    : facce.length > 1 ? T('le facce evidenziate') : T('la faccia evidenziata');
  const consiglio = T`clicca ${cosa}, poi tasto destro → Zoom su selezione`;
  if (Onshape.linked && Onshape.highlight({ facce, spigoli })) {
    toast(T`Punto ${w.numero ?? ''} evidenziato in Onshape: per avvicinarti ${consiglio}`, { bubble: true, durata: 6000 });
    return;
  }
  if (Onshape.hosted) {
    toast(T`Punto ${w.numero ?? ''}${w.dove ? ` (${w.dove})` : ''}: guardalo nella mappa di CoForma e cerca la stessa zona in Onshape`, { bubble: true, durata: 6000 });
    return;
  }
  toast(inEsempio() ? T('Nell\'esempio la vista si avvicina solo nella mappa di CoForma') : T('La mappa di CoForma si è avvicinata al punto'));
}

// Chiede a Onshape di far selezionare uno spigolo o una faccia (solo con l'app registrata)
async function selectInOnshape(entity) {
  const what = entity === 'EDGE' ? T('lo spigolo') : T('la faccia');
  if (Onshape.hosted) {
    toast(T`Seleziona ${what} nel modello di Onshape: guarda il punto colorato sulla mappa`, { bubble: true });
    return null;
  }
  if (!Onshape.linked) {
    toast(T`In Onshape ora selezioneresti ${what}`);
    return null;
  }
  toast(T`Seleziona ${what} nel modello`);
  const result = await Onshape.request('requestSelection', { entityTypeSpecifier: [entity], requiredSelectionCount: 1 });
  toast(result ? T('Selezione ricevuta da Onshape') : T('Onshape non ha risposto alla selezione'));
  return result;
}

/* —— Mappe 3D (si caricano solo quando servono) —— */
let modMappa = null;
const mappe = {};
function mappa(nome, hostSel, onPick) {
  if (!modMappa) modMappa = import('./mappa.js').catch(() => null);
  if (!mappe[nome]) {
    mappe[nome] = modMappa.then((m) => {
      if (!m) return null;
      try { return m.crea($(hostSel), onPick); } catch { return null; } // WebGL non disponibile
    });
  }
  return mappe[nome];
}

let ultimoInquadrato = null;
async function aggiornaMappa() {
  const dati = datiPezzo();
  const note = $('#mappa-note');
  if (!dati) {
    $('#mappa').replaceChildren(el('div', 'mappa-vuota', T('La mappa compare quando CoForma legge un pezzo.')));
    note.textContent = '';
    return;
  }
  const m = await mappa('analisi', '#mappa', (id) => apriPunto(id));
  if (!m) { note.textContent = T('Mappa non disponibile in questo browser'); return; }
  const visibili = avvisi.filter((a) => aperto(a) || a.id === state.attivo);
  m.mostra(dati, visibili, state.attivo);
  if (state.attivo !== ultimoInquadrato) {
    ultimoInquadrato = state.attivo;
    m.inquadra?.(attivo()?.pin || null);
  }
  m.scala(state.scala ? memoria.pxMm : null);
  note.textContent = state.scala ? T`Scala 1:1 · calibrata su una carta da 85,6 mm` : T('Trascina per ruotare · tocca un numero');
}

$('#scala11').addEventListener('click', (e) => {
  if (!state.scala && !memoria.pxMm) { openSheet('calibra', e.currentTarget); return; }
  state.scala = !state.scala;
  e.currentTarget.setAttribute('aria-pressed', String(state.scala));
  $('#mappa').classList.toggle('is-scala', state.scala);
  aggiornaMappa();
});

/* —— Confronto: un parametro alla volta, con le decisioni fissate —— */
const NODI = [
  { k: 'materiale', nome: T('Materiale'), tipo: 'scelta', valori: Object.keys(MATERIALI) },
  { k: 'riempimento', nome: T('Riempimento'), tipo: 'range', min: 10, max: 100, step: 5, unita: '%' },
  { k: 'perimetri', nome: T('Perimetri'), tipo: 'passi', min: 2, max: 6 },
];

function volumeAttuale() {
  const info = infoPezzo();
  return info.volume ? info.volume + (state.scelta?.modo === 'simulata' ? state.scelta.volumeAgg || 0 : 0) : null;
}

function renderConfronto() {
  const pronto = Boolean(state.scelta && state.profilo);
  $('#confronto-vuoto').hidden = pronto;
  $('#confronto-pieno').hidden = !pronto;
  if (!pronto || state.tab !== 'confronto') return;

  const diversi = NODI.filter((n) => state.prova[n.k] !== state.profilo[n.k]);
  $('#fissate').textContent = T`Ora usi ${profiloNome(state.profilo)} (strategia ${state.scelta.id}). Cambia un'opzione e vedi quanto cambiano tempo, materiale, costo e robustezza. Il modello non cambia.`;

  const nodi = $('#nodi');
  nodi.replaceChildren();
  NODI.forEach((n) => {
    const box = el('div', 'nodo');
    const valore = state.prova[n.k];
    const diverso = valore !== state.profilo[n.k];
    const info = bottone('i', 'info-btn', (e) => openSheet('opzione', e.currentTarget, { k: n.k }));
    info.setAttribute('aria-label', T`Cosa sono: ${n.nome.toLowerCase()}`);
    info.title = T('A cosa serve');
    box.append(h('div', 'nodo-head', h('span', 'nodo-nome', el('strong', null, n.nome), info), el('span', 'small muted', diverso ? T`ora: ${state.profilo[n.k]}${n.unita || ''}` : '')));
    if (n.tipo === 'scelta') {
      // Prima il bisogno, poi i materiali che lo coprono
      const filtro = el('select');
      filtro.id = 'bisogno';
      Object.entries({ '': T('Tutti i materiali'), ...BISOGNI }).forEach(([k, t]) => { const o = el('option', null, t); o.value = k; filtro.append(o); });
      filtro.value = state.bisogno;
      filtro.addEventListener('change', () => { state.bisogno = filtro.value; annota(`Confronto: cerca un materiale per «${BISOGNI[state.bisogno] || 'tutti'}»`); renderConfronto(); $('#bisogno').focus(); });
      box.append(h('label', 'field', el('span', 'small muted', T('Cosa ti serve?')), filtro));
      const seg = el('div', 'materiali');
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-label', n.nome);
      n.valori.filter((v) => !state.bisogno || MATERIALI[v].bisogni.includes(state.bisogno)).forEach((v) => {
        const b = bottone(v, null, () => { state.prova[n.k] = v; annota(`Confronto: prova ${n.k} = ${v}`); renderConfronto(); });
        b.setAttribute('aria-pressed', String(v === valore));
        seg.append(b);
      });
      const m = MATERIALI[valore];
      box.append(seg, h('p', 'small', h('strong', null, `${m.nome}: `), `${m.adatto} `, el('span', 'muted', m.attenzione)));
    } else if (n.tipo === 'range') {
      const r = el('input');
      Object.assign(r, { type: 'range', min: n.min, max: n.max, step: n.step, value: valore });
      r.setAttribute('aria-label', n.nome);
      const out = el('span', 'small mono', `${valore}${n.unita}`);
      r.addEventListener('input', () => { out.textContent = `${r.value}${n.unita}`; });
      r.addEventListener('change', () => { state.prova[n.k] = Number(r.value); annota(`Confronto: prova ${n.k} = ${r.value}`); renderConfronto(); });
      box.append(h('div', 'row', r, out));
    } else {
      const meno = bottone('−', null, () => { state.prova[n.k] = Math.max(n.min, valore - 1); annota(`Confronto: prova ${n.k} = ${state.prova[n.k]}`); renderConfronto(); });
      const piu = bottone('+', null, () => { state.prova[n.k] = Math.min(n.max, valore + 1); annota(`Confronto: prova ${n.k} = ${state.prova[n.k]}`); renderConfronto(); });
      meno.setAttribute('aria-label', T`Meno ${n.nome.toLowerCase()}`);
      piu.setAttribute('aria-label', T`Più ${n.nome.toLowerCase()}`);
      meno.disabled = valore <= n.min;
      piu.disabled = valore >= n.max;
      box.append(h('div', 'stepper-num', meno, el('output', null, String(valore)), piu));
    }
    nodi.append(box);
  });

  // Tabella attuale / prova
  const info = infoPezzo();
  const base = { volume: volumeAttuale(), area: info.area, altezza: info.altezza };
  const a = base.volume ? stimaStampa(base, state.profilo, state.profilo.materiale) : null;
  const p = base.volume ? stimaStampa(base, state.prova, state.prova.materiale) : null;
  const tbody = $('#tabella tbody');
  tbody.replaceChildren();
  const righe = [
    [T('Tempo di stampa'), (s) => fmtMin(s.minuti), (s) => s.minuti, false],
    [T('Materiale'), (s) => `${Math.round(s.grammi)} g`, (s) => s.grammi, false],
    [T('Costo'), (s) => euro(s.costo), (s) => s.costo, false],
    [T('Robustezza (indice)'), (s) => fmtRob(s), (s) => s.robustezza, true],
  ];
  righe.forEach(([nome, fmt, val, piuMeglio]) => {
    const tr = el('tr');
    tr.append(el('td', null, nome), el('td', null, a ? fmt(a) : '—'));
    const td = el('td');
    td.append(el('strong', null, p ? fmt(p) : '—'));
    if (a && p && val && val(a) != null && val(p) != null) {
      const d = val(p) - val(a);
      const rel = val(a) ? d / val(a) : 0;
      if (Math.abs(rel) >= 0.01) {
        const meglio = piuMeglio ? d > 0 : d < 0;
        td.append(el('span', `delta ${meglio ? 'meglio' : 'peggio'}`, `${d > 0 ? '+' : ''}${Math.round(rel * 100)}%`));
      } else td.append(el('span', 'delta pari', T('uguale')));
    }
    tr.append(td);
    tbody.append(tr);
  });
  if (!a) tbody.append(h('tr', null, h('td', null, T('Per stimare tempo e peso serve il volume del pezzo.'))));

  // Perché cambia
  const perche = $('#perche-cambia');
  const frasi = [];
  diversi.forEach((n) => {
    if (n.k === 'materiale') frasi.push(MATERIALI[state.prova.materiale].perche);
    if (n.k === 'riempimento') frasi.push(state.prova.riempimento > state.profilo.riempimento ? T('Più riempimento: più materiale dentro al pezzo, quindi più peso e tempo; la robustezza cresce meno che in proporzione.') : T('Meno riempimento: pezzo più leggero e veloce, ma più debole dentro.'));
    if (n.k === 'perimetri') {
      const soglia = Analisi.sogliePer(state.prova).parete;
      frasi.push(T`${state.prova.perimetri > state.profilo.perimetri ? T('Più') : T('Meno')} perimetri: ogni parete ha ${state.prova.perimetri} linee da 0,4 mm. Con questa prova CoForma consiglierebbe pareti da almeno ${mmT(soglia)}: se la usi, l'Analisi si aggiorna.`);
    }
  });
  perche.replaceChildren(el('p', 'box-title', T('Perché cambia')), el('p', 'small', frasi.join(' ')));
  // Senza modifiche non c'è niente da confrontare: la seconda colonna compare con la prima modifica
  perche.hidden = !diversi.length;
  $('#tabella').classList.toggle('senza-prova', !diversi.length);
  $('#prova-reset').hidden = !diversi.length;
  $('#usa-prova').hidden = !diversi.length;

  aggiornaSpessori();
}

async function aggiornaSpessori() {
  if (!$('#spessori').open) return;
  const dati = datiPezzo();
  const leg = $('#legenda-spessori');
  const soglia = Analisi.sogliePer(state.prova).parete;
  const critico = Analisi.SOGLIE.critico;
  leg.replaceChildren(
    h('li', null, el('i', null), T`sotto ${mmT(critico)}`),
    h('li', null, el('i', null), T`sotto ${mmT(soglia)} (${state.prova.perimetri} perimetri)`),
    h('li', null, el('i', null), T('oltre: più scuro = più spesso')),
  );
  const [c1, c2, c3] = $$('i', leg);
  c1.style.background = '#d64545'; c2.style.background = '#e39a2d'; c3.style.background = 'linear-gradient(90deg,#bfe6eb,#08808f)';
  if (!dati) {
    $('#mappa-spessori').replaceChildren(el('div', 'mappa-vuota', T('La mappa degli spessori compare quando CoForma legge un pezzo.')));
    return;
  }
  const m = await mappa('spessori', '#mappa-spessori', () => {});
  if (!m) return;
  m.spessori(dati, Analisi.spessori(dati), { critico, soglia });
}

$('#spessori').addEventListener('toggle', () => { if (state.profilo) aggiornaSpessori(); });
$('#prova-reset').addEventListener('click', () => {
  if (!state.profilo) return;
  state.prova = { ...state.profilo };
  renderConfronto();
});
$('#usa-prova').addEventListener('click', () => {
  const prima = profiloNome(state.profilo);
  state.profilo = { ...state.prova };
  addHistory(T`Profilo cambiato nel Confronto: ${prima} → ${profiloNome(state.profilo)}`, 'tu');
  toast(T`Ora stampi in ${profiloNome(state.profilo)}`, { durata: 4000 });
  ricalcola();
  renderVincoli();
});
$('#procedi').addEventListener('click', (e) => openSheet('export', e.currentTarget));

/* —— Pop-up da destra —— */
let lastOpener = null;

function closeSheet() {
  if ($('#sheet').hidden) return;
  $('#sheet').hidden = true;
  $('#sheet-backdrop').hidden = true;
  lastOpener?.focus?.();
}

function sheetShell({ eyebrow, title, chat = false }) {
  $('#sheet-eyebrow').textContent = eyebrow;
  $('#sheet-title').textContent = title;
  $('#sheet-actions').replaceChildren();
  const body = $('#sheet-body');
  body.replaceChildren();
  body.classList.toggle('is-chat', chat);
  return body;
}

const SHEETS = {
  aiuto() {
    const body = sheetShell({ eyebrow: 'CoForma', title: T('Come funziona') });
    const passi = el('ol', 'lista');
    [
      T('Vincoli: scegli l\'uso del pezzo e quanto contano resistenza, velocità ed estetica.'),
      T('Strategie: CoForma ne propone tre. Con «Applica al modello» aggiunge in Onshape le funzioni Sposta faccia indicate; puoi annullare.'),
      T('Analisi: i punti da guardare, numerati sulla mappa. I comandi li fai tu in Onshape, con la guida passo per passo; poi CoForma ricontrolla.'),
      T('Confronto: provi materiale, riempimento e perimetri uno alla volta e vedi tempo, peso, costo e robustezza stimati.'),
      T('Esportazione: il report delle decisioni in PDF e lo STL per la stampante.'),
    ].forEach((t) => passi.append(el('li', null, t)));
    body.append(h('section', 'sheet-sez', el('h3', null, T('I passi')), passi));
    body.append(h('section', 'box info', el('p', 'box-title', T('Quando cambia il modello')), el('p', 'small', T('Solo quando applichi una strategia, e resta scritto in Decisioni. I comandi dell\'Analisi li fai tu in Onshape.'))));
    const modi = el('ul', 'lista');
    [
      [T('App registrata'), T('dentro Onshape: legge il pezzo, può chiedere di selezionare spigoli e facce.')],
      [T('Estensione del browser'), T('sopra Onshape: legge il pezzo; la selezione la fai a mano.')],
      [T('Anteprima'), T('fuori da Onshape: lavora sull\'ingranaggio d\'esempio e simula le modifiche.')],
    ].forEach(([k, v]) => modi.append(h('li', null, h('strong', null, `${k}: `), v)));
    body.append(h('section', 'sheet-sez', el('h3', null, T('Dove gira')), modi));
    body.append(el('p', 'micro', T('Le misure sono stime sulla forma del pezzo, non simulazioni. Tempo, peso e costo valgono ±25%.')));
  },

  // Il pallino «i» della guida: come funziona la guida e dove sono le cose in Onshape
  guidaOnshape({ id }) {
    const w = avvisi.find((a) => a.id === id);
    const body = sheetShell({ eyebrow: w?.numero ? T`Punto ${w.numero}` : T('Guida'), title: T('Come funziona la guida') });
    body.append(el('p', null, T('La guida ti accompagna nel comando di Onshape che sistema questo punto. I comandi li fai tu nel modello; CoForma ti dice dove agire e alla fine ricontrolla il pezzo.')));

    const zone = el('ul', 'lista');
    [
      [T('Barra dei comandi'), T('in alto, sopra il modello: Schizzo, Estrusione, Raccordo, Smusso, Sposta faccia… Passa sopra un\'icona per leggerne il nome.')],
      [T('Elenco Funzioni'), T('la colonna a sinistra: l\'elenco di tutto quello che è stato fatto sul pezzo, in ordine. Ogni comando confermato finisce in fondo; anche le modifiche di una strategia (si chiamano «CoForma …»).')],
      [T('Area grafica'), T('al centro, il pezzo in 3D: qui clicchi spigoli e facce da selezionare.')],
      [T('Pannello di CoForma'), T('a destra. Lo apri e lo chiudi dall\'icona di CoForma nella barra stretta sul bordo destro.')],
      [T('Schede in basso'), T('Part Studio (dove si modella il pezzo) e Assembly. CoForma legge il Part Studio aperto.')],
    ].forEach(([k, v]) => zone.append(h('li', null, h('strong', null, `${k}: `), v)));
    body.append(h('section', 'sheet-sez', el('h3', null, T('Dove sono le cose in Onshape')), zone));

    const muovi = el('ul', 'lista');
    [
      T('Ruota il pezzo: tieni premuto il tasto destro e trascina.'),
      T('Sposta la vista: tieni premuta la rotella (o il tasto centrale) e trascina.'),
      T('Zoom: rotella del mouse.'),
      T('Seleziona: clic su uno spigolo o una faccia; i clic successivi aggiungono altri elementi. Clic nel vuoto per togliere la selezione.'),
      T('«Mostrami lo spigolo/la faccia in Onshape» lo evidenzia nel modello; se non lo vedi, tasto destro sul modello → Zoom su selezione.'),
    ].forEach((t) => muovi.append(el('li', null, t)));
    body.append(h('section', 'sheet-sez', el('h3', null, T('Muoverti nel modello')), muovi));

    const comando = el('ol', 'lista');
    [
      T`Clic sul comando nella barra in alto${w?.comando ? T` (per questo punto: ${w.comando})` : ''}. Si apre la sua finestra sopra il modello.`,
      T('Con la finestra aperta, clicca nel modello gli spigoli o le facce che indica il passo, poi scrivi la misura.'),
      T('Conferma con la spunta verde ✓ in alto nella finestra. Il comando compare in fondo all\'elenco Funzioni.'),
      T('Hai sbagliato? Ctrl+Z (⌘Z su Mac), oppure tasto destro sulla funzione nell\'elenco Funzioni → Elimina.'),
    ].forEach((t) => comando.append(el('li', null, t)));
    body.append(h('section', 'sheet-sez', el('h3', null, T('Fare un comando')), comando));

    const pannello = el('ul', 'lista');
    [
      [T('Passo 1 di 5'), T('dove sei nella guida; la barra sotto mostra i passi fatti.')],
      [T('Avanti / Indietro'), T('passano da un passo all\'altro, senza cambiare il modello.')],
      [T('Ho fatto: ricontrolla'), T('l\'ultimo passo: CoForma rilegge il pezzo da Onshape e ti dice se il punto è risolto.')],
      [T('Interrompi'), T('chiude la guida; il punto resta aperto nell\'Analisi.')],
    ].forEach(([k, v]) => pannello.append(h('li', null, h('strong', null, `${k}: `), v)));
    body.append(h('section', 'sheet-sez', el('h3', null, T('Nel pannello di CoForma')), pannello));
  },

  ai() {
    const AI = window.CoFormaAI;
    const body = sheetShell({ eyebrow: 'Chat', title: T('Impostazioni AI') });
    if (!AI) {
      body.innerHTML = '<p class="help">La modalità AI non è disponibile in questa pagina: il modulo <code>ai.js</code> non si è caricato. Apri CoForma dall\'estensione o da <code>node server.js</code>, non dal file.</p>';
      Lingua.traduciNodo(body);
      return;
    }
    body.innerHTML = `
      <p class="help">In <strong>AI libera</strong> la Chat usa l'AI della chiave che salvi qui: <strong>Claude</strong> (Anthropic), <strong>ChatGPT</strong> (OpenAI) o <strong>Gemini</strong> (Google). Risponde a qualsiasi domanda sul pezzo, cita le fonti, sa già cosa hai fatto nel pannello e può usarlo per te (cambiare scheda, priorità, uso, provare un materiale nel Confronto…). Non applica strategie, non modifica il modello e non esporta al posto tuo.</p>
      <div class="pane">
        <p class="pane-title">Modalità</p>
        <div data-slot="switch"></div>
        <p class="micro">Demo guidata: risposte preparate, uguali per tutti, utile per i test di usabilità. AI libera: risposte generate, ogni volta diverse.</p>
      </div>
      <div class="pane">
        <p class="pane-title">Chiave API</p>
        <p class="help" id="key-state"></p>
        <label class="field">
          <span>Nuova chiave (Claude «sk-ant-…», ChatGPT «sk-…» o Gemini «AIza…»)</span>
          <input type="password" id="key-input" autocomplete="off" spellcheck="false" placeholder="sk-ant-…  ·  sk-…  ·  AIza…">
        </label>
        <div class="row-actions">
          <button type="button" class="btn primary" id="key-save">Verifica e salva</button>
          <button type="button" class="btn ghost" id="key-clear">Rimuovi chiave</button>
        </div>
        <p class="micro" id="key-msg" role="status" aria-live="polite"></p>
        <p class="micro" data-slot="chiave"></p>
      </div>`;
    Lingua.traduciNodo(body);
    const dove = Onshape.hosted ? T('memoria dell\'estensione') : T('memoria di questa pagina');
    const modelli = AI.PROVIDERS.map((p) => `${p.nome} → ${p.modello}`).join(' · ');
    $('[data-slot="chiave"]', body).textContent = T`La chiave si crea su console.anthropic.com (Claude), platform.openai.com (ChatGPT) o aistudio.google.com (Gemini). Resta solo in questo browser (${dove}): non va mai condivisa né messa nel codice. Si paga a consumo sul tuo account; un messaggio della chat costa in genere qualche centesimo. Modelli usati: ${modelli}.`;
    $('[data-slot="switch"]', body).append(modeSwitch({ inSettings: true }));
    const syncKey = () => {
      $('#key-state', body).textContent = AI.hasKey ? T`Chiave salvata: ${AI.maskedKey()} · ${AI.provider?.nome || 'AI'} (${AI.provider?.azienda || '—'})` : T('Nessuna chiave salvata.');
      $('#key-clear', body).disabled = !AI.hasKey;
    };
    AI.ready.then(syncKey);
    syncKey();
    $('#key-save', body).addEventListener('click', async (e) => {
      const button = e.currentTarget; // dopo un await e.currentTarget non c'è più
      const key = $('#key-input', body).value.trim();
      const msg = $('#key-msg', body);
      if (!key) { msg.textContent = T('Incolla prima la chiave.'); return; }
      button.disabled = true;
      const quale = AI.riconosci(key);
      if (!quale) { msg.textContent = T('Non riconosco questa chiave: deve iniziare con «sk-ant-» (Claude), «sk-» (ChatGPT) o «AIza» (Gemini).'); return; }
      msg.textContent = T`Chiave di ${quale.nome} (${quale.azienda}): la verifico con una richiesta di prova…`;
      const res = await AI.testKey(key);
      button.disabled = false;
      if (!res.ok) { msg.textContent = res.text; return; }
      await AI.saveKey(key);
      await AI.setMode('ai');
      $('#key-input', body).value = '';
      msg.textContent = T`Chiave di ${AI.provider?.nome} valida e salvata. Chat in modalità AI libera.`;
      renderAnalisi();
      syncKey();
      $('[data-slot="switch"]', body).replaceChildren(modeSwitch({ inSettings: true }));
      syncChatHead();
    });
    $('#key-clear', body).addEventListener('click', async () => {
      await AI.clearKey();
      await AI.setMode('demo');
      $('#key-msg', body).textContent = T('Chiave rimossa. Chat tornata in demo guidata.');
      syncKey();
      $('[data-slot="switch"]', body).replaceChildren(modeSwitch({ inSettings: true }));
      syncChatHead();
    });
  },

  strategia({ id }) {
    const s = strategie.find((x) => x.id === id);
    if (!s) return;
    const body = sheetShell({ eyebrow: T`Strategia ${s.id}${s.consigliata ? T(' · consigliata') : ''}`, title: s.nome });
    const applicata = state.scelta?.id === s.id;
    const sel = bottone(applicata ? T('Già scelta') : etichettaApplica(s), 'btn primary small', () => seleziona(s.id));
    sel.disabled = applicata || Boolean(state.applicando);
    $('#sheet-actions').append(sel);

    const lista = (voci) => { const ul = el('ul', 'lista'); voci.forEach((v) => ul.append(el('li', null, v))); return ul; };
    body.append(h('section', 'sheet-sez', el('h3', null, T('Cosa propone')), el('p', null, s.cosa)));
    body.append(h('section', 'sheet-sez', el('h3', null, T('Perché per te')), el('p', null, s.perche)));
    body.append(h('section', 'sheet-sez', el('h3', null, T('Pro')), lista(s.pro)));
    body.append(h('section', 'sheet-sez', el('h3', null, T('Contro')), lista(s.contro.length ? s.contro : [T('Nessun contro evidente con le tue priorità.')])));
    if (s.stima) body.append(h('section', 'sheet-sez', el('h3', null, T('Stime')), el('p', null, T`~${fmtMin(s.stima.minuti)} · ~${Math.round(s.stima.grammi)} g di ${s.profilo.materiale} · ~${euro(s.stima.costo)} · robustezza ${fmtRob(s.stima)}`), el('p', 'small muted', s.incertezza)));
    body.append(tendina(T('Fonti'), fontiCard(['strategie', 'perimetri', MATERIALI[s.profilo.materiale].fonte, 'stime'])));
    const chat = createChat({ kind: 'strategy', strategy: s });
    body.append(h('section', 'sheet-sez', el('h3', null, T('Chiedi su questa strategia')), chat.el));
  },

  // Il pallino «i» accanto a materiale, riempimento e perimetri: cos'è e a cosa serve
  opzione({ k }) {
    if (k === 'materiale') {
      const body = sheetShell({ eyebrow: T('Opzioni di stampa'), title: T('Quale materiale scegliere') });
      body.append(el('p', null, T('Parti da cosa deve fare il pezzo: nel Confronto scegli il bisogno e vedi solo i materiali adatti.')));
      Object.values(MATERIALI).forEach((m) => {
        const dati = [m.trazioneZ == null ? T('flessibile') : T`${num(m.trazioneZ)} MPa tra gli strati`, m.caldo ? T`regge circa ${m.caldo} °C` : null, `~${m.prezzo} €/kg`].filter(Boolean).join(' · ');
        body.append(h('section', 'pane', el('p', 'pane-title', m.nome), el('p', null, m.adatto), el('p', 'small muted', dati), el('p', 'small', m.attenzione), link(SOURCES[m.fonte].url, `${SOURCES[m.fonte].link} ↗`)));
      });
      body.append(tendina(T('Da dove vengono i dati'), el('p', 'small', T('Resistenza e temperatura vengono dalle schede dei produttori e cambiano tra marche. Il prezzo è un esempio: lo modifichi in «Mostra fonti».')), fontiCard(['materiali'])));
      return;
    }
    const D = {
      perimetri: {
        titolo: T('Cosa sono i perimetri'),
        cosa: T('Sono le linee di contorno che la stampante traccia su ogni strato, una dentro l\'altra, prima di riempire l\'interno. Formano la parete del pezzo.'),
        serve: T('Più perimetri rendono il pezzo più robusto, ma servono più tempo e più materiale. Ogni linea è larga circa 0,4 mm: 3 perimetri fanno una parete di 1,2 mm.'),
        righe: [['2', T('Modellini e prove veloci')], ['3', T('La scelta normale')], [T('4 o più'), T('Pezzi che reggono un carico')]],
        fonti: ['muro', 'perimetri'],
      },
      riempimento: {
        titolo: T('Cos\'è il riempimento'),
        cosa: T('È quanto materiale c\'è dentro il pezzo, tra una parete e l\'altra. Allo 0% è vuoto, al 100% è pieno.'),
        serve: T('Più riempimento rende il pezzo più robusto e più pesante, ma la robustezza cresce meno del materiale che aggiungi. Per rinforzare un pezzo prova prima con un perimetro in più.'),
        righe: [['10–20%', T('Modellini e prove veloci')], ['30–50%', T('Pezzi di uso normale')], [T('60% o più'), T('Pezzi che reggono un carico')]],
        fonti: ['perimetri'],
      },
    }[k];
    if (!D) return;
    const body = sheetShell({ eyebrow: T('Opzioni di stampa'), title: D.titolo });
    // Disegno: la sezione di uno strato, con i contorni (teal) e il riempimento (grigio)
    const fig = el('div', 'strato');
    const per = k === 'perimetri';
    fig.innerHTML = `<svg viewBox="0 0 240 130" role="img" aria-label="Uno strato visto dall'alto: ai bordi i perimetri, dentro il riempimento">
      <defs><pattern id="trama" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 7H14M7 0V14" stroke="${per ? '#b9c4d2' : '#08808f'}" stroke-width="2.4"/></pattern></defs>
      <rect x="27" y="22" width="136" height="86" fill="url(#trama)"/>
      ${[0, 1, 2].map((i) => `<rect x="${12 + i * 6}" y="${7 + i * 6}" width="${166 - i * 12}" height="${116 - i * 12}" rx="${9 - i * 2}" fill="none" stroke="${per ? '#08808f' : '#b9c4d2'}" stroke-width="4.4"/>`).join('')}
      <path d="${per ? 'M176 34H192' : 'M150 66H192'}" stroke="#0b1b33" stroke-width="1.4"/>
      <text x="196" y="${per ? 31 : 63}" font-size="10" font-weight="600" fill="#0b1b33">${per ? T('3 peri-') : T('riempi-')}</text><text x="196" y="${per ? 43 : 75}" font-size="10" font-weight="600" fill="#0b1b33">${per ? T('metri') : T('mento')}</text>
    </svg>`;
    Lingua.traduciNodo(fig);
    body.append(fig, el('p', null, D.cosa), h('section', 'sheet-sez', el('h3', null, T('A cosa serve')), el('p', null, D.serve)));
    const t = el('table', 'valore-tab');
    D.righe.forEach(([v, e]) => t.append(h('tr', null, el('td', null, v), el('td', null, e))));
    body.append(h('section', 'pane', el('p', 'pane-title', T('Quanto metterne')), t), tendina(T('Fonti'), fontiCard(D.fonti)));
  },

  avviso({ id }) {
    const s = strategie.find((x) => x.id === id);
    const best = strategie.find((x) => x.consigliata);
    if (!s || !best) return;
    const body = sheetShell({ eyebrow: T`Strategia ${s.id}`, title: T('Un\'altra strategia è più adatta') });
    const p = pesi();
    const perde = PRIORITA.reduce((a, x) => (p[x.k] * (best.livelli[x.k] - s.livelli[x.k]) > p[a.k] * (best.livelli[a.k] - s.livelli[a.k]) ? x : a), PRIORITA[0]);
    body.append(h('section', 'box warn',
      el('p', 'box-title', T`La ${best.id} · ${best.nome} segue meglio le tue priorità`),
      el('p', 'small', T`La ${s.id} è adatta al ${s.fit}%, la ${best.id} al ${best.fit}%. ${best.livelli[perde.k] > s.livelli[perde.k] ? T`Perdi soprattutto in ${perde.nome.toLowerCase()} (priorità ${state.priorita[perde.k]}): ${s.livelli[perde.k]} su 4 contro ${best.livelli[perde.k]} su 4.` : ''}`)));
    body.append(el('p', null, s.modifiche.length ? T('Puoi usarla lo stesso. Questa strategia modifica il modello.') : T('Puoi usarla lo stesso. Il modello non cambia.')));
    body.append(h('div', 'sheet-azioni',
      bottone(T('Torna alle strategie'), 'btn ghost', closeSheet),
      bottone(s.modifiche.length ? T('Applica comunque al modello') : T('Usala comunque'), 'btn primary', () => applica(s.id, { forzata: true }))));
  },

  valore({ id }) {
    const w = avvisi.find((a) => a.id === id);
    if (!w?.valore) return;
    const v = w.valore;
    const body = sheetShell({ eyebrow: T`Punto ${w.numero}`, title: v.domanda });
    body.append(el('p', null, v.testo));
    const t = el('table', 'valore-tab');
    v.righe.forEach((r) => t.append(h('tr', r.proposto ? 'proposto' : null, el('td', null, r.v), el('td', null, r.e))));
    body.append(h('section', 'pane', t));
    body.append(h('section', 'sheet-sez', el('h3', null, T('Fonti')), fontiCard(v.fonti || [])));
  },

  ignora({ id }) {
    const w = avvisi.find((a) => a.id === id);
    if (!w) return;
    const body = sheetShell({ eyebrow: T`Punto ${w.numero}`, title: T('Perché lo ignori?') });
    body.append(el('p', 'small', T('Il punto va nell\'archivio e lo puoi riaprire. Il motivo è facoltativo.')));
    const motivi = [T('Non è un problema per questo pezzo'), T('Lo sistemo più avanti'), T('Lo verifico con una stampa di prova'), T('Altro')];
    const form = el('div', 'pane');
    motivi.forEach((m) => {
      const lab = el('label', 'check');
      const r = el('input');
      Object.assign(r, { type: 'radio', name: 'motivo', value: m, checked: false });
      lab.append(r, el('span', null, m));
      form.append(lab);
    });
    const nota = el('textarea');
    nota.rows = 2;
    nota.maxLength = 200;
    nota.placeholder = T('Nota (facoltativa)');
    form.append(h('label', 'field', el('span', 'small', T('Nota')), nota));
    body.append(form);
    body.append(h('div', 'sheet-azioni', bottone(T('Annulla'), 'btn ghost', closeSheet), bottone(T('Ignora il punto'), 'btn primary', () => {
      const motivo = [$('input[name="motivo"]:checked', form)?.value, nota.value.trim()].filter(Boolean).join(': ');
      state.ignorati.set(w.id, { numero: w.numero, w, motivo });
      addHistory(T`Punto ${w.numero} ignorato · ${w.title}${motivo ? ` · ${motivo}` : ''}`, 'tu');
      toast(motivo ? T`Punto ${w.numero} ignorato · motivo salvato` : T`Punto ${w.numero} ignorato`);
      state.attivo = null;
      state.guida = null;
      closeSheet();
      renderBadge();
      renderAnalisi();
      renderVincoli();
    })));
  },

  fonti() {
    const body = sheetShell({ eyebrow: T('Confronto'), title: T('Fonti tecniche') });
    body.append(el('p', 'small', T('Ogni numero ha una provenienza. Le schede tecniche hanno il link; le ipotesi di CoForma sono scritte come tali e puoi cambiarle qui sotto.')));
    body.append(fontiCard(Object.keys(SOURCES).filter((k) => k !== 'general')));
    const ip = el('div', 'ipotesi');
    ip.append(el('strong', 'small', T('Materiale')), el('strong', 'small', '€/kg'), el('strong', 'small', T('flusso mm³/s')));
    Object.values(MATERIALI).forEach((m) => {
      const prezzo = el('input', 'num-input');
      Object.assign(prezzo, { type: 'number', min: 1, max: 500, step: 1, value: m.prezzo });
      prezzo.setAttribute('aria-label', T`Prezzo ${m.nome} in euro al chilo`);
      const flusso = el('input', 'num-input');
      Object.assign(flusso, { type: 'number', min: 1, max: 40, step: 0.5, value: m.flusso });
      flusso.setAttribute('aria-label', T`Flusso ${m.nome} in millimetri cubi al secondo`);
      const salva = () => {
        const pz = Number(prezzo.value);
        const fl = Number(flusso.value);
        if (pz > 0) m.prezzo = pz;
        if (fl > 0) m.flusso = fl;
        memoria.ipotesi[m.nome] = { prezzo: m.prezzo, flusso: m.flusso };
        salvaMemoria();
        if (state.generate) strategie = calcolaStrategie();
        renderVincoli();
        renderConfronto();
      };
      prezzo.addEventListener('change', salva);
      flusso.addEventListener('change', salva);
      ip.append(el('span', null, m.nome), prezzo, flusso);
    });
    body.append(h('section', 'pane', el('p', 'pane-title', T('Le tue ipotesi')), ip,
      el('p', 'micro', T('Il prezzo al kg e il flusso della tua stampante cambiano costo e tempo. Restano in questo browser.'))));
    body.append(h('section', 'box warn', el('p', 'box-title', T('Controlla la tua bobina')), el('p', 'small', T('Densità e resistenza cambiano tra marche e lotti: i valori qui vengono dalle schede di alcuni produttori. Per un pezzo che lavora, usa la scheda del filo che stampi.'))));
  },

  history() {
    const body = sheetShell({ eyebrow: T('Decisioni'), title: T('Cronologia') });
    if (!state.history.length) {
      body.append(el('p', 'help', T('Nessuna decisione ancora. Vincoli, strategie, punti risolti o ignorati e scelte nel Confronto compaiono qui.')));
      return;
    }
    const TAG = { proposta: ['chip ai', T('Proposta CoForma')], tu: ['chip teal', T('Tua scelta')], ai: ['chip ai', T('AI, su tua richiesta')], coforma: ['chip', T('Esito')] };
    const ul = el('ul', 'history-list');
    state.history.forEach((x) => {
      const [cls, nome] = TAG[x.tipo] || TAG.coforma;
      ul.append(h('li', null, h('div', 'h-top', el('span', cls, nome), el('time', null, ora(x.time))), el('span', null, x.text)));
    });
    body.append(ul);
  },

  onshape() {
    const body = sheetShell({
      eyebrow: Onshape.linked ? T('App registrata') : Onshape.hosted ? T('Estensione del browser') : T('Anteprima fuori da Onshape'),
      title: T('Collegamento Onshape'),
    });
    body.append(el('p', 'help', Onshape.linked
      ? T('CoForma riceve il documento aperto e scambia messaggi con Onshape.')
      : Onshape.hosted
        ? T('CoForma è mostrato sopra Onshape dall\'estensione del browser: conosce il documento aperto, ma non può selezionare nel modello. I fumetti compaiono sopra la pagina di Onshape.')
        : T('Il pannello è aperto fuori da Onshape: lavora sull\'ingranaggio d\'esempio e i messaggi vengono solo registrati qui.')));
    const api = el('div', 'pane');
    api.id = 'api-pane';
    body.append(api);
    renderApiPane(api);
    body.append(h('section', 'pane', el('p', 'pane-title', T('Modifiche al modello')), el('p', 'small', T('Le strategie scrivono funzioni Sposta faccia tramite server.js. Servono chiavi API con il permesso «Application can write to your documents» e un workspace (non una versione). Senza permesso CoForma usa solo il profilo di stampa e lo dice.'))));
    const dl = el('dl', 'ctx');
    Object.entries({ ...Onshape.ctx, lingua: `${Lingua.codice} (${Lingua.origine})` }).forEach(([k, v]) => dl.append(el('dt', null, k), el('dd', null, v ?? '—')));
    body.append(h('div', 'pane', el('p', 'pane-title', T('Documento')), dl));
    const ol = el('ol', 'log');
    Onshape.log.forEach(({ direction, data, time }) => {
      ol.append(el('li', direction, `${time.toLocaleTimeString(Lingua.locale)} ${direction === 'in' ? '←' : '→'} ${JSON.stringify(data)}`));
    });
    body.append(h('div', 'pane', el('p', 'pane-title', T('Messaggi (più recenti in alto)')), ol));
  },

  export() {
    const body = sheetShell({ eyebrow: T('Esportazione'), title: T('Prima di esportare') });
    const info = infoPezzo();
    const aperti = puntiAperti();
    const alti = aperti.filter((a) => a.sev === 'high').length;
    const dl = el('dl', 'pezzo-dati');
    [
      [T('Pezzo'), `${info.nome}${info.esempio && !/esempio|example/i.test(info.nome) ? T(' (esempio)') : ''}`],
      [T('Strategia'), state.scelta ? `${state.scelta.id} · ${state.scelta.nome}` : '—'],
      [T('Profilo'), profiloNome(state.profilo)],
      [T('Punti aperti'), aperti.length ? `${aperti.length}${alti ? T`, di cui ${alti} da sistemare prima di stampare` : ''}` : T('nessuno')],
      [T('Risolti'), String(state.risolti.size)],
    ].forEach(([k, v]) => dl.append(el('dt', null, k), el('dd', null, v)));
    body.append(h('section', 'pane', el('p', 'pane-title', T('Riepilogo')), dl));
    const tr = el('ul', 'lista');
    state.history.slice(0, 5).forEach((x) => tr.append(el('li', 'small', x.text)));
    body.append(tendina(T('Ultime decisioni'), tr));

    // Nessuna spunta obbligatoria: chi non segue i consigli può esportare lo stesso
    if (aperti.length) {
      body.append(h('section', 'box neutral',
        el('p', 'small', T`${aperti.length === 1 ? T('Resta 1 consiglio') : T`Restano ${aperti.length} consigli`} dell'Analisi che non hai seguito. Puoi esportare lo stesso.`),
        h('div', 'row', bottone(aperti.length === 1 ? T('Rivedi il punto') : T('Rivedi i punti'), 'btn ghost small', () => { chiudiPunto(); vaiTab('analisi'); }))));
    }
    body.append(h('div', 'sheet-azioni', bottone(T('Salva report (PDF)'), 'btn ghost', () => salvaReport()), bottone(T('Esporta STL'), 'btn primary', () => esportaSTL())));
    body.append(el('p', 'micro', T('Per la massima precisione esporta da Onshape: tasto destro sulla parte → Esporta.')));
    const fatto = h('section', 'box ok', el('p', 'box-title', T('Pronto per lo slicer')), el('p', 'small', T('Hai esportato il pezzo.')));
    fatto.id = 'export-fatto';
    fatto.hidden = !state.esportato;
    body.append(fatto);
  },

  ar() {
    const body = sheetShell({ eyebrow: T('Analisi'), title: T('Visualizza in AR/XR') });
    const dati = datiPezzo();
    body.append(el('p', null, T('CoForma prepara un file GLB del pezzo a grandezza vera (in metri, appoggiato sul piano), da aprire con un visore o un telefono in realtà aumentata.')));
    const b = bottone(T('Scarica il GLB'), 'btn primary', () => {
      const r = Esporta.glb(dati);
      scarica(r.buffer, `${nomeFile()}.glb`, 'model/gltf-binary');
      addHistory(T('Modello scaricato in GLB per AR/XR'));
    });
    b.disabled = !dati;
    body.append(b);
    if (!dati) body.append(el('p', 'micro', T('Serve un pezzo letto (o l\'esempio): ora non c\'è geometria.')));
    const ul = el('ul', 'lista');
    [
      T('Android: apri il file con un visualizzatore 3D che supporta la realtà aumentata.'),
      T('iPhone e iPad: Quick Look vuole il formato USDZ; convertilo prima, per esempio con Reality Converter di Apple sul Mac.'),
      T('Visori XR: apri il file dal browser o dall\'app di file del visore.'),
    ].forEach((t) => ul.append(el('li', 'small', t)));
    body.append(h('section', 'sheet-sez', el('h3', null, T('Come aprirlo')), ul));
    body.append(h('section', 'box neutral', el('p', 'box-title', T('Senza visore')), el('p', 'small', T('Usa «Scala 1:1» nell\'Analisi: il pezzo compare sullo schermo a grandezza vera, dopo una calibrazione con una carta di credito.'))));
  },

  calibra() {
    const body = sheetShell({ eyebrow: T('Scala 1:1'), title: T('Calibra lo schermo') });
    body.append(el('p', null, T('Appoggia una carta di credito (o una tessera) sullo schermo e muovi il cursore finché il rettangolo ha la sua stessa larghezza: 85,6 mm.')));
    const px = memoria.pxMm || 96 / 25.4;
    const carta = el('div', 'carta');
    carta.style.width = `${px * 85.6}px`;
    const r = el('input');
    Object.assign(r, { type: 'range', min: 2, max: 8, step: 0.01, value: px });
    r.setAttribute('aria-label', T('Larghezza del rettangolo'));
    r.addEventListener('input', () => { carta.style.width = `${Number(r.value) * 85.6}px`; });
    body.append(h('section', 'pane calibra', carta, r));
    body.append(h('div', 'sheet-azioni', bottone(T('Annulla'), 'btn ghost', closeSheet), bottone(T('Salva e mostra 1:1'), 'btn primary', () => {
      memoria.pxMm = Number(r.value);
      salvaMemoria();
      state.scala = true;
      $('#scala11').setAttribute('aria-pressed', 'true');
      $('#mappa').classList.add('is-scala');
      closeSheet();
      aggiornaMappa();
    })));
    if (memoria.pxMm) body.append(bottone(T('Ricalibra da zero'), 'link', () => { delete memoria.pxMm; salvaMemoria(); openSheet('calibra', lastOpener); }));
  },
};

function openSheet(name, opener, opts = {}) {
  if (!SHEETS[name]) return;
  lastOpener = opener;
  SHEETS[name](opts);
  $('#sheet').hidden = false;
  $('#sheet-backdrop').hidden = false;
  $('#sheet-close').focus();
}

$('#sheet-close').addEventListener('click', closeSheet);
$('#sheet-backdrop').addEventListener('click', closeSheet);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

/* —— Esportazione: report PDF e STL —— */
const nomeFile = () => (infoPezzo().nome || 'pezzo').replace(/[^\w\-. ]+/g, '').trim().replace(/\s+/g, '-') || 'pezzo';

function scarica(dati, nome, tipo) {
  const url = URL.createObjectURL(new Blob([dati], { type: tipo }));
  const a = el('a');
  a.href = url;
  a.download = nome;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// L'icona del pannello, su fondo bianco, in JPEG: è il formato che il PDF accetta così com'è
function logoReport() {
  try {
    const img = $('.brand img');
    const lato = 128;
    const c = document.createElement('canvas');
    c.width = lato; c.height = lato;
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, lato, lato);
    g.drawImage(img, 0, 0, lato, lato);
    const dati = atob(c.toDataURL('image/jpeg', 0.92).split(',')[1]);
    return { lato, jpeg: Uint8Array.from(dati, (x) => x.charCodeAt(0)) };
  } catch { return null; } // senza logo il report si salva lo stesso
}

function salvaReport() {
  const info = infoPezzo();
  const aperti = puntiAperti();
  const vol = volumeAttuale();
  const stima = vol && state.profilo ? stimaStampa({ volume: vol, area: info.area, altezza: info.altezza }, state.profilo, state.profilo.materiale) : null;
  const sc = state.scelta;
  const fatte = (sc?.fatte || []).map((f) => `${f.nome}: ${f.ok ? f.verifica || T('applicata') : Lingua.messaggio(f.motivo) || T('non applicata')}`);
  const { buffer } = Esporta.pdf({
    titolo: info.nome,
    sottotitolo: T`Report delle decisioni · ${new Date().toLocaleString(Lingua.locale, { dateStyle: 'long', timeStyle: 'short' })}${info.esempio ? T(' · pezzo d\'esempio') : ''}`,
    motto: T('Progetta, non farti progettare!'),
    piede: T('Misure sulla forma del pezzo, non una simulazione. Tempo, peso e costo sono stime (±25%).'),
    logo: logoReport(),
    sezioni: [
      { titolo: T('Il pezzo e la stampa'), coppie: [
        [T('Tipo'), info.tipo],
        info.ingombro ? [T('Ingombro'), `${num(info.ingombro.x)} × ${num(info.ingombro.y)} × ${num(info.ingombro.z)} mm`] : null,
        [T('Uso previsto'), USI[state.uso] || '—'],
        [T('Priorità'), PRIORITA.map((p) => `${p.breve || p.nome} ${state.priorita[p.k]}/100`).join(' · ')],
        [T('Strategia'), sc ? `${sc.id} · ${sc.nome} (${esitoModello(sc)[1].toLowerCase()})` : '—'],
        [T('Stampa'), profiloNome(state.profilo)],
        stima ? [T('Stime'), T`${fmtMin(stima.minuti)} · ${Math.round(stima.grammi)} g · ${euro(stima.costo)} · robustezza ${fmtRob(stima)}`] : null,
      ].filter(Boolean) },
      fatte.length ? { titolo: T('Modifiche al modello'), voci: fatte } : null,
      { titolo: T`Punti aperti (${aperti.length})`, vuoto: T('Nessun punto aperto.'), voci: aperti.map((a) => `${a.numero}. ${a.title} — ${SEV[a.sev].nome.toLowerCase()}. ${a.sintesi || ''}`) },
      state.risolti.size ? { titolo: T('Punti risolti'), voci: [...state.risolti.values()].map((r) => T`${r.w?.title || T('Punto')}: risolto ${daChi(r.da)}${r.prima && r.dopo ? ` (${r.prima} → ${r.dopo})` : ''}${r.manuale ? T(', segnato a mano') : ''}`) } : null,
      state.ignorati.size ? { titolo: T('Punti ignorati'), voci: [...state.ignorati.values()].map((r) => `${r.w?.title || T('Punto')}${r.motivo ? `: ${r.motivo}` : ''}`) } : null,
      { titolo: T('Decisioni, in ordine'), vuoto: T('Nessuna decisione registrata.'), voci: state.history.slice().reverse().map((x) => `${ora(x.time)} · ${x.text}`) },
    ].filter(Boolean),
  });
  scarica(buffer, `CoForma-report-${nomeFile()}.pdf`, 'application/pdf');
  addHistory(T('Report delle decisioni salvato in PDF'), 'tu');
  toast(T('Report salvato in PDF'));
}

async function esportaSTL() {
  const dati = datiPezzo();
  let buffer = null;
  if (dati) buffer = Esporta.stl(dati, infoPezzo().nome).buffer;
  else {
    try { buffer = await (await fetch('modello/ingranaggio-z24.stl')).arrayBuffer(); } catch { buffer = null; }
  }
  if (!buffer) { toast(T('Non ho una geometria da esportare: esporta da Onshape con tasto destro sulla parte → Esporta')); return; }
  scarica(buffer, `${nomeFile()}.stl`, 'model/stl');
  state.esportato = true;
  addHistory(T`STL esportato · ${profiloNome(state.profilo)}`, 'tu');
  const f = $('#export-fatto');
  if (f) f.hidden = false;
  toast(T('STL esportato'), { bubble: true });
}

/* —— Chat: modalità Demo guidata / AI libera —— */
const aiMode = () => (window.CoFormaAI?.mode === 'ai' ? 'ai' : 'demo');
const chatEyebrow = () => (aiMode() === 'ai'
  ? T`AI libera · ${window.CoFormaAI?.provider?.nome || 'AI'} · ogni risposta cita le fonti`
  : T('Demo guidata · risposte preparate con fonti'));

function syncChatHead() {
  $('#chat-modo').textContent = chatEyebrow();
}

function modeSwitch({ inSettings = false } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'mode-switch';
  wrap.innerHTML = `
    <div class="seg" role="group" aria-label="Modalità della Chat">
      <button type="button" data-mode="demo">Demo guidata</button>
      <button type="button" data-mode="ai">AI libera</button>
    </div>
    ${inSettings ? '' : '<button type="button" class="btn ghost small" data-sheet="ai" title="Impostazioni AI">Impostazioni</button>'}`;
  Lingua.traduciNodo(wrap);
  const sync = () => $$('[data-mode]', wrap).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === aiMode())));
  window.CoFormaAI?.ready.then(sync);
  sync();
  $$('[data-mode]', wrap).forEach((b) => b.addEventListener('click', async () => {
    const AI = window.CoFormaAI;
    if (b.dataset.mode === 'ai' && (!AI || !AI.hasKey)) {
      if (!inSettings) openSheet('ai', b);
      else $('#key-msg').textContent = AI ? T('Per l\'AI libera serve prima una chiave valida.') : T('Modalità AI non disponibile.');
      return;
    }
    await AI?.setMode(b.dataset.mode);
    sync();
    syncChatHead();
    $$('#chat-switch [data-mode]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.mode === aiMode())));
  }));
  return wrap;
}

/* —— Fonti delle risposte dell'AI ——
   L'AI chiude ogni risposta con una sezione «Fonti:», una riga per link. Il pannello
   la toglie dal testo e la mostra come link cliccabili. Un link è «verificato» se
   l'API lo ha restituito come citazione o come risultato della ricerca web; se l'AI
   lo ha scritto senza averlo trovato nella ricerca, il pannello lo dice. */
const URL_HTTPS = /https:\/\/[^\s<>"'«»()[\]{}]+/g;
const pulisciUrl = (u) => u.replace(/[.,;:!?…]+$/, '');
const chiaveUrl = (u) => { try { const x = new URL(u); return `${x.hostname.replace(/^www\./, '')}${x.pathname.replace(/\/$/, '')}`; } catch { return u; } };

function separaFonti(testo) {
  const righe = String(testo || '').split('\n');
  const inizio = righe.findIndex((r) => /^\s*(fonti|sources)\s*:?\s*$/i.test(r) || /^\s*(fonti|sources)\s*:\s*\S/i.test(r));
  const coda = inizio >= 0 ? righe.slice(inizio) : [];
  const corpo = (inizio >= 0 ? righe.slice(0, inizio) : righe).join('\n').trim();
  const link = [];
  const aggiungi = (riga) => {
    for (const m of riga.matchAll(URL_HTTPS)) {
      const url = pulisciUrl(m[0]);
      const titolo = riga.slice(0, m.index).replace(/^\s*(fonti|sources)\s*:/i, '').replace(/^[\s\-–—•*\d.)]+/, '').replace(/[\s\-–—:(]+$/, '').trim();
      link.push({ url, title: titolo || null });
    }
  };
  coda.forEach(aggiungi);
  corpo.split('\n').forEach(aggiungi); // anche i link scritti nel testo
  const interne = coda.slice(1).map((r) => r.replace(/^[\s\-–—•*\d.)]+/, '').trim())
    .filter((r) => r && !/https:\/\//.test(r) && /pannello coforma|modello onshape|coforma panel|onshape model/i.test(r));
  return { corpo, link, interne };
}

// Citazioni dell'API (verificate) + link scritti dall'AI, segnando quelli non trovati nella ricerca
function unisciFonti({ fonti = [], cercate = [] }, link = []) {
  const trovate = new Map([...cercate, ...fonti].map((f) => [chiaveUrl(f.url), f]));
  const out = new Map();
  fonti.forEach((f) => out.set(chiaveUrl(f.url), { ...f, verificata: true }));
  link.forEach((l) => {
    const k = chiaveUrl(l.url);
    if (out.has(k)) return;
    const t = trovate.get(k);
    out.set(k, { url: l.url, title: l.title || t?.title || l.url, verificata: Boolean(t) });
  });
  return [...out.values()];
}

function fontiWeb(fonti, interne = []) {
  const box = document.createElement('section');
  box.className = 'msg-sources';
  box.setAttribute('aria-label', T('Fonti della risposta'));
  const titolo = document.createElement('p');
  titolo.className = 'sources-title';
  titolo.textContent = T('Fonti');
  box.append(titolo);
  const valide = fonti.filter((f) => /^https:\/\//.test(f.url));
  valide.forEach((f) => {
    const row = document.createElement('div');
    row.className = `source-row${f.verificata ? '' : ' is-unverified'}`;
    const nome = document.createElement('strong');
    nome.textContent = f.title;
    const a = link(f.url, `${new URL(f.url).hostname.replace(/^www\./, '')} ↗`);
    row.append(nome, a);
    if (!f.verificata) {
      const nota = document.createElement('span');
      nota.className = 'source-flag';
      nota.textContent = T('Link scritto dall\'AI, non trovato nella ricerca: controllalo prima di fidarti.');
      row.append(nota);
    }
    box.append(row);
  });
  interne.forEach((t) => {
    const row = document.createElement('div');
    row.className = 'source-row';
    const nome = document.createElement('strong');
    nome.textContent = Lingua.messaggio(t);
    row.append(nome, Object.assign(document.createElement('span'), { className: 'micro', textContent: T('dato interno, senza link') }));
    box.append(row);
  });
  if (!valide.length && !interne.length) {
    const w = document.createElement('p');
    w.className = 'sources-warning';
    w.textContent = T('L\'AI non ha indicato fonti per questa risposta: trattala come non verificata.');
    box.append(w);
  }
  return box;
}

// Contesto per le risposte preparate della demo guidata
function contestoChat(strategy) {
  return {
    strategy,
    pezzo: infoPezzo().nome,
    avvisi: puntiAperti(),
    scelta: state.scelta ? `${state.scelta.id} · ${state.scelta.nome}` : null,
  };
}

function createChat({ kind, strategy = null }) {
  const el = $('#chat-template').content.firstElementChild.cloneNode(true);
  const thread = $('.chat-thread', el);
  const form = $('.chat-compose', el);
  const input = $('textarea', el);
  const send = $('button[type="submit"]', el);
  const id = `chat-${kind}-${Math.random().toString(36).slice(2, 7)}`;
  input.id = id;
  $('label', el).htmlFor = id;
  input.placeholder = strategy ? T('Chiedi su questa strategia…') : T('Chiedi sul pezzo, sui punti, sui materiali…');

  function appendUser(text) {
    const wrap = document.createElement('div');
    wrap.className = 'msg msg-user';
    wrap.innerHTML = '<div class="msg-bubble"></div><p class="msg-meta">Tu</p>';
    Lingua.traduciNodo(wrap);
    $('.msg-bubble', wrap).textContent = text;
    thread.append(wrap);
    thread.scrollTop = thread.scrollHeight;
  }

  function sourcesBox(sources, warning = null) {
    const box = document.createElement('section');
    box.className = 'msg-sources';
    box.setAttribute('aria-label', T('Fonti della risposta'));
    box.innerHTML = '<p class="sources-title">Fonti</p>';
    Lingua.traduciNodo(box);
    if (warning) {
      const w = document.createElement('p');
      w.className = 'sources-warning';
      w.textContent = warning;
      box.append(w);
    }
    sources.forEach((src) => {
      const row = document.createElement('div');
      row.className = 'source-row';
      row.innerHTML = '<strong></strong><span></span><p class="rel"></p>';
      $('strong', row).textContent = src.title;
      $('span', row).textContent = src.detail;
      $('.rel', row).textContent = T`Affidabilità ${src.reliability}`;
      if (src.url) {
        row.append(link(src.url, `${src.link} ↗`));
      } else {
        const nota = document.createElement('span');
        nota.className = 'source-link';
        nota.textContent = T('Dato interno, senza link');
        row.append(nota);
      }
      box.append(row);
    });
    return box;
  }

  function appendBot({ text, sources }) {
    const wrap = document.createElement('div');
    wrap.className = 'msg msg-bot';
    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    bubble.textContent = text;
    const meta = document.createElement('p');
    meta.className = 'msg-meta';
    meta.textContent = T('Assistente CoForma · demo guidata');
    wrap.append(bubble, ...(sources.length ? [sourcesBox(sources)] : []), meta);
    thread.append(wrap);
    thread.scrollTop = thread.scrollHeight;
  }

  const scrollDown = () => { thread.scrollTop = thread.scrollHeight; };

  function showTyping() {
    const typing = document.createElement('div');
    typing.className = 'msg msg-bot';
    typing.innerHTML = '<div class="msg-typing" aria-label="L\'assistente sta scrivendo"><i></i><i></i><i></i></div>';
    Lingua.traduciNodo(typing);
    thread.append(typing);
    scrollDown();
    return typing;
  }

  function appendNotice(text, action) {
    const wrap = document.createElement('div');
    wrap.className = 'msg msg-bot msg-notice';
    const p = document.createElement('div');
    p.className = 'msg-bubble';
    p.textContent = text;
    wrap.append(p);
    if (action) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn ghost small';
      b.textContent = action.label;
      b.addEventListener('click', () => action.run(b));
      wrap.append(b);
    }
    thread.append(wrap);
    scrollDown();
  }

  // Cronologia della conversazione con l'AI (solo i turni in modalità AI)
  const apiHistory = [];

  async function askAI(q) {
    const nome = window.CoFormaAI.provider?.nome || 'AI';
    const typing = showTyping();
    let text = '';
    let needBreak = false;
    let msg = null;
    const ensureMsg = () => {
      if (msg) return msg;
      typing.remove();
      const wrap = document.createElement('div');
      wrap.className = 'msg msg-bot';
      wrap.innerHTML = '<div class="msg-bubble" hidden></div><ul class="msg-actions" hidden></ul><p class="msg-meta"></p>';
      $('.msg-meta', wrap).textContent = T`Assistente CoForma · AI (${nome})`;
      thread.append(wrap);
      msg = { wrap, bubble: $('.msg-bubble', wrap), actions: $('.msg-actions', wrap) };
      return msg;
    };

    const result = await window.CoFormaAI.runTurn({
      history: apiHistory,
      userContent: [
        { type: 'text', text: `<stato_pannello>\n${JSON.stringify(Assistente.snapshot({ strategy }))}\n</stato_pannello>` },
        { type: 'text', text: q },
      ],
      system: Assistente.SYSTEM,
      tools: Assistente.TOOLS,
      runTool: (name, toolInput) => Assistente.runTool(name, toolInput),
      onText: (delta) => {
        const m = ensureMsg();
        if (needBreak && text.trim()) text += '\n\n';
        needBreak = false;
        text += delta;
        const visible = Assistente.visibleText(text);
        m.bubble.hidden = !visible;
        m.bubble.textContent = visible;
        scrollDown();
      },
      onToolUse: (name, toolInput, outcome) => {
        const m = ensureMsg();
        needBreak = true;
        m.actions.hidden = false;
        const li = document.createElement('li');
        if (outcome.offer) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'btn ghost small';
          b.textContent = `${outcome.offer.label} →`;
          b.addEventListener('click', () => {
            if (!outcome.offer.fase) { openSheet(outcome.offer.sheet, b, outcome.offer.opts); return; }
            vaiTab(outcome.offer.fase);
            if (outcome.offer.warning && avvisi.some((a) => a.id === outcome.offer.warning)) apriPunto(outcome.offer.warning);
          });
          li.className = 'is-offer';
          li.append(b);
        } else {
          li.className = outcome.ok ? 'is-ok' : 'is-error';
          li.textContent = outcome.ok ? (outcome.label || outcome.text) : T`Comando non eseguito: ${outcome.text}`;
        }
        m.actions.append(li);
        scrollDown();
      },
    });

    if (result.error || result.refusal) {
      if (!msg) typing.remove();
      appendNotice(result.refusal
        ? T('L\'assistente non può rispondere a questa richiesta. Prova a riformularla sul pezzo o sulla stampa.')
        : result.error, result.error && !window.CoFormaAI.hasKey ? { label: T('Impostazioni AI'), run: (b) => openSheet('ai', b) } : null);
      return;
    }

    const m = ensureMsg();
    if (!Assistente.visibleText(text) && m.actions.hidden) {
      m.bubble.hidden = false;
      m.bubble.textContent = T('Fatto.');
    }
    const parti = separaFonti(Assistente.visibleText(text));
    if (parti.corpo) m.bubble.textContent = parti.corpo;
    m.wrap.insertBefore(fontiWeb(unisciFonti(result, parti.link), parti.interne), $('.msg-meta', m.wrap));
    if (result.truncated) appendNotice(T('La risposta è stata troncata perché troppo lunga.'));
    scrollDown();
  }

  async function askDemo(q) {
    const typing = showTyping();
    await new Promise((r) => setTimeout(r, 550 + Math.random() * 450));
    typing.remove();
    appendBot(inventReply(q, contestoChat(strategy)));
  }

  let busy = false;
  // question: il testo che si vede nella chat. perAI: il testo mandato davvero all'AI
  // (per «Approfondisci» è il riassunto completo del punto). forzaAI: passa in AI libera
  // se c'è una chiave. nota: riga sotto la domanda, per dire cosa è stato mandato.
  async function ask(question, { perAI = null, forzaAI = false, nota = null } = {}) {
    const q = question.trim();
    if (!q) return;
    while (busy) await new Promise((r) => setTimeout(r, 200));
    busy = true;
    appendUser(q);
    if (nota) {
      const n = document.createElement('p');
      n.className = 'msg-meta msg-nota';
      n.textContent = nota;
      thread.append(n);
    }
    if (!perAI) input.value = '';
    send.disabled = true;
    try {
      const AI = window.CoFormaAI;
      await AI?.ready;
      if (forzaAI && AI?.hasKey && aiMode() !== 'ai') {
        await AI.setMode('ai');
        syncChatHead();
        $$('#chat-switch [data-mode]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.mode === aiMode())));
      }
      if (forzaAI && !AI?.hasKey) appendNotice(T('Per approfondire serve la chiave di un\'AI: Claude (Anthropic), ChatGPT (OpenAI) o Gemini (Google). Il riassunto del punto è pronto: appena salvi la chiave, ripremi «Approfondisci».'), { label: T('Imposta la chiave'), run: (b) => openSheet('ai', b) });
      else if (aiMode() !== 'ai') await askDemo(q);
      else if (!AI.hasKey) appendNotice(T('Per l\'AI libera serve la chiave API di un\'AI: Claude, ChatGPT o Gemini.'), { label: T('Imposta la chiave'), run: (b) => openSheet('ai', b) });
      else { annota(`Scrive in Chat: «${q.slice(0, 160)}»`); await askAI(perAI || q); }
    } finally {
      busy = false;
      send.disabled = false;
      input.focus();
    }
  }

  const sugg = $('.chat-suggestions', el);
  const domande = [...CHAT_SUGGESTIONS[kind]];
  if (strategy) {
    Object.keys(STRATEGIE).filter((k) => k !== strategy.id).forEach((k) => domande.push([T`Perché non la ${k}?`, T`Perché non la ${k}?`]));
  }
  domande.forEach(([label, q]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'suggest';
    b.textContent = label;
    b.addEventListener('click', () => ask(q));
    sugg.append(b);
  });

  form.addEventListener('submit', (e) => { e.preventDefault(); ask(input.value); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); }
  });

  appendBot(strategy
    ? { text: T`Stiamo guardando la ${strategy.id} · ${strategy.nome} (adatta al ${strategy.fit}%). Cosa vuoi sapere?`, sources: [] }
    : { text: T('Chiedimi di strategie, punti dell\'Analisi, comandi di Onshape o materiali.'), sources: [] });

  return { el, focus: () => setTimeout(() => input.focus(), 0), chiedi: (testo, opts) => ask(testo, opts) };
}

// La chat generale resta la stessa per tutta la sessione
const generalChat = createChat({ kind: 'general' });
$('#chat-host').append(generalChat.el);
$('#chat-switch').append(modeSwitch());
syncChatHead();

/* —— Nascondi / mostra —— */
$('#collapse').addEventListener('click', (e) => {
  const app = $('.app');
  const collapsed = app.classList.toggle('is-collapsed');
  e.currentTarget.textContent = collapsed ? T('Mostra') : T('Nascondi');
  e.currentTarget.setAttribute('aria-expanded', String(!collapsed));
  // Estensione: il riquadro sopra Onshape si accorcia fino alla sola barra
  const height = Math.ceil($('.topbar').getBoundingClientRect().bottom);
  Onshape.toHost('collapse', { collapsed, height });
});

/* —— Barra di stato —— */
function renderStato() {
  const m = Onshape.api.modello;
  const dot = $('#link-status .dot');
  let testo;
  let tono;
  if (apiLoading) { testo = T('Lettura del modello…'); tono = 'warn'; }
  else if (pezzoReale() && !Onshape.api.errore) {
    const min = Math.floor((Date.now() - new Date(m.letto)) / 60000);
    testo = T`Modello sincronizzato · ${min < 1 ? T('adesso') : T`${min} min fa`}`;
    tono = 'ok';
  } else if (Onshape.ctx.documentId && Onshape.api.errore) { testo = T('Modello non letto'); tono = 'off'; }
  else { testo = Onshape.ctx.documentId ? T('In attesa del modello') : T('Anteprima · esempio'); tono = ''; }
  $('#link-label').textContent = testo;
  dot.className = `dot ${tono}`;
  $('#link-status').title = Onshape.api.errore || T('Collegamento Onshape');
}
setInterval(renderStato, 30000);

/* —— Modello letto con le API REST (server.js) —— */
// attribuisci: i punti aperti che spariscono dopo la rilettura vanno tra i risolti
// Una lettura alla volta: chi chiede di ricontrollare durante una lettura aspetta la fine
// e poi ricontrolla davvero (non riceve il risultato di una lettura partita prima).
let letturaInCorso = null;
async function loadModel(opts = {}) {
  while (letturaInCorso) {
    if (opts.rileggi && !opts.silenzioso) toast(T('Finisco la lettura in corso, poi ricontrollo…'));
    await letturaInCorso.catch(() => {});
  }
  letturaInCorso = leggiModello(opts);
  try { return await letturaInCorso; } finally { letturaInCorso = null; }
}

const oraSec = (d) => new Date(d).toLocaleTimeString(Lingua.locale);
function renderUltimoControllo() {
  const p = $('#ultimo-controllo');
  if (!p) return;
  const m = Onshape.api.modello;
  if (!Onshape.ctx.documentId) { p.textContent = ''; return; }
  if (Onshape.api.errore) { p.textContent = T`Ultimo controllo non riuscito: ${Onshape.api.errore}`; return; }
  if (!m) { p.textContent = ''; return; }
  const quando = m.controllato || m.letto;
  p.textContent = T`Ultimo controllo su Onshape alle ${oraSec(quando)}${m.invariato ? T(' · nessuna modifica dall\'ultima lettura') : m.dalla_cache ? T(' · copia della lettura precedente') : T(' · pezzo riletto e rianalizzato')}`;
}

async function leggiModello({ rileggi = false, silenzioso = false, attribuisci = true } = {}) {
  const primaAperti = pezzoReale() ? puntiAperti() : [];
  apiLoading = true;
  const ric = $('#ricontrolla-tutto');
  if (ric) { ric.disabled = true; ric.textContent = T('Controllo…'); }
  renderStato();
  renderPezzo();
  const pane = $('#api-pane');
  if (pane) renderApiPane(pane);
  await Onshape.readAnalysis({ rileggi });
  apiLoading = false;

  // Un altro documento o Part Studio: si riparte dai vincoli
  const key = [Onshape.ctx.documentId, Onshape.ctx.workspaceId, Onshape.ctx.elementId].join('/');
  if (pezzoReale() && state.pezzoKey !== key) {
    const primo = state.pezzoKey === null;
    state.pezzoKey = key;
    caricaDiario();
    annota(`Apre CoForma sul pezzo «${Onshape.api.modello?.documento || 'documento'} · ${Onshape.api.modello?.elemento || 'Part Studio'}»`, 'CoForma');
    if (!primo || state.scelta) ripartiDaiVincoli();
    else state.numeri.clear();
  }
  ricalcola();
  if (attribuisci && pezzoReale() && !Onshape.api.errore && state.scelta) {
    let n = 0;
    primaAperti.forEach((a) => {
      if (state.risolti.has(a.id) || ancoraPresente(a)) return;
      state.risolti.set(a.id, { numero: a.numero, w: a, da: 'te', prima: a.misura?.prima, dopo: misuraDopo(a), quando: new Date() });
      addHistory(T`Punto ${a.numero} non c'è più dopo la rilettura · ${a.title}`, 'coforma');
      n += 1;
    });
    if (n) { renderBadge(); renderAnalisi(); }
  }
  if (state.generate && !state.applicando) strategie = calcolaStrategie();
  renderVincoli();
  const m = Onshape.api.modello;
  if (ric) { ric.textContent = T('Ricontrolla'); ric.disabled = !Onshape.ctx.documentId; }
  renderUltimoControllo();
  if (rileggi) {
    const n = puntiAperti().length;
    const esito = Onshape.api.errore ? T`non riuscito (${Onshape.api.errore})`
      : m?.invariato ? T('in Onshape il pezzo non è cambiato dall\'ultima lettura')
        : T`pezzo riletto e rianalizzato · ${n} ${n === 1 ? T('punto aperto') : T('punti aperti')}`;
    annota(`Ricontrollo su Onshape: ${esito}`, 'CoForma (esito)');
    if (!silenzioso) toast(Onshape.api.errore ? T('Controllo non riuscito: rileggi il motivo sotto «Ricontrolla»') : T`Ricontrollato alle ${oraSec(m?.controllato || Date.now())}: ${esito}`, { durata: 4500 });
  }
  const open = $('#api-pane');
  if (open) renderApiPane(open);
}

function ripartiDaiVincoli() {
  Object.assign(state, { generate: false, modificaVincoli: false, scelta: null, profilo: null, prova: null, attivo: null, guida: null, esportato: false, bisogno: '' });
  state.risolti.clear();
  state.ignorati.clear();
  state.numeri.clear();
  vaiTab('vincoli');
}

function renderApiPane(pane) {
  const { modello: m, errore, chiamate } = Onshape.api;
  pane.replaceChildren();
  const head = el('div', 'pane-head');
  head.append(el('p', 'pane-title', T('Modello · API REST')));
  head.append(apiLoading ? el('span', 'chip', T('Lettura…'))
    : errore ? el('span', 'chip high', T('Non letto'))
      : m ? el('span', 'chip ok', m.dalla_cache ? T('Letto (copia)') : T('Letto ora')) : el('span', 'chip', T('Non letto')));
  pane.append(head);
  if (errore) pane.append(el('p', 'help api-error', errore));
  if (m && !errore) {
    pane.append(el('p', 'micro', T`${m.documento ?? T('Documento')} · ${m.elemento ?? 'Part Studio'} · letto alle ${new Date(m.letto).toLocaleTimeString(Lingua.locale)}`));
    const parts = el('ul', 'api-list');
    if (!m.parti.length) parts.append(el('li', 'micro', T('Nessuna parte nel Part Studio.')));
    m.parti.forEach((p) => {
      const bits = [p.volume_mm3 != null ? `${num(p.volume_mm3 / 1000, 2)} cm³` : null, p.massa_g != null ? `${num(p.massa_g)} g` : null, p.materiale];
      parts.append(h('li', null, el('span', null, p.nome), el('strong', null, bits.filter(Boolean).join(' · ') || '—')));
    });
    pane.append(el('p', 'pane-sub', T`Parti (${m.parti.length})`), parts);
    const feats = el('ul', 'api-list');
    m.feature.forEach((f) => {
      const tone = f.stato === 'ERROR' ? 'high' : f.stato === 'WARNING' ? 'mid' : '';
      feats.append(h('li', f.soppressa ? 'is-muted' : '', el('span', null, f.nome), el('span', `chip ${tone}`, f.soppressa ? T`${f.tipo} · soppressa` : f.stato === 'OK' ? f.tipo : `${f.tipo} · ${f.stato}`)));
    });
    if (m.feature.length) pane.append(el('p', 'pane-sub', T`Feature (${m.feature.length})`), feats);
    Object.values(m.errori || {}).forEach((msg) => pane.append(el('p', 'micro api-error', Lingua.messaggio(msg))));
  }
  const foot = el('div', 'api-foot');
  foot.append(el('span', 'micro', T`Chiamate API da quando il server è acceso: ${chiamate}`));
  const btn = bottone(T('Rileggi dal modello'), 'btn ghost small', () => loadModel({ rileggi: true }));
  btn.disabled = apiLoading || !Onshape.ctx.documentId;
  foot.append(btn);
  pane.append(foot);
}

// Estensione: gli ID del documento arrivano dopo, con il messaggio «context»
Onshape.onMessage(({ direction, data }) => {
  if (direction === 'in' && data?.coforma === 'context') loadModel();
});

/* —— «Approfondisci»: la Chat riceve un riassunto del punto e la conversazione continua lì —— */
// Il nome dell'AI dipende dalla chiave salvata (Claude, ChatGPT, Gemini); senza chiave «l'AI»
const nomeAI = () => window.CoFormaAI?.provider?.nome || T('l\'AI');
const aNomeAI = () => (window.CoFormaAI?.provider?.nome ? `a ${nomeAI()}` : T('all\'AI'));

function riassuntoPunto(w, domanda = '') {
  const fonti = pickSources(...(w.fonti || [])).filter((f) => /^https:\/\//.test(f.url || '')).map((f) => `${f.title} — ${f.url}`);
  return [
    `Voglio capire meglio il punto ${w.numero ?? ''} dell'Analisi di CoForma: «${w.title}».`,
    'Riassunto del problema preparato da CoForma:',
    w.dove ? `- Dove: ${w.dove}` : null,
    `- Gravità: ${SEV[w.sev].titolo}`,
    `- Cosa non va: ${w.cosa}`,
    `- Perché può far fallire il pezzo: ${w.perche}`,
    w.sintesi ? `- Cosa fare in breve: ${w.sintesi}` : null,
    w.passi?.length ? `- Come sistemarlo in Onshape: ${w.passi.map((p, i) => `${i + 1}) ${p.t}`).join(' ')}` : null,
    w.verifica ? `- Come capire se è a posto: ${w.verifica}` : null,
    w.problema?.dati ? `- Misure di CoForma: ${JSON.stringify(w.problema.dati)}` : null,
    `- Profilo di stampa: ${profiloNome(state.profilo)}${w.ctx?.orientamento ? `; orientamento ${w.ctx.orientamento}` : ''}`,
    fonti.length ? `- Fonti già usate da CoForma: ${fonti.join('; ')}` : null,
    '',
    domanda
      ? `La mia domanda, che è la cosa che non ho capito: «${domanda}». Rispondi prima di tutto a questa, partendo dal riassunto, in modo semplice e concreto (anche con la fisica o la formula che c'è dietro, se serve). Non ripetere parola per parola il riassunto. Dopo continuo a farti domande.`
      : 'Spiegamelo in modo più semplice e concreto: perché succede (anche con la fisica o la formula che c\'è dietro, se serve), un esempio, l\'errore più comune quando lo si sistema e come verificarlo. Non ripetere parola per parola il riassunto. Dopo continuo a farti domande.',
    Lingua.codice === 'it' ? null : 'Rispondi in inglese.',
  ].filter((r) => r != null).join('\n');
}

async function approfondisci(w, domanda = '') {
  const q = String(domanda || '').trim().slice(0, 400);
  annota(`Chiede all'AI di approfondire il punto ${w.numero ?? ''} · ${w.title}${q ? ` · domanda: «${q.slice(0, 160)}»` : ''}`);
  vaiTab('chat');
  await generalChat.chiedi(q ? T`Punto ${w.numero ?? ''} · ${w.title}: ${q}` : T`Approfondisci il punto ${w.numero ?? ''}: ${w.title}`, { perAI: riassuntoPunto(w, q), forzaAI: true, nota: T('Con la domanda CoForma ha mandato all\'AI anche il riassunto di questo punto.') });
}

window.addEventListener('coforma-ai-ready', () => { syncChatHead(); renderAnalisi(); });

/* —— Avvio —— */
caricaDiario();
document.body.classList.toggle('is-linked', Onshape.linked);
document.body.classList.toggle('is-hosted', Onshape.hosted);
costruisciVincoli();
ricalcola();
renderVincoli();
renderStato();
Onshape.init();
if (Onshape.ctx.documentId) {
  loadModel();
  // Si ricarica solo se la persona non ha ancora scelto niente
  Lingua.conferma(Onshape.readLingua, () => !state.generate && !state.uso && nessunaPriorita());
}

// L'ingranaggio d'esempio: serve in anteprima e finché il pezzo vero non è letto
fetch('modello/ingranaggio-z24.json')
  .then((r) => (r.ok ? r.json() : null))
  .then((d) => {
    if (!d?.geometria) return;
    esempio = d;
    if (pezzoReale()) return;
    if (!state.scelta) state.numeri.clear();
    ricalcola();
    if (state.generate && !state.applicando) strategie = calcolaStrategie();
    renderVincoli();
  })
  .catch(() => { /* senza file d'esempio restano i dati scritti in data.js */ });
