// Contenuti di CoForma: strategie, materiali, pezzo d'esempio, fonti e risposte della
// demo guidata. Le fonti esterne sono link veri; le ipotesi di calcolo di CoForma sono
// dichiarate come tali (fonte «stime», senza link).

/* —— Priorità e uso previsto —— */
const PRIORITA = [
  { k: 'resistenza', nome: 'Resistenza', input: 'pri-res' },
  { k: 'velocita', nome: 'Velocità di stampa e montaggio', breve: 'Velocità', input: 'pri-vel' },
  { k: 'estetica', nome: 'Estetica', input: 'pri-est' },
];
const PRIORITA_DEFAULT = { resistenza: 80, velocita: 60, estetica: 20 };
const livello = (v) => (v >= 67 ? 'Alta' : v >= 34 ? 'Media' : 'Bassa');

const USI = {
  carico: 'Regge un carico (ingranaggio, staffa, supporto)',
  montaggio: 'Prototipo da montare, senza carico',
  estetico: 'Pezzo estetico o modellino',
  altro: 'Altro / non lo so ancora',
};

/* —— Materiali: valori dalle schede tecniche (fonti con link) —— */
// flusso: mm³/s che CoForma ipotizza per stimare il tempo; prezzo: €/kg d'esempio.
// Entrambi si cambiano nella scheda «Fonti tecniche».
const MATERIALI = {
  PLA: { nome: 'PLA', densita: 1.24, trazioneXY: 52.3, trazioneZ: 40.5, flusso: 8, prezzo: 25, fonte: 'pla', densitaFonte: 'plaDensita',
    perche: 'Il PLA è il materiale di riferimento: facile da stampare e rigido. Tra gli strati (asse Z) regge 40,5 MPa sulla scheda tecnica.' },
  PETG: { nome: 'PETG', densita: 1.25, trazioneXY: 50.8, trazioneZ: 42.8, flusso: 6, prezzo: 28, fonte: 'petg', densitaFonte: 'petg',
    perche: 'Sulla scheda tecnica il PETG regge come il PLA lungo gli strati, un po\' meglio tra uno strato e l\'altro (42,8 contro 40,5 MPa). Si stampa più lentamente, quindi il tempo cresce.' },
  PA12: { nome: 'PA12', densita: 1.01, trazioneXY: 43, trazioneZ: 43, flusso: 5, prezzo: 60, fonte: 'pa12', densitaFonte: 'pa12',
    perche: 'Il nylon PA12 è più leggero (1,01 g/cm³) e la scheda dà 43 MPa a trazione. Si stampa più lentamente e costa di più: conviene se il pezzo deve resistere all\'usura, da verificare sulla scheda del tuo filo.' },
};

/* —— Strategie: tre ricette generiche che CoForma adatta al pezzo letto —— */
// profilo: impostazioni di stampa; parete/bossParete: spessori a cui CoForma porta il
// modello (null = non tocca il modello); soloCritiche: ispessisce solo sotto 0,8 mm.
// livelli 1–4 per Resistenza, Velocità, Estetica (le barrette nelle schede).
const STRATEGIE = {
  A: {
    id: 'A', nome: 'Massima resistenza',
    profilo: { materiale: 'PETG', riempimento: 60, perimetri: 4, layer: 0.2 },
    parete: 1.6, bossParete: 2.0, soloCritiche: false,
    livelli: { resistenza: 4, velocita: 1, estetica: 2 },
    idea: 'Ispessisce le parti sottili e stampa in PETG, con più perimetri e riempimento.',
  },
  B: {
    id: 'B', nome: 'Equilibrata',
    profilo: { materiale: 'PLA', riempimento: 40, perimetri: 3, layer: 0.2 },
    parete: 1.2, bossParete: 1.6, soloCritiche: true,
    livelli: { resistenza: 3, velocita: 3, estetica: 3 },
    idea: 'Tocca il modello solo dove la stampa rischierebbe di fallire; il resto lo sistemi tu con la guida.',
  },
  C: {
    id: 'C', nome: 'Stampa rapida',
    profilo: { materiale: 'PLA', riempimento: 15, perimetri: 2, layer: 0.28 },
    parete: null, bossParete: null, soloCritiche: false,
    livelli: { resistenza: 1, velocita: 4, estetica: 1 },
    idea: 'Non tocca il modello: strati più alti, due perimetri e poco riempimento.',
  },
};

/* —— Stime di stampa (ipotesi dichiarate, incertezza ±25%) —— */
function stimaStampa({ volume, area, altezza }, profilo, materiale, prezzi = {}) {
  const m = MATERIALI[materiale] || MATERIALI.PLA;
  if (!volume) return null;
  const guscio = Math.min(volume, (area || 0) * Math.max(profilo.perimetri * 0.42, 4 * profilo.layer) * 0.5);
  const estruso = guscio + (volume - guscio) * (profilo.riempimento / 100);
  const grammi = (estruso * m.densita) / 1000;
  const strati = (altezza || 10) / profilo.layer;
  const minuti = (estruso / m.flusso + strati * 4) / 60;
  const prezzo = prezzi[materiale] ?? m.prezzo;
  const robustezza = Math.min(100, Math.round((m.trazioneZ / 50) * (0.4 + 0.6 * (estruso / volume)) * 100));
  return { grammi, minuti, costo: (grammi / 1000) * prezzo, robustezza, incertezza: 25 };
}
const fmtMin = (min) => {
  const h = Math.floor(min / 60);
  const m = Math.round(min - h * 60);
  return h ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`;
};

/* —— Pezzo d'esempio quando CoForma non legge un modello: l'ingranaggio del Figma —— */
// Misure del modello di prova modello/ingranaggio-z24.step, analizzato con le stesse regole.
const DEMO = {
  modello: {
    documento: 'Ingranaggio riduttore (esempio)', elemento: 'Part Studio 1',
    ingombro_mm: { x: 52, y: 52, z: 12 }, volume_mm3: 14048, area_mm2: 10176,
    tipo: 'Ingranaggio cilindrico · 24 denti, modulo 2', foro: 'Ø 8 mm · vincolo fisso',
  },
  problemi: [
    { tipo: 'denti', facce: [], spigoli: [], dove: [], dati: { quanti: 48, denti: 24, modulo: 2, raggio: 0.8, lunghezza: 12, diametro: 52 } },
    { tipo: 'parete', facce: [], spigoli: [], dove: ['tra mozzo e corona, a raggiera'], dati: { spessore: 0.9, soglia: 1.2, critica: false, area: 1032, quanti: 6 },
      ritocchi: [{ facce: ['demo'], lati: 2 }] },
    { tipo: 'sbalzo', facce: [], spigoli: [], dove: ['sotto il labbro del mozzo, in alto'], dati: { area: 148, angolo: 63 } },
  ],
};

// Regola sulle fonti per l'AI (Claude, ChatGPT o Gemini): la usa la chat (assistente.js), anche per «Approfondisci».
// Il pannello legge la sezione «Fonti:» e mostra i link; segnala quelli non trovati nella ricerca.
const REGOLA_FONTI = `Fonti (obbligatorie, sempre)
- Per ogni informazione che non viene dal pannello o dal modello (stampa 3D, materiali, regole di progettazione, comandi di Onshape) usa prima la ricerca web (il tuo strumento di ricerca) e basati su quello che trovi.
- Chiudi sempre la risposta con una riga che contiene solo «Fonti:», seguita da una riga per fonte nella forma «1) Titolo della pagina — https://indirizzo-completo». Ogni link deve essere un indirizzo che hai trovato con la ricerca in questa conversazione: mai indirizzi ricostruiti a memoria. Non scrivere il nome di un sito senza il suo link.
- Se hai usato dati del pannello o del modello, aggiungi la riga «Pannello CoForma» o «Modello Onshape», senza link.
- Se per una cosa non hai trovato una fonte, scrivi «non verificato» accanto a quella cosa nel testo.
- Il pannello trasforma i link in pulsanti e segnala alla persona quelli che non vengono dalla tua ricerca.`;

/* —— Fonti ——
   Le esterne hanno un link vero e dicono a cosa servono in CoForma («usato per»);
   le interne vengono dal modello o dal pannello e non hanno link.
   Affidabilità (1–5): 5 = documentazione ufficiale o misura sul pezzo; 1 = da verificare. */
const SOURCES = {
  muro: { title: 'Spessore parete con ugello 0.4 mm', editore: 'Formlabs · guida', detail: 'Multipli di 0.4 mm: 1.2 mm sono tre perimetri, la base pratica per una parte funzionale', usatoPer: 'soglia delle pareti e delle nervature', reliability: '4/5 · guida di stampa', url: 'https://formlabs.com/blog/minimum-wall-thickness-3d-printing/', link: 'Apri la guida sullo spessore' },
  sbalzo: { title: 'Regola dei 45° nella stampa FDM', editore: 'Onshape · consigli di progettazione', detail: 'Oltre 45° dalla verticale serve un supporto; il limite reale dipende da raffreddamento e velocità', usatoPer: 'sbalzi e fori orizzontali', reliability: '4/5 · consigli di progettazione Onshape', url: 'https://www.onshape.com/en/resource-center/tech-tips/top-5-design-tips-for-3d-printing', link: 'Apri i consigli Onshape' },
  snap: { title: 'Clip snap-fit stampate in FDM', editore: 'Formlabs · guida', detail: 'Raccordi alla radice e braccio lungo e sottile riducono la deformazione; stampate in verticale sono più deboli', usatoPer: 'radice delle clip', reliability: '4/5 · guida di progettazione', url: 'https://formlabs.com/blog/designing-3d-printed-snap-fit-enclosures', link: 'Apri la guida snap-fit' },
  inserto: { title: 'Boss per inserti e viti in FDM', editore: 'SPIROL · white paper', detail: 'Boss di circa 1.5–2 volte il diametro dell\'inserto, con perimetri sufficienti', usatoPer: 'parete dei boss', reliability: '4/5 · prova di laboratorio', url: 'https://www.spirol.com/resources/white-papers/how-to-select-a-threaded-insert-for-your-3d-printed-assembly/', link: 'Apri il white paper' },
  raccordo: { title: 'Comando Fillet in Onshape', editore: 'Onshape · documentazione', detail: 'Guida ufficiale: come raccordare uno spigolo nel Part Studio', usatoPer: 'guida al comando Fillet', reliability: '5/5 · documentazione Onshape', url: 'https://cad.onshape.com/help/Content/fillet.htm', link: 'Apri la guida Fillet' },
  iso53: { title: 'ISO 53 · profilo di riferimento degli ingranaggi', editore: 'ISO · norma (scheda)', detail: 'Profilo di riferimento della dentiera: raggio di raccordo al piede 0,38 × modulo', usatoPer: 'raccordo alla base dei denti', reliability: '5/5 · norma tecnica', url: 'https://www.iso.org/standard/22643.html', link: 'Apri la scheda ISO 53' },
  pla: { title: 'Scheda tecnica PolyLite PLA', editore: 'Polymaker · TDS V5.3', detail: 'Trazione 52,3 MPa nel piano (X-Y) e 40,5 MPa tra gli strati (Z), ISO 527', usatoPer: 'robustezza del PLA nel Confronto', reliability: '4/5 · scheda del produttore', url: 'https://polymaker.com/wp-content/uploads/lana-downloads/PolyLite_PLA_TDS_V5.3.pdf', link: 'Apri la scheda PLA' },
  plaDensita: { title: 'Scheda tecnica Prusament PLA', editore: 'Prusa Polymers · TDS (copia MatterHackers)', detail: 'Densità 1,24 g/cm³ (ISO 1183)', usatoPer: 'peso e costo del PLA', reliability: '4/5 · scheda del produttore', url: 'https://www.matterhackers.com/r/xFvGl8', link: 'Apri la scheda Prusament PLA' },
  petg: { title: 'Dati tecnici dei filamenti Polymaker', editore: 'Polymaker · Technical Data at a Glance', detail: 'PolyLite PETG: densità 1,25 g/cm³, trazione 50,8 MPa (X-Y); la scheda V5.4 dà 42,8 MPa tra gli strati (Z)', usatoPer: 'peso, costo e robustezza del PETG', reliability: '4/5 · dati del produttore', url: 'https://wiki.polymaker.com/polymaker-products/polymaker-filaments/technical-data-at-a-glance', link: 'Apri i dati Polymaker' },
  pa12: { title: 'Scheda tecnica PA12', editore: 'Fil-A-Gehr · datasheet', detail: 'Densità 1010 kg/m³ (ISO 1183), sforzo a snervamento 43 MPa (ISO 527)', usatoPer: 'peso, costo e robustezza del PA12', reliability: '4/5 · scheda del produttore', url: 'https://cdn.shopify.com/s/files/1/0672/7306/4714/files/FIL-A-GEHR_PA12_Data.pdf', link: 'Apri la scheda PA12' },
  perimetri: { title: 'Perimetri e riempimento: prove di robustezza', editore: 'University of Wisconsin · prove di flessione', detail: 'Il riempimento non aumenta la resistenza in modo lineare; più pareti e più riempimento danno i pezzi più robusti', usatoPer: 'effetto di perimetri e riempimento nelle strategie', reliability: '3/5 · prova di laboratorio', url: 'https://additive-mfg.me.wisc.edu/?p=2774', link: 'Apri le prove' },
  onshapeApi: { title: 'Modello Onshape letto ora', editore: 'Onshape · API REST', detail: 'Parti, misure e feature del Part Studio aperto', usatoPer: 'nome, ingombro, volume e geometria del pezzo', reliability: '5/5 · dato del modello', url: null, link: null },
  misure: { title: 'Analisi geometrica del pezzo', editore: 'CoForma', detail: 'Spessori, spigoli e sbalzi misurati sulla mesh del pezzo: stima, non calcolo FEA', usatoPer: 'tutti i punti dell\'Analisi', reliability: '3/5 · stima geometrica', url: null, link: null },
  stime: { title: 'Ipotesi di calcolo di CoForma', editore: 'CoForma', detail: 'Guscio e riempimento dalla superficie e dal volume del pezzo, flusso della stampante e prezzo al kg d\'esempio: tempo e costo valgono ±25%', usatoPer: 'tempo, peso, costo e robustezza nel Confronto', reliability: '2/5 · stima da verificare', url: null, link: null },
  strategie: { title: 'Classifica delle strategie', editore: 'CoForma', detail: 'Ogni strategia ha un livello 1–4 per Resistenza, Velocità ed Estetica; la classifica pesa i livelli con le tue priorità', usatoPer: 'ordine delle strategie', reliability: '2/5 · regola di CoForma', url: null, link: null },
  general: { title: 'Conoscenza generale dell\'assistente', editore: 'CoForma', detail: 'Non verificata su questo pezzo: è uno spunto, non un dato', usatoPer: 'risposte senza una fonte precisa', reliability: '2/5 · da verificare', url: null, link: null },
};

function pickSources(...keys) {
  return keys.map((k) => SOURCES[k]).filter(Boolean);
}

/* —— Demo guidata: risposte preparate in base a parole chiave, sempre con fonti —— */
// ctx: { strategy, pezzo, avvisi, scelta } dal pannello
function inventReply(question, ctx = {}) {
  const q = question.toLowerCase();
  const s = ctx.strategy;
  const pezzo = ctx.pezzo || 'il pezzo';
  const primo = (ctx.avvisi || [])[0];

  if (s && /perch[eé] non la ([abc])/.test(q)) {
    const altra = STRATEGIE[q.match(/perch[eé] non la ([abc])/)[1].toUpperCase()];
    return { text: `La ${altra.id} · ${altra.nome} è pensata per un altro equilibrio: ${altra.idea.toLowerCase()} Con le tue priorità la ${s.id} rispetta meglio l'ordine che hai dato. Puoi comunque sceglierla: CoForma la registra come tua scelta.`, sources: pickSources('strategie', 'perimetri') };
  }
  if (s && /quanto pesa|peso|grammi|quanto costa|costo|tempo/.test(q)) {
    return { text: s.stima ? `Con la ${s.id} la stima è ${fmtMin(s.stima.minuti)} di stampa e circa ${Math.round(s.stima.grammi)} g di ${s.profilo.materiale} (${s.stima.costo.toFixed(2).replace('.', ',')} €). È una stima ±25%: il tempo vero lo dice lo slicer.` : 'Per stimare peso e tempo CoForma ha bisogno del volume del pezzo: apri un Part Studio in Onshape.', sources: pickSources('stime', MATERIALI[s.profilo.materiale].densitaFonte) };
  }
  if (s && /risch|contro|svantagg/.test(q)) {
    return { text: `I limiti della ${s.id}: ${s.contro.join(' ')}`, sources: pickSources('strategie', 'misure') };
  }
  if (s && /margine|basso|sicur/.test(q)) {
    return { text: `CoForma non calcola un coefficiente di sicurezza: dà un indice di robustezza ${s.stima ? `(${s.stima.robustezza}/100) ` : ''}che dipende dal materiale tra gli strati, dai perimetri e dal riempimento. Per un pezzo che lavora davvero serve una prova fisica.`, sources: pickSources('stime', 'perimetri') };
  }
  if (/fillet|raccord|denti|piede/.test(q)) {
    return { text: 'Il raccordo lo fai tu con Fillet: scegli Fillet nella barra in alto, seleziona gli spigoli indicati nell\'Analisi, scrivi il raggio e conferma. Per un ingranaggio basta raccordare un vano e ripeterlo con Circular pattern. Poi premi «Ho fatto: ricontrolla».', sources: pickSources('raccordo', 'iso53') };
  }
  if (/perch[eé].*(io|devo farlo)|non coforma/.test(q)) {
    return { text: 'Perché è un comando che ti servirà ancora: se lo esegui tu, la prossima volta lo sai fare senza aiuto. CoForma ti mostra dove e perché, poi controlla il risultato. Le strategie invece le applica CoForma, solo quando le selezioni tu, e le puoi annullare.', sources: pickSources('general') };
  }
  if (/nervatur|parete|spess/.test(q)) {
    return { text: 'Con ugello da 0,4 mm una parete sotto 1,2 mm si stampa con linee incomplete. CoForma propone di portarla alla soglia del profilo di stampa scelto (1,2 mm con tre perimetri). Lo vedi nel punto dell\'Analisi con la guida a Move face.', sources: pickSources('muro', 'misure') };
  }
  if (/sbalz|support|45/.test(q)) {
    return { text: 'Oltre 45° dalla verticale uno strato sporge troppo e serve un supporto. Prima prova a ruotare il pezzo nello slicer; se non basta, uno smusso a 45° con Chamfer fa salire la stampa a gradini.', sources: pickSources('sbalzo', 'misure') };
  }
  if (/pla|petg|pa12|nylon|material|filamento/.test(q)) {
    return { text: 'Nel Confronto puoi provare PLA, PETG e PA12 sul tuo pezzo: cambiano tempo, peso, costo e robustezza stimati. I valori vengono dalle schede tecniche dei produttori e cambiano tra marche e lotti: controlla la scheda della tua bobina.', sources: pickSources('pla', 'petg', 'pa12', 'stime') };
  }
  if (/± ?\d|incertezz|significa/.test(q)) {
    return { text: 'L\'incertezza dice quanto può sbagliare la stima: ±25% vuol dire che 40 minuti possono essere tra 30 e 50. Le misure di spessore invece sono dirette sulla forma del pezzo e sbagliano poco.', sources: pickSources('stime', 'misure') };
  }
  if (/da dove|fonti|numeri/.test(q)) {
    return { text: 'Le misure vengono dal modello letto da Onshape; le regole (pareti, sbalzi, raccordi) da guide e norme con link; tempo e costo da ipotesi di CoForma, dichiarate ±25%. Le trovi tutte in «Fonti tecniche».', sources: pickSources('onshapeApi', 'misure', 'stime') };
  }
  if (/strateg|consigl|scegli|quale/.test(q)) {
    return { text: `${ctx.scelta ? `Hai applicato la ${ctx.scelta}.` : 'Le strategie si generano in Vincoli, dopo le priorità.'} La classifica pesa Resistenza, Velocità ed Estetica con i valori che hai dato: la più alta è evidenziata, ma la scelta resta tua.`, sources: pickSources('strategie') };
  }
  if (primo && /cosa|problem|punt|controll/.test(q)) {
    return { text: `Su ${pezzo} il punto più importante è «${primo.title}»: ${primo.cosa}`, sources: pickSources('misure', ...primo.fonti) };
  }
  if (s) {
    return { text: `La ${s.id} · ${s.nome}: ${s.cosa} Chiedimi pro, contro, peso o perché non un'altra.`, sources: pickSources('strategie') };
  }
  return { text: `Posso aiutarti su ${pezzo}: strategie, punti dell'Analisi, comandi di Onshape, materiali e fonti. Ogni risposta ha le sue fonti.`, sources: pickSources('misure', 'general') };
}

const CHAT_SUGGESTIONS = {
  general: [
    ['Cosa significa ± 25%?', 'Cosa significa ± 25%?'],
    ['Dov\'è il comando Fillet?', 'Dov\'è il comando Fillet e come lo uso?'],
    ['Da dove vengono i numeri?', 'Da dove vengono i numeri?'],
    ['Perché lo faccio io?', 'Perché il raccordo devo farlo io e non CoForma?'],
  ],
  strategy: [
    ['Quanto pesa in più?', 'Quanto pesa in più e quanto tempo serve?'],
    ['Quali sono i rischi?', 'Quali sono i rischi di questa strategia?'],
    ['Quanto è sicura?', 'Quanto è basso il margine di sicurezza?'],
  ],
};
