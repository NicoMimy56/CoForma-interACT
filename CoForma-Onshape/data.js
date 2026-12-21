// Contenuti di CoForma: strategie, materiali, pezzo d'esempio, fonti e risposte della
// demo guidata. Le fonti esterne sono link veri; le ipotesi di calcolo di CoForma sono
// dichiarate come tali (fonte «stime», senza link).

/* —— Priorità e uso previsto —— */
const PRIORITA = [
  { k: 'resistenza', nome: T('Resistenza'), input: 'pri-res' },
  { k: 'velocita', nome: T('Velocità di stampa e montaggio'), breve: T('Velocità'), input: 'pri-vel' },
  { k: 'estetica', nome: T('Estetica'), input: 'pri-est' },
];
// Nessuna priorità già data: i valori li sceglie la persona
const PRIORITA_DEFAULT = { resistenza: 0, velocita: 0, estetica: 0 };
const livello = (v) => (v >= 67 ? T('Alta') : v >= 34 ? T('Media') : T('Bassa'));

const USI = {
  carico: T('Regge un carico (ingranaggio, staffa, supporto)'),
  montaggio: T('Prototipo da montare, senza carico'),
  estetico: T('Pezzo estetico o modellino'),
  altro: T('Altro / non lo so ancora'),
};

/* —— Materiali: valori dalle schede tecniche (fonti con link) —— */
// flusso: mm³/s che CoForma ipotizza per stimare il tempo; prezzo: €/kg d'esempio.
// Entrambi si cambiano nella scheda «Fonti tecniche».
// caldo: °C a cui il provino comincia a piegarsi (HDT a 0,45 MPa); null = non c'è sulla scheda.
// trazioneZ null = la scheda non la dà: per quel materiale l'indice di robustezza non si calcola.
// bisogni: per cosa si sceglie (chiavi di BISOGNI); attenzione: cosa serve per stamparlo.
const MATERIALI = {
  PLA: { nome: 'PLA', densita: 1.24, trazioneXY: 52.3, trazioneZ: 40.5, caldo: 60, flusso: 8, prezzo: 25, fonte: 'pla', densitaFonte: 'plaDensita',
    bisogni: ['facile'], adatto: T('Prototipi e pezzi che stanno al fresco.'), attenzione: T('Si ammorbidisce verso i 60 °C, per esempio in auto al sole.'),
    perche: T('PLA: facile da stampare e rigido, ma teme il caldo (circa 60 °C).') },
  PETG: { nome: 'PETG', densita: 1.25, trazioneXY: 50.8, trazioneZ: 42.8, caldo: 78, flusso: 6, prezzo: 28, fonte: 'petg', densitaFonte: 'petg',
    bisogni: ['facile', 'aperto'], adatto: T('Pezzi funzionali di tutti i giorni, anche all\'aperto.'), attenzione: T('Può scheggiarsi se cade; tende a lasciare fili.'),
    perche: T('PETG: tra gli strati regge un po\' più del PLA (42,8 contro 40,5 MPa) e sopporta più caldo. Si stampa più lentamente.') },
  ABS: { nome: 'ABS', densita: 1.04, trazioneXY: 33.4, trazioneZ: 29.7, caldo: 100, flusso: 8, prezzo: 25, fonte: 'abs', densitaFonte: 'abs',
    bisogni: ['calore', 'urti'], adatto: T('Pezzi che prendono colpi o stanno vicino a fonti di calore.'), attenzione: T('Servono stampante chiusa e stanza areata: si deforma ed emette vapori.'),
    perche: T('ABS: leggero, regge gli urti e circa 100 °C. Tra gli strati è più debole del PLA (29,7 contro 40,5 MPa).') },
  ASA: { nome: 'ASA', densita: 1.13, trazioneXY: 43.8, trazioneZ: 32, caldo: 103, flusso: 8, prezzo: 32, fonte: 'asa', densitaFonte: 'asa',
    bisogni: ['aperto', 'calore'], adatto: T('Pezzi che restano fuori, al sole e alla pioggia.'), attenzione: T('Servono stampante chiusa e stanza areata.'),
    perche: T('ASA: simile all\'ABS ma resiste ai raggi UV. Regge circa 103 °C; tra gli strati 32 MPa.') },
  TPU: { nome: 'TPU', densita: 1.22, trazioneXY: null, trazioneZ: null, caldo: null, flusso: 2.5, prezzo: 35, fonte: 'tpu', densitaFonte: 'tpu',
    bisogni: ['flessibile', 'urti', 'usura'], adatto: T('Guarnizioni, piedini, paracolpi, cover.'), attenzione: T('È gomma: non va bene per parti rigide come un ingranaggio. Si stampa piano.'),
    perche: T('TPU 95A: flessibile, si allunga di oltre 5 volte prima di rompersi. La robustezza non si confronta con quella dei materiali rigidi. Si stampa molto più lentamente.') },
  PC: { nome: 'PC', densita: 1.19, trazioneXY: 69.1, trazioneZ: 52.8, caldo: 111, flusso: 5, prezzo: 45, fonte: 'pc', densitaFonte: 'pc',
    bisogni: ['carico', 'calore'], adatto: T('Pezzi sotto carico che si scaldano.'), attenzione: T('Difficile: ugello oltre 260 °C, stampante chiusa, filo ben asciutto.'),
    perche: T('Policarbonato: tra gli strati regge 52,8 MPa, contro 40,5 del PLA, e sopporta circa 111 °C. È più difficile da stampare.') },
  PA12: { nome: 'PA12', densita: 1.01, trazioneXY: 43, trazioneZ: 43, caldo: null, flusso: 5, prezzo: 60, fonte: 'pa12', densitaFonte: 'pa12',
    bisogni: ['usura'], adatto: T('Ingranaggi, perni e parti che strisciano.'), attenzione: T('Assorbe umidità: va asciugato prima di stampare.'),
    perche: T('Nylon PA12: leggero (1,01 g/cm³) e adatto alle parti che strisciano. Costa di più e si stampa più lentamente.') },
  'PA6-CF': { nome: 'PA6-CF', densita: 1.17, trazioneXY: 109.3, trazioneZ: 54, caldo: 215, flusso: 5, prezzo: 90, fonte: 'pa6cf', densitaFonte: 'pa6cf',
    bisogni: ['carico', 'calore'], adatto: T('Parti rigide molto caricate, al posto del metallo leggero.'), attenzione: T('Serve un ugello temprato. Con l\'umidità la resistenza tra gli strati scende da 54 a 25,5 MPa.'),
    perche: T('Nylon con fibra di carbonio: il più resistente della lista se resta asciutto (54 MPa tra gli strati; 25,5 se prende umidità). Vuole un ugello temprato e costa di più.') },
};

// Il bisogno filtra i materiali del Confronto
const BISOGNI = {
  facile: T('Facile da stampare'),
  carico: T('Regge un carico'),
  calore: T('Resiste al calore (da 100 °C)'),
  aperto: T('Sta all\'aperto'),
  urti: T('Prende colpi'),
  usura: T('Striscia o si consuma'),
  flessibile: T('Deve essere flessibile'),
};

/* —— Strategie: tre ricette generiche che CoForma adatta al pezzo letto —— */
// profilo: impostazioni di stampa; parete/bossParete: spessori a cui CoForma porta il
// modello (null = non tocca il modello); soloCritiche: ispessisce solo sotto 0,8 mm.
// livelli 1–4 per Resistenza, Velocità, Estetica (le barrette nelle schede).
const STRATEGIE = {
  A: {
    id: 'A', nome: T('Massima resistenza'),
    profilo: { materiale: 'PETG', riempimento: 60, perimetri: 4, layer: 0.2 },
    parete: 1.6, bossParete: 2.0, soloCritiche: false,
    livelli: { resistenza: 4, velocita: 1, estetica: 2 },
    idea: T('Ispessisce le parti sottili e stampa in PETG, con più perimetri e riempimento.'),
  },
  B: {
    id: 'B', nome: T('Equilibrata'),
    profilo: { materiale: 'PLA', riempimento: 40, perimetri: 3, layer: 0.2 },
    parete: 1.2, bossParete: 1.6, soloCritiche: true,
    livelli: { resistenza: 3, velocita: 3, estetica: 3 },
    idea: T('Tocca il modello solo dove la stampa rischierebbe di fallire; il resto lo sistemi tu con la guida.'),
  },
  C: {
    id: 'C', nome: T('Stampa rapida'),
    profilo: { materiale: 'PLA', riempimento: 15, perimetri: 2, layer: 0.28 },
    parete: null, bossParete: null, soloCritiche: false,
    livelli: { resistenza: 1, velocita: 4, estetica: 1 },
    idea: T('Non tocca il modello: strati più alti, due perimetri e poco riempimento.'),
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
  const robustezza = m.trazioneZ == null ? null : Math.min(100, Math.round((m.trazioneZ / 50) * (0.4 + 0.6 * (estruso / volume)) * 100));
  return { grammi, minuti, costo: (grammi / 1000) * prezzo, robustezza, incertezza: 25 };
}
const fmtRob = (s) => (s.robustezza == null ? T('non confrontabile') : `${s.robustezza}/100`);
const fmtMin = (min) => {
  const h = Math.floor(min / 60);
  const m = Math.round(min - h * 60);
  return h ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`;
};

/* —— Pezzo d'esempio quando CoForma non legge un modello: l'ingranaggio del Figma —— */
// Misure del modello di prova modello/ingranaggio-z24.step, analizzato con le stesse regole.
const DEMO = {
  modello: {
    documento: T('Ingranaggio riduttore (esempio)'), elemento: 'Part Studio 1',
    ingombro_mm: { x: 52, y: 52, z: 12 }, volume_mm3: 14048, area_mm2: 10176,
    tipo: T('Ingranaggio cilindrico · 24 denti, modulo 2'), foro: T('Ø 8 mm · vincolo fisso'),
  },
  problemi: [
    { tipo: 'denti', facce: [], spigoli: [], dove: [], dati: { quanti: 48, denti: 24, modulo: 2, raggio: 0.8, lunghezza: 12, diametro: 52 } },
    { tipo: 'parete', facce: [], spigoli: [], dove: [T('tra mozzo e corona, a raggiera')], dati: { spessore: 0.9, soglia: 1.2, critica: false, area: 1032, quanti: 6 },
      ritocchi: [{ facce: ['demo'], lati: 2 }] },
    { tipo: 'sbalzo', facce: [], spigoli: [], dove: [T('sotto il labbro del mozzo, in alto')], dati: { area: 148, angolo: 63 } },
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
  muro: { title: T('Spessore parete con ugello 0.4 mm'), editore: T('Formlabs · guida'), detail: T('Multipli di 0.4 mm: 1.2 mm sono tre perimetri, la base pratica per una parte funzionale'), usatoPer: T('soglia delle pareti e delle nervature'), reliability: T('4/5 · guida di stampa'), url: 'https://formlabs.com/blog/minimum-wall-thickness-3d-printing/', link: T('Apri la guida sullo spessore') },
  sbalzo: { title: T('Regola dei 45° nella stampa FDM'), editore: T('Onshape · consigli di progettazione'), detail: T('Oltre 45° dalla verticale serve un supporto; il limite reale dipende da raffreddamento e velocità'), usatoPer: T('sbalzi e fori orizzontali'), reliability: T('4/5 · consigli di progettazione Onshape'), url: 'https://www.onshape.com/en/resource-center/tech-tips/top-5-design-tips-for-3d-printing', link: T('Apri i consigli Onshape') },
  snap: { title: T('Clip snap-fit stampate in FDM'), editore: T('Formlabs · guida'), detail: T('Raccordi alla radice e braccio lungo e sottile riducono la deformazione; stampate in verticale sono più deboli'), usatoPer: T('radice delle clip'), reliability: T('4/5 · guida di progettazione'), url: 'https://formlabs.com/blog/designing-3d-printed-snap-fit-enclosures', link: T('Apri la guida snap-fit') },
  inserto: { title: T('Boss per inserti e viti in FDM'), editore: 'SPIROL · white paper', detail: T('Boss di circa 1.5–2 volte il diametro dell\'inserto, con perimetri sufficienti'), usatoPer: T('parete dei boss'), reliability: T('4/5 · prova di laboratorio'), url: 'https://www.spirol.com/resources/white-papers/how-to-select-a-threaded-insert-for-your-3d-printed-assembly/', link: T('Apri il white paper') },
  raccordo: { title: T('Comando Raccordo (Fillet) in Onshape'), editore: T('Onshape · documentazione'), detail: T('Guida ufficiale: come raccordare uno spigolo nel Part Studio'), usatoPer: T('guida al comando Raccordo'), reliability: T('5/5 · documentazione Onshape'), url: Lingua.codice === 'it' ? 'https://cad.onshape.com/help/it_IT/Content/PartStudio/fillet.htm' : 'https://cad.onshape.com/help/Content/PartStudio/fillet.htm', link: T('Apri la guida Raccordo') },
  iso53: { title: T('ISO 53 · profilo di riferimento degli ingranaggi'), editore: T('ISO · norma (scheda)'), detail: T('Profilo di riferimento della dentiera: raggio di raccordo al piede 0,38 × modulo'), usatoPer: T('raccordo alla base dei denti'), reliability: T('5/5 · norma tecnica'), url: 'https://www.iso.org/standard/22643.html', link: T('Apri la scheda ISO 53') },
  pla: { title: T('Scheda tecnica PolyLite PLA'), editore: 'Polymaker · TDS V5.4', detail: T('Trazione 52,3 MPa nel piano (X-Y) e 40,5 MPa tra gli strati (Z), ISO 527'), usatoPer: T('robustezza del PLA nel Confronto'), reliability: T('4/5 · scheda del produttore'), url: 'https://wiki.polymaker.com/polymaker-products/more-about-our-products/documents/technical-data-sheets/pla/polylite-tm-pla', link: T('Apri la scheda PLA') },
  plaDensita: { title: T('Scheda tecnica Prusament PLA'), editore: T('Prusa Polymers · TDS (copia MatterHackers)'), detail: T('Densità 1,24 g/cm³ (ISO 1183)'), usatoPer: T('peso e costo del PLA'), reliability: T('4/5 · scheda del produttore'), url: 'https://www.matterhackers.com/r/xFvGl8', link: T('Apri la scheda Prusament PLA') },
  petg: { title: T('Dati tecnici dei filamenti Polymaker'), editore: 'Polymaker · Technical Data at a Glance', detail: T('PolyLite PETG: densità 1,25 g/cm³, trazione 50,8 MPa (X-Y); la scheda V5.4 dà 42,8 MPa tra gli strati (Z)'), usatoPer: T('peso, costo e robustezza del PETG'), reliability: T('4/5 · dati del produttore'), url: 'https://wiki.polymaker.com/polymaker-products/polymaker-filaments/technical-data-at-a-glance', link: T('Apri i dati Polymaker') },
  pa12: { title: T('Scheda tecnica PA12'), editore: 'Fil-A-Gehr · datasheet', detail: T('Densità 1010 kg/m³ (ISO 1183), sforzo a snervamento 43 MPa (ISO 527)'), usatoPer: T('peso, costo e robustezza del PA12'), reliability: T('4/5 · scheda del produttore'), url: 'https://cdn.shopify.com/s/files/1/0672/7306/4714/files/FIL-A-GEHR_PA12_Data.pdf', link: T('Apri la scheda PA12') },
  abs: { title: T('Scheda tecnica PolyLite ABS'), editore: 'Polymaker · TDS V5.6', detail: T('Densità 1,04 g/cm³; trazione 33,4 MPa (X-Y) e 29,7 MPa (Z); HDT 100 °C'), usatoPer: T('peso, costo e robustezza dell\'ABS'), reliability: T('4/5 · scheda del produttore'), url: 'https://polymaker.com/wp-content/uploads/lana-downloads/TDS_Polymaker_PolyLite-ABS_V5.6_2025-12-30_EN.pdf', link: T('Apri la scheda ABS') },
  asa: { title: T('Scheda tecnica Polymaker ASA'), editore: 'Polymaker · Technical Data Sheets', detail: T('Densità 1,13 g/cm³; trazione 43,8 MPa (X-Y) e 32 MPa (Z); HDT 103 °C'), usatoPer: T('peso, costo e robustezza dell\'ASA'), reliability: T('4/5 · scheda del produttore'), url: 'https://wiki.polymaker.com/polymaker-products/more-about-our-products/documents/technical-data-sheets/abs-asa/polymaker-tm-asa', link: T('Apri la scheda ASA') },
  tpu: { title: T('Scheda tecnica PolyFlex TPU95'), editore: 'Polymaker · Technical Data Sheets', detail: T('Densità 1,20–1,24 g/cm³; allungamento a rottura 551% (X-Y); la resistenza tra gli strati non è indicata'), usatoPer: T('peso e costo del TPU'), reliability: T('4/5 · scheda del produttore'), url: 'https://wiki.polymaker.com/polymaker-products/more-about-our-products/documents/technical-data-sheets/tpu/polyflex-tm-tpu95', link: T('Apri la scheda TPU') },
  pc: { title: T('Scheda tecnica PolyLite PC'), editore: 'Polymaker · Technical Data Sheets', detail: T('Densità 1,19 g/cm³; trazione 69,1 MPa (X-Y) e 52,8 MPa (Z); HDT 111 °C'), usatoPer: T('peso, costo e robustezza del PC'), reliability: T('4/5 · scheda del produttore'), url: 'https://wiki.polymaker.com/polymaker-products/more-about-our-products/documents/technical-data-sheets/polycarbonate/polylite-tm-pc', link: T('Apri la scheda PC') },
  pa6cf: { title: T('Scheda tecnica Fiberon PA6-CF20'), editore: 'Polymaker Fiberon · TDS V1.1', detail: T('Densità 1,17 g/cm³; provini ricotti: 109,3 MPa (X-Y) e 54 MPa (Z) asciutti, 25,5 MPa (Z) con umidità 5,3%; HDT 215 °C'), usatoPer: T('peso, costo e robustezza del PA6-CF'), reliability: T('4/5 · scheda del produttore'), url: 'https://fiberon.polymaker.com/wp-content/uploads/TDS_FIBERON-PA6-CF20_V1.1_EN.pdf', link: T('Apri la scheda PA6-CF') },
  materiali: { title: T('Guida ai materiali per la stampa 3D'), editore: 'Polymaker Wiki', detail: T('Per cosa si usa ogni materiale e cosa serve per stamparlo'), usatoPer: T('scelta del materiale in base al bisogno'), reliability: T('3/5 · guida del produttore'), url: 'https://wiki.polymaker.com/the-basics/3d-printing-materials', link: T('Apri la guida ai materiali') },
  perimetri: { title: T('Perimetri e riempimento: prove di robustezza'), editore: T('University of Wisconsin · prove di flessione'), detail: T('Il riempimento non aumenta la resistenza in modo lineare; più pareti e più riempimento danno i pezzi più robusti'), usatoPer: T('effetto di perimetri e riempimento nelle strategie'), reliability: T('3/5 · prova di laboratorio'), url: 'https://additive-mfg.me.wisc.edu/?p=2774', link: T('Apri le prove') },
  onshapeApi: { title: T('Modello Onshape letto ora'), editore: T('Onshape · API REST'), detail: T('Parti, misure e feature del Part Studio aperto'), usatoPer: T('nome, ingombro, volume e geometria del pezzo'), reliability: T('5/5 · dato del modello'), url: null, link: null },
  misure: { title: T('Analisi geometrica del pezzo'), editore: 'CoForma', detail: T('Spessori, spigoli e sbalzi misurati sulla mesh del pezzo: stima, non calcolo FEA'), usatoPer: T('tutti i punti dell\'Analisi'), reliability: T('3/5 · stima geometrica'), url: null, link: null },
  stime: { title: T('Ipotesi di calcolo di CoForma'), editore: 'CoForma', detail: T('Guscio e riempimento dalla superficie e dal volume del pezzo, flusso della stampante e prezzo al kg d\'esempio: tempo e costo valgono ±25%'), usatoPer: T('tempo, peso, costo e robustezza nel Confronto'), reliability: T('2/5 · stima da verificare'), url: null, link: null },
  strategie: { title: T('Classifica delle strategie'), editore: 'CoForma', detail: T('Ogni strategia ha un livello 1–4 per Resistenza, Velocità ed Estetica; la classifica pesa i livelli con le tue priorità'), usatoPer: T('ordine delle strategie'), reliability: T('2/5 · regola di CoForma'), url: null, link: null },
  general: { title: T('Conoscenza generale dell\'assistente'), editore: 'CoForma', detail: T('Non verificata su questo pezzo: è uno spunto, non un dato'), usatoPer: T('risposte senza una fonte precisa'), reliability: T('2/5 · da verificare'), url: null, link: null },
};

function pickSources(...keys) {
  return keys.map((k) => SOURCES[k]).filter(Boolean);
}

/* —— Demo guidata: risposte preparate in base a parole chiave, sempre con fonti —— */
// ctx: { strategy, pezzo, avvisi, scelta } dal pannello
function inventReply(question, ctx = {}) {
  const q = question.toLowerCase();
  const s = ctx.strategy;
  const pezzo = ctx.pezzo || T('il pezzo');
  const primo = (ctx.avvisi || [])[0];

  if (s && /(?:perch[eé] non la|why not) ([abc])\b/.test(q)) {
    const altra = STRATEGIE[q.match(/(?:perch[eé] non la|why not) ([abc])\b/)[1].toUpperCase()];
    return { text: T`La ${altra.id} · ${altra.nome} è pensata per un altro equilibrio: ${altra.idea.toLowerCase()} Con le tue priorità la ${s.id} rispetta meglio l'ordine che hai dato. Puoi comunque sceglierla: CoForma la registra come tua scelta.`, sources: pickSources('strategie', 'perimetri') };
  }
  if (s && /quanto pesa|peso|grammi|quanto costa|costo|tempo|weigh|gram|cost|how long|time/.test(q)) {
    return { text: s.stima ? T`Con la ${s.id} la stima è ${fmtMin(s.stima.minuti)} di stampa e circa ${Math.round(s.stima.grammi)} g di ${s.profilo.materiale} (${Lingua.decimali(s.stima.costo.toFixed(2))} €). È una stima ±25%: il tempo vero lo dice lo slicer.` : T('Per stimare peso e tempo CoForma ha bisogno del volume del pezzo: apri un Part Studio in Onshape.'), sources: pickSources('stime', MATERIALI[s.profilo.materiale].densitaFonte) };
  }
  if (s && /risch|contro|svantagg|risk|cons\b|downside|drawback/.test(q)) {
    return { text: T`I limiti della ${s.id}: ${s.contro.join(' ')}`, sources: pickSources('strategie', 'misure') };
  }
  if (s && /margine|basso|sicur|margin|safe/.test(q)) {
    return { text: T`CoForma non calcola un coefficiente di sicurezza: dà un indice di robustezza ${s.stima ? `(${fmtRob(s.stima)}) ` : ''}che dipende dal materiale tra gli strati, dai perimetri e dal riempimento. Per un pezzo che lavora davvero serve una prova fisica.`, sources: pickSources('stime', 'perimetri') };
  }
  if (/perch[eé].*(io|devo farlo)|non coforma|why.*(do i|myself|have to)|not coforma/.test(q)) {
    return { text: T('Perché è un comando che ti servirà ancora: se lo esegui tu, la prossima volta lo sai fare senza aiuto. CoForma ti mostra dove e perché, poi controlla il risultato. Le strategie invece le applica CoForma, solo quando le selezioni tu, e le puoi annullare.'), sources: pickSources('general') };
  }
  if (/fillet|raccord|denti|piede|teeth|tooth/.test(q)) {
    return { text: T('Il raccordo lo fai tu: scegli Raccordo (in inglese Fillet) nella barra in alto, seleziona gli spigoli indicati nell\'Analisi, scrivi il raggio e conferma. Per un ingranaggio basta raccordare un vano e ripeterlo con Ripetizione circolare. Poi premi «Ho fatto: ricontrolla».'), sources: pickSources('raccordo', 'iso53') };
  }
  if (/nervatur|parete|spess|\brib|wall|thick/.test(q)) {
    return { text: T('Con ugello da 0,4 mm una parete sotto 1,2 mm si stampa con linee incomplete. CoForma propone di portarla alla soglia del profilo di stampa scelto (1,2 mm con tre perimetri). Lo vedi nel punto dell\'Analisi con la guida a Sposta faccia.'), sources: pickSources('muro', 'misure') };
  }
  if (/sbalz|support|overhang|45/.test(q)) {
    return { text: T('Oltre 45° dalla verticale uno strato sporge troppo e serve un supporto. Prima prova a ruotare il pezzo nello slicer; se non basta, uno smusso a 45° con Smusso fa salire la stampa a gradini.'), sources: pickSources('sbalzo', 'misure') };
  }
  if (/\b(pla|petg|abs|asa|tpu|pc|pa12|pa6)\b|nylon|policarbonato|polycarbonate|gomma|rubber|flessibil|flexible|material|filament/.test(q)) {
    const uno = Object.values(MATERIALI).find((m) => new RegExp(`\\b${m.nome.toLowerCase()}\\b`).test(q));
    if (uno) return { text: T`${uno.perche} Adatto a: ${uno.adatto} Attenzione: ${uno.attenzione}`, sources: pickSources(uno.fonte, 'materiali') };
    return { text: T`Dipende da cosa deve fare il pezzo. Nel Confronto scegli il bisogno (per esempio «${BISOGNI.aperto}») e CoForma mostra i materiali adatti: ${Object.keys(MATERIALI).join(', ')}. I valori cambiano tra marche: controlla la scheda della tua bobina.`, sources: pickSources('materiali', 'stime') };
  }
  if (/± ?\d|incertezz|significa|uncertain|mean/.test(q)) {
    return { text: T('L\'incertezza dice quanto può sbagliare la stima: ±25% vuol dire che 40 minuti possono essere tra 30 e 50. Le misure di spessore invece sono dirette sulla forma del pezzo e sbagliano poco.'), sources: pickSources('stime', 'misure') };
  }
  if (/da dove|fonti|numeri|where.*from|source|number/.test(q)) {
    return { text: T('Le misure vengono dal modello letto da Onshape; le regole (pareti, sbalzi, raccordi) da guide e norme con link; tempo e costo da ipotesi di CoForma, dichiarate ±25%. Le trovi tutte in «Fonti tecniche».'), sources: pickSources('onshapeApi', 'misure', 'stime') };
  }
  if (/strateg|consigl|scegli|quale|recommend|choose|which/.test(q)) {
    return { text: T`${ctx.scelta ? T`Hai applicato la ${ctx.scelta}.` : T('Le strategie si generano in Vincoli, dopo le priorità.')} La classifica pesa Resistenza, Velocità ed Estetica con i valori che hai dato: la più alta è evidenziata, ma la scelta resta tua.`, sources: pickSources('strategie') };
  }
  if (primo && /cosa|problem|punt|controll|what|issue|point|check/.test(q)) {
    return { text: T`Su ${pezzo} il punto più importante è «${primo.title}»: ${primo.cosa}`, sources: pickSources('misure', ...primo.fonti) };
  }
  if (s) {
    return { text: T`La ${s.id} · ${s.nome}: ${s.cosa} Chiedimi pro, contro, peso o perché non un'altra.`, sources: pickSources('strategie') };
  }
  return { text: T`Posso aiutarti su ${pezzo}: strategie, punti dell'Analisi, comandi di Onshape, materiali e fonti. Ogni risposta ha le sue fonti.`, sources: pickSources('misure', 'general') };
}

const CHAT_SUGGESTIONS = {
  general: [
    [T('Cosa significa ± 25%?'), T('Cosa significa ± 25%?')],
    [T('Dov\'è il comando Raccordo?'), T('Dov\'è il comando Raccordo e come lo uso?')],
    [T('Da dove vengono i numeri?'), T('Da dove vengono i numeri?')],
    [T('Perché lo faccio io?'), T('Perché il raccordo devo farlo io e non CoForma?')],
  ],
  strategy: [
    [T('Quanto pesa in più?'), T('Quanto pesa in più e quanto tempo serve?')],
    [T('Quali sono i rischi?'), T('Quali sono i rischi di questa strategia?')],
    [T('Quanto è sicura?'), T('Quanto è basso il margine di sicurezza?')],
  ],
};
