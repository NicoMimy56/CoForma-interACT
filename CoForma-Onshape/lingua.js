// CoForma · lingua del pannello. Segue la lingua scelta in Onshape: italiano se Onshape è
// in italiano, inglese per tutte le altre. I testi nel codice sono in italiano; la
// traduzione inglese è in lingua-en.js, con il testo italiano come chiave.
//
// Da dove si sa la lingua, in ordine:
// 1. «locale», che Onshape aggiunge all'indirizzo del pannello;
// 2. le impostazioni dell'account Onshape, chieste dal server (/api/lingua);
// 3. la lingua del browser, finché non si sa altro.
//
// Per aggiungere una lingua: un file come lingua-en.js e una voce in TESTI.

const Lingua = (() => {
  const TESTI = { en: typeof LINGUA_EN === 'undefined' ? {} : LINGUA_EN };
  const CHIAVE = 'coforma.lingua'; // l'ultima letta dall'account, per questa scheda del browser
  const valido = (v) => (/^[a-z]{2,3}([_-][a-z0-9]{2,8})*$/i.test(v || '') ? String(v).replace(/_/g, '-') : null);
  const ricordata = () => { try { return valido(sessionStorage.getItem(CHIAVE)); } catch { return null; } };

  const daOnshape = valido(new URLSearchParams(location.search).get('locale'));
  const daAccount = daOnshape ? null : ricordata();
  const richiesta = daOnshape || daAccount || valido(navigator.language) || 'en';
  const codiceDi = (l) => (/^it\b/i.test(l) ? 'it' : 'en');
  const codice = codiceDi(richiesta);
  // Formato di numeri e ore: quello della lingua mostrata (en-GB resta en-GB, il francese usa en-US)
  const locale = codice === 'it' ? 'it-IT' : /^en-[a-z]{2}$/i.test(richiesta) ? richiesta : 'en-US';
  const testi = TESTI[codice] || null;

  const riempi = (t, valori) => t.replace(/\{(\d+)\}/g, (_, i) => String(valori[i]));

  // Due usi: T('testo') e T`testo con ${valori}`. Senza traduzione resta l'italiano.
  function T(testo, ...valori) {
    const chiave = Array.isArray(testo) ? testo.reduce((s, pezzo, i) => `${s}{${i - 1}}${pezzo}`) : testo;
    return riempi((testi && testi[chiave]) ?? chiave, valori);
  }

  // Messaggi che arrivano già composti (dal server): si riconosce il testo, anche con valori dentro
  let modelli = null;
  function messaggio(testo) {
    if (!testi || !testo) return testo;
    if (testi[testo]) return testi[testo];
    modelli ||= Object.keys(testi).filter((k) => k.includes('{0}') && k.replace(/\{\d+\}/g, '').trim().length > 12).map((k) => [
      new RegExp(`^${k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d+\}/g, '(.+?)')}$`), k]);
    for (const [re, k] of modelli) {
      const m = String(testo).match(re);
      if (m) return riempi(testi[k], m.slice(1).map((v) => testi[v] || v));
    }
    return testo;
  }

  // Testi scritti nell'HTML: contenuto degli elementi e attributi che la persona legge o ascolta
  const ATTRIBUTI = ['title', 'aria-label', 'placeholder', 'alt'];
  function traduciNodo(radice) {
    if (!testi) return;
    const giro = document.createTreeWalker(radice, NodeFilter.SHOW_TEXT);
    while (giro.nextNode()) {
      const nodo = giro.currentNode;
      const pulito = nodo.data.replace(/\s+/g, ' ').trim();
      if (testi[pulito]) nodo.data = nodo.data.replace(/^(\s*)[\s\S]*?(\s*)$/, (_, a, b) => `${a}${testi[pulito]}${b}`);
    }
    radice.querySelectorAll(ATTRIBUTI.map((a) => `[${a}]`).join()).forEach((n) => ATTRIBUTI.forEach((a) => {
      const v = n.getAttribute(a);
      if (v && testi[v]) n.setAttribute(a, testi[v]);
    }));
    radice.querySelectorAll('template').forEach((t) => traduciNodo(t.content));
  }

  // Se Onshape non ha messo la lingua nell'indirizzo la si chiede all'account. I testi si
  // preparano al caricamento: se la lingua è un'altra la pagina si ricarica, una volta sola.
  async function conferma(chiedi, puoRicaricare) {
    if (daOnshape) return;
    let trovata = null;
    try { trovata = valido(await chiedi()); } catch { return; } // resta la lingua del browser
    if (!trovata || trovata === ricordata()) return;
    try { sessionStorage.setItem(CHIAVE, trovata); } catch { return; } // senza memoria si ricaricherebbe all'infinito
    if (codiceDi(trovata) !== codice && ricordata() === trovata && puoRicaricare()) location.reload();
  }

  return {
    codice,
    locale,
    origine: daOnshape ? 'Onshape' : daAccount ? 'account Onshape' : 'browser',
    T,
    messaggio,
    traduciNodo,
    conferma,
    decimali: (v) => (codice === 'it' ? String(v).replace('.', ',') : String(v)),
    perAI: codice === 'it'
      ? 'Rispondi in italiano. La persona usa Onshape in italiano: chiama i comandi come li vede (Raccordo, Smusso, Sposta faccia, Estrusione, Schizzo, Foro, Suddividi, Ripetizione circolare, elenco Funzioni, Zoom su selezione), con il nome inglese tra parentesi solo la prima volta.'
      : 'Rispondi SEMPRE in inglese, anche se queste istruzioni e lo stato del pannello sono in parte in italiano: la persona usa Onshape in inglese. Se ti scrive in un\'altra lingua, rispondi in quella. Chiama i comandi di Onshape con il nome inglese (Fillet, Chamfer, Move face, Extrude, Sketch, Hole, Split, Circular pattern, Feature list, Zoom to selection).',
  };
})();
const T = Lingua.T;
document.documentElement.lang = Lingua.codice;
