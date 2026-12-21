// CoForma · regole di spiegazione. analisi.js dice COSA si misura e DOVE; qui si dice
// cosa succede, PERCHÉ, cosa puoi fare, la GUIDA al comando di Onshape passo per passo,
// il perché del valore proposto e come verificarlo. Le cifre arrivano dalle misure,
// mai inventate. Le correzioni dei punti le fa la persona: CoForma guida.
// I testi sono in testo semplice: il pannello li scrive come testo, mai come HTML.

(function (root) {
  const n = (v) => Lingua.decimali(v);
  const mm = (v) => `${n(Math.round(v * 100) / 100)} mm`;
  const volte = (q) => (q > 1 ? T` (${q} punti uguali)` : '');
  const RICONTROLLA = { t: T('Torna qui e premi «Ho fatto: ricontrolla»'), d: T('CoForma rilegge il pezzo da Onshape e ti dice se il punto è risolto.') };
  const INCERTEZZA = {
    bassa: { livello: 1, testo: T('bassa · misura diretta sulla forma del pezzo') },
    media: { livello: 2, testo: T('media · stima sulla forma, non una simulazione') },
    alta: { livello: 3, testo: T('alta · dipende da stampante, materiale e orientamento') },
  };

  // Ogni regola riceve il problema e il contesto (orientamento, profilo di stampa).
  // fonti: chiavi di SOURCES in data.js (solo link veri).
  const REGOLE = {
    denti: (p) => {
      const d = p.dati;
      return {
        titolo: T('Spigolo vivo alla base dei denti'),
        breve: T`${d.quanti} spigoli senza raccordo`,
        dove: T`alla base di tutti i ${d.denti} denti, tra il fianco e il fondo del vano`,
        cosa: T`Alla base di ognuno dei ${d.denti} denti lo spigolo è vivo: tra il fianco del dente e il fondo del vano non c'è raccordo. Sono ${d.quanti} spigoli lunghi ${mm(d.lunghezza)}.`,
        perche: T('Quando l\'ingranaggio trasmette coppia, ogni dente si piega come una piccola trave incastrata alla base. In uno spigolo vivo la tensione si concentra su una linea: è lì che nasce la crepa. Nella stampa FDM succede prima, perché l\'unione tra gli strati è il punto debole.'),
        incertezza: { livello: 2, testo: T`media · il modulo (${n(d.modulo)}) è stimato dal diametro esterno e dal numero di denti` },
        comando: T('Raccordo'),
        sintesi: T`Aggiungi un raccordo di ${mm(d.raggio)} alla base dei denti (circa 0,38 × modulo). Comando Onshape: Raccordo (in inglese Fillet).`,
        passi: [
          { t: T('Scegli Raccordo nella barra in alto'), d: T('È l\'icona con l\'angolo arrotondato, nella barra degli strumenti del Part Studio.') },
          { t: T('Seleziona i 2 spigoli alla base di un vano'), d: T('Scegli un solo vano tra due denti: i due spigoli dove i fianchi toccano il fondo.'), sel: 'EDGE' },
          { t: T`Scrivi ${mm(d.raggio)} come raggio e conferma con ✓`, d: T('Se il Raccordo diventa rosso il raggio non ci sta: prova un valore più piccolo.') },
          { t: T`Ripeti il raccordo sui ${d.denti} denti con Ripetizione circolare`, d: T`Nella barra scegli Ripetizione circolare, tipo «Ripetizione funzione». Seleziona il Raccordo appena fatto, come asse il foro centrale, ${d.denti} istanze. Conferma con ✓.` },
          RICONTROLLA,
        ],
        suggerimento: T('Se prendi uno spigolo sbagliato, cliccalo di nuovo per toglierlo dalla selezione.'),
        verifica: T('Dopo il controllo il punto sparisce: alla base dei denti non ci sono più spigoli vivi. Sul pezzo stampato guarda la base dei denti dopo qualche giro sotto carico: non devono comparire segni bianchi o crepe.'),
        valore: {
          domanda: T`Perché ${mm(d.raggio)}?`,
          testo: T`Il profilo di riferimento degli ingranaggi (ISO 53) prevede al piede del dente un raccordo di 0,38 × modulo. Con modulo ${n(d.modulo)} sono ${mm(0.38 * d.modulo)}: CoForma arrotonda a ${mm(d.raggio)}.`,
          righe: [
            { v: T('0 mm · ora'), e: T('spigolo vivo: la tensione si concentra su una linea') },
            { v: mm(Math.max(0.2, Math.round(d.raggio * 5) / 10)), e: T('aiuta, ma resta più piccolo del riferimento') },
            { v: T`${mm(d.raggio)} · proposto`, e: T('come il profilo di riferimento'), proposto: true },
            { v: mm(Math.round(d.raggio * 15) / 10), e: T('può non starci: tocca il fianco del dente vicino o cambia l\'ingranamento') },
          ],
          fonti: ['iso53', 'raccordo'],
        },
        misura: { etichetta: T('Raccordo alla base'), prima: T('0 mm (spigolo vivo)') },
        fonti: ['iso53', 'raccordo'],
      };
    },
    radice: (p) => {
      const d = p.dati;
      return {
        titolo: T('Radice della clip sottile'),
        breve: T`${mm(d.spessore)} dove la clip si attacca`,
        cosa: T`La clip è spessa ${mm(d.spessore)} nel punto in cui si attacca al pezzo, la «radice». La clip è lunga ${mm(d.lunghezza)}${volte(d.quanti)}.`,
        perche: T('A ogni scatto la clip si piega, e quasi tutta la piegatura si concentra alla radice. Nella stampa FDM l\'unione tra gli strati è il punto debole: con una radice sottile e uno spigolo vivo, dopo un po\' di scatti la zona può sbiancarsi, creparsi o restare piegata.'),
        incertezza: INCERTEZZA.media,
        comando: T('Raccordo'),
        sintesi: T`Aggiungi un raccordo di ${mm(d.raggio)} alla radice della clip. Comando Onshape: Raccordo (in inglese Fillet).`,
        passi: [
          { t: T('Scegli Raccordo nella barra in alto'), d: T('È l\'icona con l\'angolo arrotondato, nella barra degli strumenti del Part Studio.') },
          { t: T('Seleziona lo spigolo della radice'), d: T('Sul lato interno della piega. Se le clip sono più di una, selezionale tutte nello stesso Raccordo.'), sel: 'EDGE' },
          { t: T`Scrivi ${mm(d.raggio)} come raggio e conferma con ✓`, d: T('Se il Raccordo diventa rosso il raggio non ci sta: prova un valore più piccolo, oppure prima ispessisci la radice.') },
          RICONTROLLA,
        ],
        suggerimento: T('Se il raccordo non basta, ispessisci la radice: nel Confronto vedi quanto cambiano tempo e materiale.'),
        verifica: T('Dopo il controllo il punto sparisce dalla lista o lo spessore alla radice cresce. La prova vera è stampare la clip e farla scattare più volte: alla radice non devono comparire segni bianchi o crepe.'),
        valore: {
          domanda: T`Perché ${mm(d.raggio)}?`,
          testo: T`${mm(d.raggio)} sono tre linee da 0,4 mm: un raccordo di questa misura la stampante lo disegna davvero, invece di trasformarlo in uno spigolo a gradini.`,
          righe: [
            { v: T('0 mm · ora'), e: T('spigolo vivo: la piegatura si concentra su una linea') },
            { v: mm(d.raggio / 2), e: T('aiuta poco: con ugello da 0,4 mm esce quasi come uno spigolo') },
            { v: T`${mm(d.raggio)} · proposto`, e: T('tre linee: la curva si stampa davvero'), proposto: true },
            { v: mm(d.raggio * 2), e: T('più robusto, ma la clip diventa più rigida da far scattare') },
          ],
          fonti: ['snap', 'muro'],
        },
        misura: { etichetta: T('Radice della clip'), prima: mm(d.spessore) },
        fonti: ['raccordo', 'snap'],
      };
    },
    parete: (p, ctx) => {
      const d = p.dati;
      const manca = Math.max(0.1, Math.round((d.soglia - d.spessore) * 100) / 100);
      const nervature = (d.quanti || 1) > 1;
      const linee = Math.round(d.soglia / 0.4);
      return {
        titolo: d.critica ? T('Parete troppo sottile per stamparsi') : nervature ? T`Nervature sottili: ${mm(d.spessore)}` : T`Parete sottile: ${mm(d.spessore)}`,
        breve: nervature ? T`${d.quanti} uguali, ne servono ${mm(d.soglia)}` : T`ne servono ${mm(d.soglia)}`,
        cosa: nervature
          ? T`${d.quanti} nervature uguali sono spesse ${mm(d.spessore)}. Con il profilo di stampa ${ctx.profiloNome || T('attuale')} CoForma consiglia almeno ${mm(d.soglia)}.`
          : T`In questa zona la parete è spessa solo ${mm(d.spessore)}, su circa ${d.area} mm² di superficie. Con il profilo di stampa ${ctx.profiloNome || T('attuale')} CoForma consiglia almeno ${mm(d.soglia)}.`,
        perche: d.critica
          ? T('La stampante costruisce le pareti con linee larghe circa 0,4 mm, quanto l\'ugello. Sotto 0,8 mm non ci stanno nemmeno due linee: la parete può uscire bucata, irregolare o non uscire affatto.')
          : T`Con ugello da 0,4 mm una parete di ${mm(d.spessore)} si stampa con due linee e un riempimento irregolare in mezzo. Con ${mm(d.soglia)} diventano ${linee} linee piene, che reggono meglio e non lasciano vuoti.`,
        incertezza: INCERTEZZA.bassa,
        comando: T('Sposta faccia'),
        sintesi: T`Porta ${nervature ? T('le nervature') : T('la parete')} a ${mm(d.soglia)}: diventano ${linee} linee piene. Comando Onshape: Sposta faccia, in inglese Move face (o la misura nello schizzo).`,
        passi: [
          { t: T('Trova nell\'elenco Funzioni quella che le disegna'), d: T('Di solito un\'Estrusione o uno Schizzo. Se la trovi, aprila con doppio clic e cambia lo spessore: è il modo più pulito.') },
          { t: T('Oppure scegli Sposta faccia nella barra in alto'), d: T('Tipo «Offset». Serve se non trovi la misura nello schizzo.') },
          { t: nervature ? T('Seleziona le due facce laterali di ogni nervatura') : T('Seleziona la faccia interna della parete'), d: nervature ? T('Spostale tutte nello stesso Sposta faccia.') : T('Quella che non tocca il contorno esterno del pezzo, così le misure esterne restano uguali.'), sel: 'FACE' },
          { t: nervature ? T`Scrivi ${mm(Math.round((manca / 2) * 100) / 100)} come distanza e conferma con ✓` : T`Scrivi ${mm(manca)} come distanza e conferma con ✓`, d: nervature ? T('Metà per lato: la nervatura cresce in modo simmetrico.') : T('La faccia si sposta verso l\'esterno del materiale e la parete si ispessisce. Se si assottiglia, inverti la direzione con la freccia.') },
          RICONTROLLA,
        ],
        suggerimento: nervature ? T('Puoi provare prima nel Confronto quanto cambiano tempo di stampa e materiale.') : T('Se la parete è sottile per una tasca, puoi anche ridurre la tasca invece di spostare la parete.'),
        verifica: T`Dopo il controllo lo spessore deve risultare almeno ${mm(d.soglia)}. Nello slicer, in anteprima, ${nervature ? T('ogni nervatura') : T('la parete')} deve mostrare ${linee} linee affiancate senza vuoti.`,
        valore: {
          domanda: T`Perché ${mm(d.soglia)}?`,
          testo: T`La stampante deposita linee larghe circa 0,4 mm. Con ${mm(d.soglia)} ci stanno ${linee} linee intere: la soglia segue i perimetri del profilo di stampa scelto con la strategia.`,
          righe: [
            { v: T`${mm(d.spessore)} · ora`, e: T('linee incomplete e vuoti in mezzo') },
            { v: T('0,8 mm'), e: T('due linee: si stampa, ma è fragile') },
            { v: T`${mm(d.soglia)} · proposto`, e: T`${linee} linee piene`, proposto: true },
            { v: mm(d.soglia + 0.4), e: T('più robusta, più tempo e materiale') },
          ],
          fonti: ['muro'],
        },
        misura: { etichetta: T('Spessore'), prima: mm(d.spessore) },
        fonti: ['muro'],
      };
    },
    boss: (p) => {
      const d = p.dati;
      const minimo = Math.round((d.foro + 2 * d.soglia) * 10) / 10;
      return {
        titolo: T('Boss della vite con parete sottile'),
        breve: T`${mm(d.parete)} di parete attorno al foro`,
        cosa: T`Il boss, il cilindretto che riceve la vite, ha diametro ${mm(d.diametro)} con un foro da ${mm(d.foro)}${volte(d.quanti)}. Attorno al foro restano ${mm(d.parete)} di materiale: CoForma consiglia almeno ${mm(d.soglia)}.`,
        perche: T('Quando avviti, la vite allarga il foro e spinge sulla parete del boss. Se la parete è sottile il boss si crepa lungo gli strati o si ovalizza, e la vite non tiene più.'),
        incertezza: INCERTEZZA.bassa,
        comando: T('Schizzo'),
        sintesi: T`Porta il diametro esterno del boss ad almeno ${mm(minimo)}. Si fa cambiando la misura nello schizzo.`,
        passi: [
          { t: T('Apri lo schizzo del cerchio esterno del boss'), d: T('Nell\'elenco Funzioni, doppio clic sullo Schizzo (o sull\'Estrusione) che disegna il boss.') },
          { t: T`Porta il diametro esterno ad almeno ${mm(minimo)}`, d: T`Foro da ${mm(d.foro)} più ${mm(d.soglia)} di parete per lato. Il foro lascialo com'è: dipende dalla vite.`, sel: 'FACE' },
          { t: T('Conferma con ✓'), d: T('Se intorno non c\'è spazio, valuta una vite più piccola o un inserto filettato a caldo.') },
          RICONTROLLA,
        ],
        verifica: T`Dopo il controllo la parete deve risultare almeno ${mm(d.soglia)}. Sul pezzo stampato avvita e svita una volta: il boss non deve creparsi né girare a vuoto.`,
        valore: {
          domanda: T`Perché ${mm(d.soglia)} di parete?`,
          testo: T('Per viti e inserti nella stampa FDM si consiglia un boss di circa 1,5–2 volte il diametro del foro, con perimetri sufficienti attorno.'),
          righe: [
            { v: T`${mm(d.parete)} · ora`, e: T('la vite spinge su pochi perimetri') },
            { v: T`${mm(d.soglia)} · proposto`, e: T('quattro linee attorno al foro'), proposto: true },
            { v: mm(d.soglia + 0.8), e: T('più robusto, serve spazio attorno') },
          ],
          fonti: ['inserto'],
        },
        misura: { etichetta: T('Parete del boss'), prima: mm(d.parete) },
        fonti: ['inserto'],
      };
    },
    foro: (p) => {
      const d = p.dati;
      return {
        titolo: T('Foro troppo piccolo per uscire bene'),
        breve: T`circa Ø${mm(d.diametro)}`,
        cosa: T`Ci sono fori di circa Ø${mm(d.diametro)}${volte(d.quanti)}. Sotto Ø${mm(d.soglia)} la stampa FDM fatica a farli della misura giusta.`,
        perche: T('Il bordo del foro è fatto di linee larghe circa 0,4 mm che si schiacciano un po\' verso l\'interno: un foro piccolo esce più stretto o si chiude del tutto.'),
        incertezza: INCERTEZZA.alta,
        comando: T('Foro'),
        sintesi: T`Porta il foro ad almeno Ø${mm(d.soglia)}, oppure lascialo e ripassalo con una punta dopo la stampa.`,
        passi: [
          { t: T('Apri la funzione Foro o lo schizzo del cerchio'), d: T('Nell\'elenco Funzioni, doppio clic.'), sel: 'FACE' },
          { t: T`Porta il diametro ad almeno ${mm(d.soglia)}`, d: T('Se il foro deve restare piccolo, per esempio per una vite, lascialo e ripassalo con una punta.') },
          RICONTROLLA,
        ],
        verifica: T('Sul pezzo stampato infila la vite o il perno: deve entrare senza forzare.'),
        misura: { etichetta: T('Diametro'), prima: `Ø${mm(d.diametro)}` },
        fonti: [],
      };
    },
    sbalzo: (p, ctx) => {
      const d = p.dati;
      return {
        titolo: T`Sbalzo oltre 45°: ${d.angolo}°`,
        breve: T`${d.area} mm² senza appoggio`,
        cosa: T`Circa ${d.area} mm² di superficie guardano verso il basso con un'inclinazione di ${d.angolo}° dalla verticale, con il pezzo appoggiato «${ctx.orientamento}», l'orientamento migliore secondo CoForma.`,
        perche: T('La stampante appoggia ogni strato su quello sotto. Oltre 45° lo strato nuovo sporge troppo e cade nel vuoto: servono supporti, che poi vanno staccati e lasciano la superficie ruvida.'),
        incertezza: INCERTEZZA.media,
        comando: T('Smusso'),
        sintesi: T('Aggiungi uno smusso a 45° sotto la sporgenza, così la stampa sale a gradini; oppure accetta i supporti. Comando Onshape: Smusso (in inglese Chamfer).'),
        passi: [
          { t: T('Prima prova a ruotare il pezzo nello slicer'), d: T('Senza toccare il modello: se quella faccia guarda in alto o poggia sul piatto, il problema sparisce.') },
          { t: T('Altrimenti scegli Smusso nella barra in alto'), d: T('È l\'icona con l\'angolo tagliato.') },
          { t: T('Seleziona lo spigolo sotto la sporgenza'), d: T('Quello da cui parte la faccia inclinata verso il basso.'), sel: 'EDGE' },
          { t: T('Imposta 45° e una distanza che copra la sporgenza, poi ✓'), d: T('Con 45° ogni strato poggia per metà su quello sotto.') },
          RICONTROLLA,
        ],
        suggerimento: T('Se la zona non si vede nel pezzo finito, puoi anche tenere i supporti.'),
        verifica: T('Nell\'anteprima dello slicer guarda se sotto quella zona compaiono supporti. Se non ci sono, è a posto.'),
        valore: {
          domanda: T('Perché 45°?'),
          testo: T('Fino a 45° dalla verticale ogni strato poggia almeno per metà su quello sotto. Oltre, sporge troppo: il limite reale dipende da raffreddamento e velocità.'),
          righe: [
            { v: T`${d.angolo}° · ora`, e: T('serve un supporto') },
            { v: T('45° · proposto'), e: T('si stampa senza supporti'), proposto: true },
            { v: '30°', e: T('più sicuro, ma la forma cambia di più') },
          ],
          fonti: ['sbalzo'],
        },
        misura: { etichetta: T('Inclinazione'), prima: `${d.angolo}°` },
        fonti: ['sbalzo'],
      };
    },
    foroOrizzontale: (p) => {
      const d = p.dati;
      return {
        titolo: d.quanti === 1 ? T('Foro orizzontale grande') : T('Fori orizzontali grandi'),
        breve: T`${d.quanti} ${d.quanti === 1 ? T('foro') : T('fori')}, fino a Ø${mm(d.diametro)}`,
        cosa: T`${d.quanti === 1 ? T('Un foro coricato') : T`${d.quanti} fori coricati`}, fino a Ø${mm(d.diametro)}: la parte alta del foro è a sbalzo.`,
        perche: T('In un foro coricato la parte alta è un piccolo ponte nel vuoto: senza supporto gli strati cedono e il foro esce schiacciato in alto.'),
        incertezza: INCERTEZZA.media,
        comando: T('Schizzo'),
        sintesi: T('Ruota il pezzo in modo che il foro diventi verticale, oppure ridisegna il foro «a goccia».'),
        passi: [
          { t: T('Se puoi, ruota il pezzo nello slicer'), d: T('Con il foro verticale il problema sparisce.') },
          { t: T('Altrimenti ridisegna il profilo del foro «a goccia»'), d: T('Un cerchio con una punta a 45° verso l\'alto: la parte alta si stampa senza supporto.'), sel: 'FACE' },
          RICONTROLLA,
        ],
        verifica: T('Sul pezzo stampato misura il foro in verticale e in orizzontale: le due misure devono essere quasi uguali.'),
        misura: { etichetta: T('Diametro'), prima: `Ø${mm(d.diametro)}` },
        fonti: ['sbalzo'],
      };
    },
    spigoli: (p) => ({
      titolo: T('Spigoli interni vivi'),
      breve: T`${p.dati.quanti} spigoli da valutare`,
      dove: T('dove si incontrano due pareti (li vedi colorati nella mappa)'),
      cosa: T`Ci sono ${p.dati.quanti} spigoli interni senza raccordo. Non sono un errore: diventano un problema solo dove il pezzo si piega o prende colpi.`,
      perche: T('In un angolo interno vivo la tensione si concentra su una linea sottile: se la zona lavora sotto carico, è da lì che parte la crepa.'),
      incertezza: INCERTEZZA.alta,
      comando: T('Raccordo'),
      sintesi: T('Valuta dove il pezzo lavora: raccorda solo quegli spigoli, gli altri puoi lasciarli.'),
      passi: [
        { t: T('Guarda nella mappa dove sono'), d: T('Chiediti se quella zona si piega, regge un peso o prende colpi.') },
        { t: T('Solo per quelle zone usa Raccordo con un raggio piccolo'), d: T('Per esempio 0,5–1 mm.'), sel: 'EDGE' },
        RICONTROLLA,
      ],
      verifica: T('Questo punto è da valutare, non da correggere per forza: segnalo come sistemato quando hai deciso quali spigoli raccordare.'),
      misura: { etichetta: T('Spigoli vivi'), prima: String(p.dati.quanti) },
      fonti: ['raccordo'],
    }),
    ingombro: (p) => {
      const d = p.dati;
      return {
        titolo: T('Pezzo vicino ai limiti del piatto'),
        breve: `${n(d.base[0])} × ${n(d.base[1])} × ${n(d.altezza)} mm`,
        cosa: T`Il pezzo misura ${n(d.base[0])} × ${n(d.base[1])} mm di base e ${mm(d.altezza)} di altezza. CoForma considera un piatto di ${d.piatto.join(' × ')} mm.`,
        perche: T('Se il pezzo non ci sta comodo devi inclinarlo o dividerlo: inclinato servono più supporti, diviso serve un modo per riunire le parti.'),
        incertezza: INCERTEZZA.alta,
        comando: T('Suddividi'),
        sintesi: T('Controlla il piatto della tua stampante; se il pezzo non entra, dividilo in due parti.'),
        passi: [
          { t: T('Controlla le misure del piatto della tua stampante'), d: T('Quelle di CoForma sono un esempio.') },
          { t: T('Prova a ruotare il pezzo nello slicer'), d: '' },
          { t: T('Se non entra, usa Suddividi (in inglese Split)'), d: T('Poi disegna un incastro o dei fori per le viti.') },
          RICONTROLLA,
        ],
        verifica: T('Nello slicer il pezzo deve stare tutto dentro il piatto, senza avvisi di pezzo fuori area.'),
        fonti: [],
      };
    },
    onshape: (p) => {
      const d = p.dati;
      const errore = d.stato === 'ERROR';
      return {
        titolo: T`Funzione «${d.nome}» ${errore ? T('in errore') : T('con un avviso')}`,
        breve: T`${errore ? T('errore') : T('avviso')} di Onshape`,
        dove: T('nell\'elenco Funzioni di Onshape'),
        cosa: T`Onshape segnala ${errore ? T('un errore') : T('un avviso')} sulla funzione «${d.nome}» (tipo ${d.feature}).`,
        perche: T('Una funzione in errore non viene calcolata: il pezzo che esporti può non avere quella modifica, o essere diverso da quello che vedi.'),
        incertezza: { livello: 1, testo: T('bassa · lo dice Onshape') },
        comando: d.feature,
        sintesi: T`Apri «${d.nome}» nell'elenco Funzioni e correggi ciò che manca.`,
        passi: [
          { t: T`Trova «${d.nome}» nell'elenco Funzioni`, d: T`È segnata in ${errore ? T('rosso') : T('arancione')}.` },
          { t: T('Passa il mouse sopra'), d: T('Onshape spiega cosa non va: di solito un riferimento perso, uno schizzo non chiuso o un valore troppo grande.') },
          { t: T('Aprila con doppio clic e correggi'), d: T('Riseleziona ciò che manca o correggi il valore, poi ✓.') },
          RICONTROLLA,
        ],
        verifica: T('Nell\'elenco Funzioni non deve più essere colorata.'),
        fonti: [],
      };
    },
  };

  const VUOTA = { titolo: '', breve: '', cosa: '', perche: '', passi: [], suggerimento: '', verifica: '', fonti: [], sintesi: '', comando: '', incertezza: INCERTEZZA.media, valore: null, misura: null };

  // Tutto quello che serve all'Analisi per un problema trovato
  function descrivi(problema, ctx = {}) {
    const regola = REGOLE[problema.tipo];
    const r = { ...VUOTA, ...(regola ? regola(problema, ctx) : { titolo: problema.tipo }) };
    const origine = problema.tipo === 'onshape' ? T('Dato letto da Onshape')
      : T('Misura di CoForma sulla forma del pezzo: è una stima, non una simulazione');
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
