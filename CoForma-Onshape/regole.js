// CoForma · regole di spiegazione. analisi.js dice COSA si misura e DOVE; qui si dice
// cosa succede, PERCHÉ, cosa puoi fare, la GUIDA al comando di Onshape passo per passo,
// il perché del valore proposto e come verificarlo. Le cifre arrivano dalle misure,
// mai inventate. Le correzioni dei punti le fa la persona: CoForma guida.
// I testi sono in testo semplice: il pannello li scrive come testo, mai come HTML.

(function (root) {
  const n = (v) => String(v).replace('.', ',');
  const mm = (v) => `${n(Math.round(v * 100) / 100)} mm`;
  const volte = (q) => (q > 1 ? ` (${q} punti uguali)` : '');
  const RICONTROLLA = { t: 'Torna qui e premi «Ho fatto: ricontrolla»', d: 'CoForma rilegge il pezzo da Onshape e ti dice se il punto è risolto.' };
  const INCERTEZZA = {
    bassa: { livello: 1, testo: 'bassa · misura diretta sulla forma del pezzo' },
    media: { livello: 2, testo: 'media · stima sulla forma, non una simulazione' },
    alta: { livello: 3, testo: 'alta · dipende da stampante, materiale e orientamento' },
  };

  // Ogni regola riceve il problema e il contesto (orientamento, profilo di stampa).
  // fonti: chiavi di SOURCES in data.js (solo link veri).
  const REGOLE = {
    denti: (p) => {
      const d = p.dati;
      return {
        titolo: 'Spigolo vivo alla base dei denti',
        breve: `${d.quanti} spigoli senza raccordo`,
        dove: `alla base di tutti i ${d.denti} denti, tra il fianco e il fondo del vano`,
        cosa: `Alla base di ognuno dei ${d.denti} denti lo spigolo è vivo: tra il fianco del dente e il fondo del vano non c'è raccordo. Sono ${d.quanti} spigoli lunghi ${mm(d.lunghezza)}.`,
        perche: 'Quando l\'ingranaggio trasmette coppia, ogni dente si piega come una piccola trave incastrata alla base. In uno spigolo vivo la tensione si concentra su una linea: è lì che nasce la crepa. Nella stampa FDM succede prima, perché l\'unione tra gli strati è il punto debole.',
        incertezza: { livello: 2, testo: `media · il modulo (${n(d.modulo)}) è stimato dal diametro esterno e dal numero di denti` },
        comando: 'Fillet',
        sintesi: `Aggiungi un raccordo di ${mm(d.raggio)} alla base dei denti (circa 0,38 × modulo). Lo fai tu con il comando Fillet: CoForma ti guida.`,
        passi: [
          { t: 'Scegli Fillet nella barra in alto', d: 'È l\'icona con l\'angolo arrotondato, nella barra degli strumenti del Part Studio.' },
          { t: 'Seleziona i 2 spigoli alla base di un vano', d: 'Scegli un solo vano tra due denti: i due spigoli dove i fianchi toccano il fondo.', sel: 'EDGE' },
          { t: `Scrivi ${mm(d.raggio)} come raggio e conferma con ✓`, d: 'Se il Fillet diventa rosso il raggio non ci sta: prova un valore più piccolo.' },
          { t: `Ripeti il raccordo sui ${d.denti} denti con Circular pattern`, d: `Nella barra scegli Circular pattern, tipo «Feature pattern». Seleziona il Fillet appena fatto, come asse il foro centrale, ${d.denti} istanze. Conferma con ✓.` },
          RICONTROLLA,
        ],
        suggerimento: 'Se prendi uno spigolo sbagliato, cliccalo di nuovo per toglierlo dalla selezione.',
        verifica: 'Dopo il controllo il punto sparisce: alla base dei denti non ci sono più spigoli vivi. Sul pezzo stampato guarda la base dei denti dopo qualche giro sotto carico: non devono comparire segni bianchi o crepe.',
        valore: {
          domanda: `Perché ${mm(d.raggio)}?`,
          testo: `Il profilo di riferimento degli ingranaggi (ISO 53) prevede al piede del dente un raccordo di 0,38 × modulo. Con modulo ${n(d.modulo)} sono ${mm(0.38 * d.modulo)}: CoForma arrotonda a ${mm(d.raggio)}.`,
          righe: [
            { v: '0 mm · ora', e: 'spigolo vivo: la tensione si concentra su una linea' },
            { v: mm(Math.max(0.2, Math.round(d.raggio * 5) / 10)), e: 'aiuta, ma resta più piccolo del riferimento' },
            { v: `${mm(d.raggio)} · proposto`, e: 'come il profilo di riferimento', proposto: true },
            { v: mm(Math.round(d.raggio * 15) / 10), e: 'può non starci: tocca il fianco del dente vicino o cambia l\'ingranamento' },
          ],
          fonti: ['iso53', 'raccordo'],
        },
        misura: { etichetta: 'Raccordo alla base', prima: '0 mm (spigolo vivo)' },
        fonti: ['iso53', 'raccordo'],
      };
    },
    radice: (p) => {
      const d = p.dati;
      return {
        titolo: 'Radice della clip sottile',
        breve: `${mm(d.spessore)} dove la clip si attacca`,
        cosa: `La clip è spessa ${mm(d.spessore)} nel punto in cui si attacca al pezzo, la «radice». La clip è lunga ${mm(d.lunghezza)}${volte(d.quanti)}.`,
        perche: 'A ogni scatto la clip si piega, e quasi tutta la piegatura si concentra alla radice. Nella stampa FDM l\'unione tra gli strati è il punto debole: con una radice sottile e uno spigolo vivo, dopo un po\' di scatti la zona può sbiancarsi, creparsi o restare piegata.',
        incertezza: INCERTEZZA.media,
        comando: 'Fillet',
        sintesi: `Aggiungi un raccordo di ${mm(d.raggio)} alla radice della clip. Lo fai tu con il comando Fillet: CoForma ti guida.`,
        passi: [
          { t: 'Scegli Fillet nella barra in alto', d: 'È l\'icona con l\'angolo arrotondato, nella barra degli strumenti del Part Studio.' },
          { t: 'Seleziona lo spigolo della radice', d: 'Sul lato interno della piega. Se le clip sono più di una, selezionale tutte nello stesso Fillet.', sel: 'EDGE' },
          { t: `Scrivi ${mm(d.raggio)} come raggio e conferma con ✓`, d: 'Se il Fillet diventa rosso il raggio non ci sta: prova un valore più piccolo, oppure prima ispessisci la radice.' },
          RICONTROLLA,
        ],
        suggerimento: 'Se il raccordo non basta, ispessisci la radice: nel Confronto vedi quanto cambiano tempo e materiale.',
        verifica: 'Dopo il controllo il punto sparisce dalla lista o lo spessore alla radice cresce. La prova vera è stampare la clip e farla scattare più volte: alla radice non devono comparire segni bianchi o crepe.',
        valore: {
          domanda: `Perché ${mm(d.raggio)}?`,
          testo: `${mm(d.raggio)} sono tre linee da 0,4 mm: un raccordo di questa misura la stampante lo disegna davvero, invece di trasformarlo in uno spigolo a gradini.`,
          righe: [
            { v: '0 mm · ora', e: 'spigolo vivo: la piegatura si concentra su una linea' },
            { v: mm(d.raggio / 2), e: 'aiuta poco: con ugello da 0,4 mm esce quasi come uno spigolo' },
            { v: `${mm(d.raggio)} · proposto`, e: 'tre linee: la curva si stampa davvero', proposto: true },
            { v: mm(d.raggio * 2), e: 'più robusto, ma la clip diventa più rigida da far scattare' },
          ],
          fonti: ['snap', 'muro'],
        },
        misura: { etichetta: 'Radice della clip', prima: mm(d.spessore) },
        fonti: ['raccordo', 'snap'],
      };
    },
    parete: (p, ctx) => {
      const d = p.dati;
      const manca = Math.max(0.1, Math.round((d.soglia - d.spessore) * 100) / 100);
      const nervature = (d.quanti || 1) > 1;
      const linee = Math.round(d.soglia / 0.4);
      return {
        titolo: d.critica ? 'Parete troppo sottile per stamparsi' : nervature ? `Nervature sottili: ${mm(d.spessore)}` : `Parete sottile: ${mm(d.spessore)}`,
        breve: nervature ? `${d.quanti} uguali, ne servono ${mm(d.soglia)}` : `ne servono ${mm(d.soglia)}`,
        cosa: nervature
          ? `${d.quanti} nervature uguali sono spesse ${mm(d.spessore)}. Con il profilo di stampa ${ctx.profiloNome || 'attuale'} CoForma consiglia almeno ${mm(d.soglia)}.`
          : `In questa zona la parete è spessa solo ${mm(d.spessore)}, su circa ${d.area} mm² di superficie. Con il profilo di stampa ${ctx.profiloNome || 'attuale'} CoForma consiglia almeno ${mm(d.soglia)}.`,
        perche: d.critica
          ? 'La stampante costruisce le pareti con linee larghe circa 0,4 mm, quanto l\'ugello. Sotto 0,8 mm non ci stanno nemmeno due linee: la parete può uscire bucata, irregolare o non uscire affatto.'
          : `Con ugello da 0,4 mm una parete di ${mm(d.spessore)} si stampa con due linee e un riempimento irregolare in mezzo. Con ${mm(d.soglia)} diventano ${linee} linee piene, che reggono meglio e non lasciano vuoti.`,
        incertezza: INCERTEZZA.bassa,
        comando: 'Move face',
        sintesi: `Porta ${nervature ? 'le nervature' : 'la parete'} a ${mm(d.soglia)}: diventano ${linee} linee piene. Lo fai tu con Move face (o cambiando la misura nello sketch): CoForma ti guida.`,
        passi: [
          { t: 'Trova nella Feature list la feature che le disegna', d: 'Di solito un Extrude o uno sketch. Se la trovi, aprila con doppio clic e cambia lo spessore: è il modo più pulito.' },
          { t: 'Oppure scegli Move face nella barra in alto', d: 'Tipo «Offset». Serve se non trovi la misura nello sketch.' },
          { t: nervature ? 'Seleziona le due facce laterali di ogni nervatura' : 'Seleziona la faccia interna della parete', d: nervature ? 'Spostale tutte nello stesso Move face.' : 'Quella che non tocca il contorno esterno del pezzo, così le misure esterne restano uguali.', sel: 'FACE' },
          { t: nervature ? `Scrivi ${mm(Math.round((manca / 2) * 100) / 100)} come distanza e conferma con ✓` : `Scrivi ${mm(manca)} come distanza e conferma con ✓`, d: nervature ? 'Metà per lato: la nervatura cresce in modo simmetrico.' : 'La faccia si sposta verso l\'esterno del materiale e la parete si ispessisce. Se si assottiglia, spunta «Opposite direction».' },
          RICONTROLLA,
        ],
        suggerimento: nervature ? 'Puoi provare prima nel Confronto quanto cambiano tempo di stampa e materiale.' : 'Se la parete è sottile per una tasca, puoi anche ridurre la tasca invece di spostare la parete.',
        verifica: `Dopo il controllo lo spessore deve risultare almeno ${mm(d.soglia)}. Nello slicer, in anteprima, ${nervature ? 'ogni nervatura' : 'la parete'} deve mostrare ${linee} linee affiancate senza vuoti.`,
        valore: {
          domanda: `Perché ${mm(d.soglia)}?`,
          testo: `La stampante deposita linee larghe circa 0,4 mm. Con ${mm(d.soglia)} ci stanno ${linee} linee intere: la soglia segue i perimetri del profilo di stampa scelto con la strategia.`,
          righe: [
            { v: `${mm(d.spessore)} · ora`, e: 'linee incomplete e vuoti in mezzo' },
            { v: '0,8 mm', e: 'due linee: si stampa, ma è fragile' },
            { v: `${mm(d.soglia)} · proposto`, e: `${linee} linee piene`, proposto: true },
            { v: mm(d.soglia + 0.4), e: 'più robusta, più tempo e materiale' },
          ],
          fonti: ['muro'],
        },
        misura: { etichetta: 'Spessore', prima: mm(d.spessore) },
        fonti: ['muro'],
      };
    },
    boss: (p) => {
      const d = p.dati;
      const minimo = Math.round((d.foro + 2 * d.soglia) * 10) / 10;
      return {
        titolo: 'Boss della vite con parete sottile',
        breve: `${mm(d.parete)} di parete attorno al foro`,
        cosa: `Il boss, il cilindretto che riceve la vite, ha diametro ${mm(d.diametro)} con un foro da ${mm(d.foro)}${volte(d.quanti)}. Attorno al foro restano ${mm(d.parete)} di materiale: CoForma consiglia almeno ${mm(d.soglia)}.`,
        perche: 'Quando avviti, la vite allarga il foro e spinge sulla parete del boss. Se la parete è sottile il boss si crepa lungo gli strati o si ovalizza, e la vite non tiene più.',
        incertezza: INCERTEZZA.bassa,
        comando: 'Sketch',
        sintesi: `Porta il diametro esterno del boss ad almeno ${mm(minimo)}. Lo fai tu cambiando la misura nello sketch: CoForma ti guida.`,
        passi: [
          { t: 'Apri lo sketch del cerchio esterno del boss', d: 'Nella Feature list, doppio clic sullo sketch (o sull\'Extrude) che disegna il boss.' },
          { t: `Porta il diametro esterno ad almeno ${mm(minimo)}`, d: `Foro da ${mm(d.foro)} più ${mm(d.soglia)} di parete per lato. Il foro lascialo com'è: dipende dalla vite.`, sel: 'FACE' },
          { t: 'Conferma con ✓', d: 'Se intorno non c\'è spazio, valuta una vite più piccola o un inserto filettato a caldo.' },
          RICONTROLLA,
        ],
        verifica: `Dopo il controllo la parete deve risultare almeno ${mm(d.soglia)}. Sul pezzo stampato avvita e svita una volta: il boss non deve creparsi né girare a vuoto.`,
        valore: {
          domanda: `Perché ${mm(d.soglia)} di parete?`,
          testo: 'Per viti e inserti nella stampa FDM si consiglia un boss di circa 1,5–2 volte il diametro del foro, con perimetri sufficienti attorno.',
          righe: [
            { v: `${mm(d.parete)} · ora`, e: 'la vite spinge su pochi perimetri' },
            { v: `${mm(d.soglia)} · proposto`, e: 'quattro linee attorno al foro', proposto: true },
            { v: mm(d.soglia + 0.8), e: 'più robusto, serve spazio attorno' },
          ],
          fonti: ['inserto'],
        },
        misura: { etichetta: 'Parete del boss', prima: mm(d.parete) },
        fonti: ['inserto'],
      };
    },
    foro: (p) => {
      const d = p.dati;
      return {
        titolo: 'Foro troppo piccolo per uscire bene',
        breve: `circa Ø${mm(d.diametro)}`,
        cosa: `Ci sono fori di circa Ø${mm(d.diametro)}${volte(d.quanti)}. Sotto Ø${mm(d.soglia)} la stampa FDM fatica a farli della misura giusta.`,
        perche: 'Il bordo del foro è fatto di linee larghe circa 0,4 mm che si schiacciano un po\' verso l\'interno: un foro piccolo esce più stretto o si chiude del tutto.',
        incertezza: INCERTEZZA.alta,
        comando: 'Hole',
        sintesi: `Porta il foro ad almeno Ø${mm(d.soglia)}, oppure lascialo e ripassalo con una punta dopo la stampa.`,
        passi: [
          { t: 'Apri la feature Hole o lo sketch del cerchio', d: 'Nella Feature list, doppio clic.', sel: 'FACE' },
          { t: `Porta il diametro ad almeno ${mm(d.soglia)}`, d: 'Se il foro deve restare piccolo, per esempio per una vite, lascialo e ripassalo con una punta.' },
          RICONTROLLA,
        ],
        verifica: 'Sul pezzo stampato infila la vite o il perno: deve entrare senza forzare.',
        misura: { etichetta: 'Diametro', prima: `Ø${mm(d.diametro)}` },
        fonti: [],
      };
    },
    sbalzo: (p, ctx) => {
      const d = p.dati;
      return {
        titolo: `Sbalzo oltre 45°: ${d.angolo}°`,
        breve: `${d.area} mm² senza appoggio`,
        cosa: `Circa ${d.area} mm² di superficie guardano verso il basso con un'inclinazione di ${d.angolo}° dalla verticale, con il pezzo appoggiato «${ctx.orientamento}», l'orientamento migliore secondo CoForma.`,
        perche: 'La stampante appoggia ogni strato su quello sotto. Oltre 45° lo strato nuovo sporge troppo e cade nel vuoto: servono supporti, che poi vanno staccati e lasciano la superficie ruvida.',
        incertezza: INCERTEZZA.media,
        comando: 'Chamfer',
        sintesi: 'Aggiungi uno smusso a 45° sotto la sporgenza, così la stampa sale a gradini; oppure accetta i supporti. Lo fai tu con Chamfer: CoForma ti guida.',
        passi: [
          { t: 'Prima prova a ruotare il pezzo nello slicer', d: 'Senza toccare il modello: se quella faccia guarda in alto o poggia sul piatto, il problema sparisce.' },
          { t: 'Altrimenti scegli Chamfer nella barra in alto', d: 'È l\'icona con l\'angolo tagliato.' },
          { t: 'Seleziona lo spigolo sotto la sporgenza', d: 'Quello da cui parte la faccia inclinata verso il basso.', sel: 'EDGE' },
          { t: 'Imposta 45° e una distanza che copra la sporgenza, poi ✓', d: 'Con 45° ogni strato poggia per metà su quello sotto.' },
          RICONTROLLA,
        ],
        suggerimento: 'Se la zona non si vede nel pezzo finito, puoi anche tenere i supporti.',
        verifica: 'Nell\'anteprima dello slicer guarda se sotto quella zona compaiono supporti. Se non ci sono, è a posto.',
        valore: {
          domanda: 'Perché 45°?',
          testo: 'Fino a 45° dalla verticale ogni strato poggia almeno per metà su quello sotto. Oltre, sporge troppo: il limite reale dipende da raffreddamento e velocità.',
          righe: [
            { v: `${d.angolo}° · ora`, e: 'serve un supporto' },
            { v: '45° · proposto', e: 'si stampa senza supporti', proposto: true },
            { v: '30°', e: 'più sicuro, ma la forma cambia di più' },
          ],
          fonti: ['sbalzo'],
        },
        misura: { etichetta: 'Inclinazione', prima: `${d.angolo}°` },
        fonti: ['sbalzo'],
      };
    },
    foroOrizzontale: (p) => {
      const d = p.dati;
      return {
        titolo: d.quanti === 1 ? 'Foro orizzontale grande' : 'Fori orizzontali grandi',
        breve: `${d.quanti} ${d.quanti === 1 ? 'foro' : 'fori'}, fino a Ø${mm(d.diametro)}`,
        cosa: `${d.quanti === 1 ? 'Un foro coricato' : `${d.quanti} fori coricati`}, fino a Ø${mm(d.diametro)}: la parte alta del foro è a sbalzo.`,
        perche: 'In un foro coricato la parte alta è un piccolo ponte nel vuoto: senza supporto gli strati cedono e il foro esce schiacciato in alto.',
        incertezza: INCERTEZZA.media,
        comando: 'Sketch',
        sintesi: 'Ruota il pezzo in modo che il foro diventi verticale, oppure ridisegna il foro «a goccia».',
        passi: [
          { t: 'Se puoi, ruota il pezzo nello slicer', d: 'Con il foro verticale il problema sparisce.' },
          { t: 'Altrimenti ridisegna il profilo del foro «a goccia»', d: 'Un cerchio con una punta a 45° verso l\'alto: la parte alta si stampa senza supporto.', sel: 'FACE' },
          RICONTROLLA,
        ],
        verifica: 'Sul pezzo stampato misura il foro in verticale e in orizzontale: le due misure devono essere quasi uguali.',
        misura: { etichetta: 'Diametro', prima: `Ø${mm(d.diametro)}` },
        fonti: ['sbalzo'],
      };
    },
    spigoli: (p) => ({
      titolo: 'Spigoli interni vivi',
      breve: `${p.dati.quanti} spigoli da valutare`,
      dove: 'dove si incontrano due pareti (li vedi colorati nella mappa)',
      cosa: `Ci sono ${p.dati.quanti} spigoli interni senza raccordo. Non sono un errore: diventano un problema solo dove il pezzo si piega o prende colpi.`,
      perche: 'In un angolo interno vivo la tensione si concentra su una linea sottile: se la zona lavora sotto carico, è da lì che parte la crepa.',
      incertezza: INCERTEZZA.alta,
      comando: 'Fillet',
      sintesi: 'Valuta dove il pezzo lavora: raccorda solo quegli spigoli, gli altri puoi lasciarli.',
      passi: [
        { t: 'Guarda nella mappa dove sono', d: 'Chiediti se quella zona si piega, regge un peso o prende colpi.' },
        { t: 'Solo per quelle zone usa Fillet con un raggio piccolo', d: 'Per esempio 0,5–1 mm.', sel: 'EDGE' },
        RICONTROLLA,
      ],
      verifica: 'Questo punto è da valutare, non da correggere per forza: segnalo come sistemato quando hai deciso quali spigoli raccordare.',
      misura: { etichetta: 'Spigoli vivi', prima: String(p.dati.quanti) },
      fonti: ['raccordo'],
    }),
    ingombro: (p) => {
      const d = p.dati;
      return {
        titolo: 'Pezzo vicino ai limiti del piatto',
        breve: `${n(d.base[0])} × ${n(d.base[1])} × ${n(d.altezza)} mm`,
        cosa: `Il pezzo misura ${n(d.base[0])} × ${n(d.base[1])} mm di base e ${mm(d.altezza)} di altezza. CoForma considera un piatto di ${d.piatto.join(' × ')} mm.`,
        perche: 'Se il pezzo non ci sta comodo devi inclinarlo o dividerlo: inclinato servono più supporti, diviso serve un modo per riunire le parti.',
        incertezza: INCERTEZZA.alta,
        comando: 'Split',
        sintesi: 'Controlla il piatto della tua stampante; se il pezzo non entra, dividilo in due parti.',
        passi: [
          { t: 'Controlla le misure del piatto della tua stampante', d: 'Quelle di CoForma sono un esempio.' },
          { t: 'Prova a ruotare il pezzo nello slicer', d: '' },
          { t: 'Se non entra, usa Split per dividerlo', d: 'Poi disegna un incastro o dei fori per le viti.' },
          RICONTROLLA,
        ],
        verifica: 'Nello slicer il pezzo deve stare tutto dentro il piatto, senza avvisi di pezzo fuori area.',
        fonti: [],
      };
    },
    onshape: (p) => {
      const d = p.dati;
      const errore = d.stato === 'ERROR';
      return {
        titolo: `Feature «${d.nome}» ${errore ? 'in errore' : 'con un avviso'}`,
        breve: `${errore ? 'errore' : 'avviso'} di Onshape`,
        dove: 'nella Feature list di Onshape',
        cosa: `Onshape segnala ${errore ? 'un errore' : 'un avviso'} sulla feature «${d.nome}» (tipo ${d.feature}).`,
        perche: 'Una feature in errore non viene calcolata: il pezzo che esporti può non avere quella modifica, o essere diverso da quello che vedi.',
        incertezza: { livello: 1, testo: 'bassa · lo dice Onshape' },
        comando: d.feature,
        sintesi: `Apri «${d.nome}» nella Feature list e correggi ciò che manca.`,
        passi: [
          { t: `Trova «${d.nome}» nella Feature list`, d: `È segnata in ${errore ? 'rosso' : 'arancione'}.` },
          { t: 'Passa il mouse sopra', d: 'Onshape spiega cosa non va: di solito un riferimento perso, uno sketch non chiuso o un valore troppo grande.' },
          { t: 'Apri la feature con doppio clic e correggi', d: 'Riseleziona ciò che manca o correggi il valore, poi ✓.' },
          RICONTROLLA,
        ],
        verifica: 'Nella Feature list la feature non deve più essere colorata.',
        fonti: [],
      };
    },
  };

  const VUOTA = { titolo: '', breve: '', cosa: '', perche: '', passi: [], suggerimento: '', verifica: '', fonti: [], sintesi: '', comando: '', incertezza: INCERTEZZA.media, valore: null, misura: null };

  // Tutto quello che serve all'Analisi per un problema trovato
  function descrivi(problema, ctx = {}) {
    const regola = REGOLE[problema.tipo];
    const r = { ...VUOTA, ...(regola ? regola(problema, ctx) : { titolo: problema.tipo }) };
    const origine = problema.tipo === 'onshape' ? 'Dato letto da Onshape'
      : 'Misura di CoForma sulla forma del pezzo: è una stima, non una simulazione';
    return {
      ...r,
      dove: r.dove || (problema.dove || []).join('; '),
      origine,
      entity: problema.entity !== undefined ? problema.entity
        : problema.spigoli?.length ? 'EDGE' : problema.facce?.length ? 'FACE' : null,
    };
  }

  root.Regole = { descrivi };
})(typeof window !== 'undefined' ? window : globalThis);
