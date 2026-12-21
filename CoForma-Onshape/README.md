# CoForma per Onshape

CoForma come app dentro Onshape: il prototipo Figma del gruppo portato nel **pannello destro del Part Studio**, con gli stessi colori (teal e navy), il font Inter e lo stesso flusso. Il pezzo d'esempio è l'**ingranaggio Z24** del Figma. Al posto delle schermate finte c'è il modello vero di Onshape.

A differenza del Figma, il plugin deve funzionare in ogni situazione: dentro Onshape o fuori, con o senza server, con chiavi che possono solo leggere, su una versione del documento. In ognuno di questi casi fa quello che può e dice cosa non ha potuto fare.

## Nel pannello

- **Barra in alto:** «CoForma · Progetta, non farti progettare!», **Aiuto** (come funziona) e **Nascondi** (riduce il pannello alla sola barra).
- **Sotto:** il nome del pezzo letto, il tipo (per esempio «Ingranaggio · 24 denti, modulo 2») e dove gira (app, estensione, esempio).
- **Quattro schede:**
  - **Vincoli.** Prima i vincoli: il pezzo letto dal modello, l'uso previsto e le **Priorità di progetto**: tre cursori 0–100 (Resistenza, Velocità di stampa e montaggio, Estetica) con l'ordine che ne esce. All'inizio non c'è niente di già scelto (uso vuoto, cursori a 0); **Azzera**, in testa al blocco, li riporta a 0. **Genera strategie** si attiva quando ci sono l'uso e almeno una priorità, e mostra le schede A, B e C:
    - ogni scheda ha i livelli 1–4 a pallini, quanto è adatta alle tue priorità, tempo, peso e costo stimati;
    - la più adatta è evidenziata (a pari percentuale vince quella più forte nella tua priorità più alta);
    - **Più dettagli** apre cosa propone, perché per te, pro, contro, incertezza, fonti e una chat sulla strategia;
    - **Applica al modello** (o **Usa questa strategia**, se non cambia il modello) la applica e porta subito all'Analisi. Un messaggio dice sempre se il modello è cambiato oppure no. Se un'altra strategia è davvero più adatta, CoForma spiega cosa perdi e chiede conferma.
  - **Analisi** (si apre da sola dopo aver scelto una strategia). Contiene:
    - in alto la **strategia scelta**, il profilo di stampa e se il modello è cambiato; in «Dettagli, cambia o annulla» il perché, cosa ha fatto in Onshape, **Cambia strategia** e **Annulla strategia**;
    - **Ricontrolla**, con sotto l'ora dell'ultimo controllo su Onshape e l'esito («nessuna modifica» oppure «pezzo riletto e rianalizzato»);
    - i punti da guardare, divisi per gravità e numerati sulla **mappa 3D**. I punti aperti sono sempre numerati da 1: **1 è il più grave**, da sistemare per primo. Quando un punto è risolto o ignorato, gli altri si rinumerano;
    - **Scala 1:1:** il pezzo a grandezza vera sullo schermo, dopo una calibrazione con una carta di credito;
    - **Visualizza in AR/XR:** scarica il pezzo in GLB.
    
    Aprendo un punto si vedono subito la guida, cosa succede e cosa puoi fare; «Perché conta», «Fonti e incertezza» e la domanda all'AI si aprono a richiesta. I pulsanti del punto:
    - **Guidami con…** (il comando, per esempio Fillet): la guida passo per passo dentro il pannello («Passo 2 di 5» con il pallino «i» che spiega dove sono le cose in Onshape, Interrompi / Avanti). Finisce con **Ho fatto: ricontrolla**, che rilegge il pezzo e dice «Punto 4 risolto da te» (prima → dopo) oppure «ancora da sistemare». Se un comando l'hai già usato, la volta dopo CoForma mostra solo il promemoria.
    - **Perché 0,8 mm?:** la tabella dei valori possibili, con fonte.
    - **Ignora** (motivo facoltativo, nessuno già scelto: la conferma dice «Punto 3 ignorato», e «motivo salvato» solo se l'hai dato) e **Segna come sistemato**.
    - **Mostra dove in Onshape:** la mappa di CoForma si avvicina al punto e si gira verso di te; in Onshape le facce e gli spigoli del punto vengono evidenziati. Onshape non permette alle app di muovere la sua vista: per avvicinarti clicchi la zona evidenziata, poi tasto destro → Zoom to selection (il pannello lo ricorda).
    - **Non ti è chiaro? Chiedi all'AI:** scrivi nella casella cosa non ti è chiaro (o tocca uno spunto: «Non capisco perché è un problema», «Come lo faccio in Onshape?», «Fammi un esempio concreto», «Da dove viene questo numero?») e premi **Chiedi**. CoForma apre la Chat e manda all'AI (quella della tua chiave) la tua domanda insieme al riassunto del punto: dove, cosa, perché, passi, misure e fonti. Senza domanda chiede una spiegazione più semplice. Poi puoi continuare a fare domande.
    
    I punti risolti e ignorati vanno nell'archivio (✓ e –).
  - **Confronto.** «Confronta diverse opzioni di stampa»: materiale (PLA, PETG, ABS, ASA, TPU, PC, PA12, PA6-CF, filtrati per «Cosa ti serve?»), riempimento e perimetri, ognuno con una «i» che spiega a cosa serve, rispetto a quelle in uso (il modello non cambia). Appena cambi un'opzione la tabella affianca «In uso» e «Con le tue modifiche» (tempo, materiale, costo, indice di robustezza) e dice perché cambia. Sotto ci sono:
    - la **mappa degli spessori**, da aprire;
    - **Mostra fonti**: schede tecniche con link, e le tue ipotesi di €/kg e flusso, modificabili;
    - **Stampa con le mie modifiche** (compare se hai cambiato qualcosa) e **Procedi con l'esportazione**: **Salva report (PDF)** ed **Esporta STL**. Non ci sono spunte obbligatorie: se restano consigli non seguiti il pannello lo dice, ma si esporta lo stesso.
  - **Chat.** L'assistente, in **Demo guidata** o **AI libera** (vedi più sotto).
- **Barra in fondo:**
  - stato del modello («Modello sincronizzato · adesso», «Modello non letto», «Anteprima · esempio»); un clic apre **Collegamento Onshape**;
  - **Decisioni (n)**: apre la cronologia, con l'etichetta «Proposta CoForma», «Tua scelta», «AI, su tua richiesta» o «Esito».

## Chi fa cosa

- **Le strategie le applica CoForma, solo quando le selezioni tu.** In Onshape aggiunge una feature **Move face** («CoForma A · parete 0,89 → 1,6 mm») per ogni gruppo di pareti sottili, poi rilegge il pezzo e misura le pareti.
  - Se una parete è diventata più sottile, CoForma toglie la feature.
  - Se non è cresciuta abbastanza, lo scrive.
  - **Annulla** (nel riepilogo o nel toast) toglie tutte le feature.
- **I punti dell'Analisi li sistemi tu** (Fillet, Move face, Chamfer…): CoForma ti guida e poi controlla. Così il comando lo impari.
- **L'AI** (AI libera: Claude, ChatGPT o Gemini, secondo la chiave) può muovere il pannello: cambiare scheda, priorità e uso, generare le strategie, provare un materiale nel Confronto, aprire un punto. Non può applicare strategie, modificare il modello, segnare punti o esportare.

## Ogni situazione

| Situazione | Cosa succede |
|---|---|
| App registrata in Onshape | Legge il pezzo, applica le strategie con Move face, chiede a Onshape di selezionare spigoli e facce. |
| Estensione del browser | Come l'app, ma la selezione nel modello la fai a mano (CoForma mostra un fumetto). |
| Anteprima (fuori da Onshape) | Lavora sull'ingranaggio d'esempio (`modello/ingranaggio-z24.json`): analisi, mappa, Confronto ed export veri, modifiche delle strategie simulate e dichiarate come tali. |
| Server spento o pezzo non leggibile | Dice perché e intanto mostra l'esempio. Le strategie usano solo il profilo di stampa. |
| Chiavi senza permesso di scrittura | La strategia vale come profilo di stampa; il pannello spiega quale permesso manca e le pareti restano nell'Analisi, da fare con la guida. |
| Versione del documento | Non scrive (Onshape lo vieta) e lo dice. |
| Senza WebGL | La mappa non c'è, tutto il resto funziona. |

## Cosa usa di Onshape

- **Lettura** con le API REST, tramite `server.js` e le tue chiavi: parti, misure, feature, geometria tassellata e una FeatureScript di misura (`/api/analisi`). Con questi dati CoForma trova i punti: denti senza raccordo, pareti e nervature sottili, radici delle clip, boss, fori piccoli, sbalzi, ingombro e feature in errore.
- **Scrittura** (solo per le strategie): `POST /api/applica` aggiunge le feature Move face, `POST /api/annulla` le toglie. Il server accetta al massimo 10 modifiche per volta, 40 facce ciascuna, spostamenti fino a 3 mm e solo su un workspace.
- **Messaggi a Onshape:** `applicationInit` all'avvio, `requestSelectionHighlight` per «Mostra dove in Onshape», `requestSelection` per i passi delle guide, `showMessageBubble` per i fumetti.

## Fonti

Le fonti esterne sono link veri, e ogni scheda dice per cosa CoForma la usa:

| Fonte | Usata per |
|---|---|
| ISO 53 | Raccordo al piede del dente: 0,38 × modulo |
| Formlabs | Spessore delle pareti e clip snap-fit |
| Onshape | Regola dei 45° e guida del comando Fillet |
| SPIROL | Boss per viti e inserti |
| Polymaker e Prusament (schede tecniche) | PLA, PETG, ABS, ASA, TPU, PC e PA6-CF |
| Polymaker Wiki (guida ai materiali) | quale materiale per quale bisogno |
| Fil-A-Gehr (scheda tecnica) | PA12 |
| University of Wisconsin | Effetto di perimetri e riempimento |

Le ipotesi di calcolo di CoForma (tempo, costo, indice di robustezza) sono dichiarate come stime ±25%, senza link.

**File**

| File | Contenuto |
|---|---|
| `server.js` | Server locale, API REST di Onshape in lettura e scrittura |
| `.env.example` | Modello per le chiavi |
| `index.html`, `styles.css` | Struttura e stile del Figma |
| `onshape.js` | Collegamento con Onshape e con il server |
| `analisi.js` | Misure sul pezzo |
| `regole.js` | Spiegazioni, passi e valori proposti |
| `lingua.js`, `lingua-en.js` | Lingua del pannello e traduzione inglese |
| `data.js` | Strategie, materiali, fonti, esempio e risposte della demo |
| `app.js` | Interfaccia |
| `mappa.js` | Mappa 3D: numeri, spessori, scala 1:1 |
| `esporta.js` | STL e GLB |
| `assistente.js` | Regole e comandi dell'AI libera |
| `ai.js` | Chiamata all'AI: Claude, ChatGPT o Gemini, secondo la chiave |
| `featurescript/analisi.fs` | FeatureScript di misura |
| `vendor/` | three.js e l'SDK di Anthropic |
| `sources/` | Pagine delle fonti |
| `modello/` | Pezzi di prova |
| `manifest.json`, `estensione/content.js` | Estensione del browser |

## Lingua

CoForma segue la lingua di Onshape: italiano se Onshape è in italiano, inglese per tutte le altre. Cambiano testi, nomi dei comandi nella guida («Raccordo» o «Fillet»), numeri, date, report PDF e risposte della Chat.

La lingua si ricava, in ordine, da:

1. `locale`, che Onshape aggiunge all'indirizzo del pannello;
2. le impostazioni dell'account Onshape, lette dal server (`/api/lingua`): se la lingua è diversa, il pannello si ricarica una volta;
3. la lingua del browser.

Quale è in uso, e da dove arriva, si legge in basso a sinistra → **Collegamento Onshape** → Documento → `lingua`. In Onshape si cambia da My account → Preferences.

I testi nel codice sono in italiano e passano da `T(…)`; la traduzione è in `lingua-en.js`. Se cambi un testo italiano, cambia anche la sua chiave lì, altrimenti in inglese resta in italiano.

## Modelli di prova

**Ingranaggio Z24** (il pezzo del Figma):

| File | A cosa serve |
|---|---|
| `modello/ingranaggio-z24.step` | Da importare in Onshape. Onshape lo apre come solido: CoForma può misurarlo, e si possono fare Fillet e Move face. |
| `modello/ingranaggio-z24.stl` | Mesh per lo slicer o per guardarlo. Importato in Onshape diventa una mesh, che CoForma non può analizzare: per il plugin usa lo STEP. |
| `modello/ingranaggio-z24.json` | Analisi già pronta, usata dall'anteprima. |

24 denti, modulo 2, Ø52 × 12 mm, foro Ø8. Contiene apposta i tre punti del Figma:

1. **Denti:** spigolo vivo alla base, nessun raccordo al piede (48 spigoli). CoForma propone Fillet da 0,8 mm su un vano, poi Circular pattern.
2. **Nervature:** sei tra mozzo e corona, spesse 0,9 mm. Sotto 1,2 mm con tre perimetri: la strategia A le porta a 1,6 mm.
3. **Labbro:** sul mozzo, con la faccia sotto inclinata di 60° dalla verticale. Lo sbalzo è oltre 45°.

**Tasto Microonde** (`modello/tasto-microonde.step`, il pezzo della Bozza) resta come secondo pezzo di prova: clip, parete sottile e boss.

**Importarli:** su Onshape, **Crea → Importa** (oppure **+** in basso a sinistra → **Importa**) e scegli lo `.step`.

**Rigenerarli:** con CadQuery 2.5 (`pip install cadquery==2.5.2`), lancia `python ingranaggio_z24.py` o `python tasto_microonde.py` nella cartella `modello/`. I parametri sono in cima ai file.

## Chat AI (modalità «AI libera»)

**Attivarla**

1. Crea una chiave API di una di queste AI (serve un account con credito: si paga a consumo):
   - **Claude**: https://console.anthropic.com (la chiave inizia con `sk-ant-`);
   - **ChatGPT**: https://platform.openai.com (inizia con `sk-`);
   - **Gemini**: https://aistudio.google.com (inizia con `AIza`).
2. In CoForma apri **Chat** → **AI libera**, oppure **Impostazioni**. Incolla la chiave e premi **Verifica e salva**.
3. CoForma riconosce dalla chiave di quale AI si tratta e la verifica. Se va bene, la salva e passa da solo in AI libera. In tutto il pannello compare il nome dell'AI in uso.

La chiave resta solo nel browser: nella memoria dell'estensione, oppure in quella della pagina se usi `localhost:8000`. Non va mai messa nei file né condivisa. **Rimuovi chiave** la cancella e riporta la Chat in demo guidata.

**Cosa sa fare**

- Risponde a domande sul pezzo, sulla stampa 3D e su Onshape, nella lingua del pannello. Per le informazioni esterne usa la ricerca web e chiude ogni risposta con «Fonti:» e i link.
  - Il pannello mostra i link come pulsanti e segnala quelli che non vengono dalla ricerca.
  - Se non ci sono link, lo dice: la risposta è da considerare non verificata.
- A ogni messaggio riceve lo stato del pannello: scheda, pezzo, vincoli, strategie, strategia applicata, punti dell'Analisi (aperti, risolti e ignorati), Confronto e modalità Onshape.
- **Memoria interna:** CoForma tiene un diario di tutto quello che fai e decidi nel pannello (schede aperte, vincoli, strategia, punti aperti, passi delle guide, ricontrolli con esito, punti risolti o ignorati, prove nel Confronto, domande in Chat). Il diario non si vede: va all'AI con ogni messaggio, così sa già cosa è successo e da dove ripartire. Resta nel browser, uno per pezzo (al massimo 150 voci); le voci di prima di un ricaricamento sono segnate come «sessioni precedenti».
- Comandi: `vai_alla_fase`, `imposta_priorita`, `imposta_uso`, `genera_strategie`, `seleziona_strategia` (aggiunge un pulsante che apre il dettaglio: non applica), `prova_materiale`, `evidenzia_warning`, `seleziona_nel_modello`, `proponi_apertura`. Ogni azione compare come riga nella risposta e finisce nella cronologia come «AI, su tua richiesta».

**Dettagli tecnici**

- Modelli: Claude `claude-opus-5-5` (pensiero adattivo, effort `low`, fallback lato server, 4 $ / 20 $ per milione di token); ChatGPT `gpt-6.2-sol` (API Responses, reasoning `low`, 2 $ / 10 $); Gemini `gemini-4-hydrogen` (generateContent, thinking `LOW`). Un messaggio costa in genere qualche centesimo.
- Ricerca web per le fonti: `web_search` di Anthropic, `web_search` di OpenAI, `googleSearch` di Gemini. Con Gemini i link delle fonti possono passare da un indirizzo di reindirizzamento di Google.
- Claude risponde in streaming; ChatGPT e Gemini mostrano la risposta quando è completa.
- Se cambi chiave (e quindi AI), la conversazione in Chat riparte: la memoria interna resta.
- `vendor/anthropic-sdk.js` è `@anthropic-ai/sdk` 1.14.0 impacchettato con esbuild, perché un'estensione non può caricare codice da internet. Per rigenerarlo (in una cartella qualsiasi):
  ```bash
  npm i @anthropic-ai/sdk@1.14.0 esbuild@0.24.2
  echo "export { default } from '@anthropic-ai/sdk';" > entry.js
  npx esbuild entry.js --bundle --format=esm --platform=browser --target=es2020 --minify --outfile=vendor/anthropic-sdk.js
  ```

## Piano B · estensione per Chrome o Brave

Serve finché Onshape non permette al tuo account di registrare l'app («Al momento il tuo account non è idoneo per creare un'applicazione»). Non richiede nessuna registrazione su Onshape: l'estensione contiene il pannello.

Per leggere e modificare il modello servono anche:
- `node server.js` acceso;
- in `.env` l'ID dell'estensione: `COFORMA_EXTENSION_ID=`. Lo trovi in `brave://extensions`, sotto CoForma, alla voce «ID». Senza l'ID il server rifiuta l'estensione, e lo scrive.

**Installarla (una volta sola)**

1. In Brave apri `brave://extensions` (in Chrome `chrome://extensions`).
2. Attiva **Modalità sviluppatore** in alto a destra.
3. **Carica estensione non pacchettizzata** → scegli la cartella `CoForma-Onshape`.
4. Apri un documento su cad.onshape.com, o ricarica la pagina se era già aperto.

Dopo aver modificato i file, premi ↻ sulla scheda di CoForma in `brave://extensions` e ricarica Onshape.

**Usarla**

- CoForma compare in un riquadro a destra, sopra il modello.
  - Si **sposta** trascinando la barra scura in alto.
  - Si **ridimensiona** dall'angolo in basso a sinistra.
  - Con un doppio clic sulla barra torna al suo posto.
- **×** chiude il riquadro, il pulsante **CoForma** in basso a destra lo riapre. Anche **Alt+Shift+C** lo apre e lo chiude. **Nascondi** nel pannello lo riduce alla sola barra.
- «Mostra dove in Onshape» avvicina solo la mappa di CoForma: l'estensione non può evidenziare nel modello, quindi la zona in Onshape la cerchi tu (il fumetto dice dove). I fumetti li disegna l'estensione, in basso al centro della pagina.
- Tutto il resto è identico all'app.

## Sicurezza

- Il server ascolta solo su questo Mac (127.0.0.1 e ::1), accetta solo richieste con l'indirizzo e l'origine previsti, e serve solo i file del pannello. `.env`, `server.js` e `featurescript/` non si aprono dal browser.
- Le scritture accettano solo POST in JSON, dal pannello o dall'estensione, e il server le controlla. Le regole sono quelle in «Cosa usa di Onshape».
- Le chiavi Onshape restano in `.env`: il browser riceve solo i dati del pezzo. Onshape si chiama solo in https.
- Il pannello si mostra solo dentro Onshape (o da sé): altri siti non possono incorniciarlo. Una Content Security Policy blocca il codice e le connessioni che non servono (solo il server locale e le API di Anthropic, OpenAI e Google per la Chat).
- La chiave dell'AI (Anthropic, OpenAI o Google) resta nel browser (memoria di questa pagina o dell'estensione), mai nel server né nei file. Chi ha accesso a quel browser la vede: va rimossa dalle Impostazioni quando non serve.
- **Ricontrolla** chiede ogni volta a Onshape la versione corrente del documento (1 chiamata). Se è cambiata rilegge tutto il pezzo (6 chiamate); se è la stessa lo dice senza rileggere. Due clic nello stesso secondo valgono uno. La copia letta vale 10 minuti; dopo una modifica di CoForma si butta e si rilegge.
- Se il terminale ha `NODE_TLS_REJECT_UNAUTHORIZED=0`, il server lo segnala all'avvio: quella variabile disattiva il controllo dei certificati.

## 1. Chiavi API di Onshape (una volta sola)

1. Su Onshape: **icona dell'account → My account → Developer → API keys → Create new API key**.
2. Spunta **Application can read your documents** e **Application can write to your documents**. Senza la seconda, CoForma legge e guida ma non applica le strategie al modello: lo dice nel pannello.
3. Onshape mostra **Access key** e **Secret key**. La secret compare una volta sola: copiala subito.
4. In questa cartella copia `.env.example` in `.env` e incolla le due chiavi:
   ```bash
   cd CoForma-Onshape   # dalla cartella del progetto
   cp .env.example .env
   open -e .env
   ```
   ```
   ONSHAPE_ACCESS_KEY=la-tua-access-key
   ONSHAPE_SECRET_KEY=la-tua-secret-key
   ```

Le chiavi restano in `.env`, sul tuo Mac: il server le usa per parlare con Onshape e al browser arrivano solo i dati del pezzo. `.env` è escluso da git (`.gitignore`): non va mai condiviso né caricato su GitHub.

Le chiavi agiscono a tuo nome: leggono e modificano solo i documenti che puoi aprire e modificare tu. Se una chiave finisce per sbaglio da qualche parte, cancellala da Developer → API keys e creane un'altra.

Una chiave non si può cambiare dopo averla creata. Se ne hai già una solo in lettura, creane una nuova con entrambi i permessi.

## 2. Avviare CoForma sul Mac

```bash
cd CoForma-Onshape   # dalla cartella del progetto
node server.js
```

Serve Node 18 o più recente (nessun `npm install`). Il server serve il pannello su http://localhost:8000 e risponde solo da questo computer, mai dalla rete. All'avvio scrive se ha trovato le chiavi.

- Per controllare le chiavi apri http://localhost:8000/api/stato: deve comparire il tuo nome Onshape.
- Aperto da solo nel browser, il pannello è in **anteprima** sull'ingranaggio d'esempio.
- Il piano Student ha un numero limitato di chiamate API:
  - CoForma legge il modello quando apri il pannello (7 chiamate) e dopo una modifica; **Ricontrolla** costa 1 chiamata se il pezzo non è cambiato, 7 se è cambiato;
  - applicare una strategia costa 1 chiamata per feature, più la rilettura.
  
  Il conteggio della sessione è in Collegamento Onshape.

## 3. Registrare l'app in Onshape (una volta sola)

Serve per far comparire CoForma nel pannello destro del Part Studio. Le chiavi API del passo 1 servono invece per leggere e modificare il modello: sono due cose distinte e servono entrambe.

1. Su Onshape: **icona dell'account in alto a destra → My account → Developer** (nella lista a sinistra) → scheda **OAuth applications** → **Create new OAuth application**.
   - Name: `CoForma`
   - Primary format: `it.interact.coforma` (deve essere unico e non si cambia più: se Onshape lo rifiuta, aggiungi le tue iniziali, es. `it.interact.coforma.snm`)
   - Summary: `Assistente alla progettazione per la stampa 3D`
   - Redirect URLs: `http://localhost:8000` (senza `/` finale; Onshape accetta solo https, con l'eccezione di `http://localhost:<porta>`)
   - Type: **Integrated Cloud App** (è l'app che vive dentro Onshape in un iframe)
   - OAuth URL: lascialo vuoto
   - Supports collaboration: non serve
   - Permissions: **Application can read your documents** e **Application can write to your documents**
   - **Create application.** Il secret compare una volta sola: per ora non serve, ma salvalo.
2. Nell'app appena creata → scheda **Extensions** → **Add extension**:
   - Name: `CoForma`
   - Location: **Element right panel**
   - Context: **Inside part studio**
   - Action URL:
     ```
     http://localhost:8000/?documentId={$documentId}&wvm={$workspaceOrVersion}&wvmId={$workspaceOrVersionId}&elementId={$elementId}
     ```
   - Icon: `icon.png` di questa cartella
3. Scheda **Details** → **Create store entry** (Category: Content, Vendor: interACT) → **Create**.
4. Vai su https://cad.onshape.com/appstore?sort=date, apri CoForma (segnata PRIVATE) → **Subscribe** → **Get for free**. Nessun altro può vederla.
5. Apri un Part Studio e ricarica la pagina. A destra compare l'icona di CoForma.

## 4. Provarlo

Con `node server.js` acceso, importa `modello/ingranaggio-z24.step` e apri il pannello in Onshape. In basso a sinistra deve comparire un pallino verde con scritto **Modello sincronizzato · adesso**. Se c'è scritto **Modello non letto**, il motivo è in Collegamento Onshape (clic sulla barra) e intanto il pannello mostra l'esempio.

1. **Vincoli:** il pezzo deve risultare «Ingranaggio · 24 denti, modulo 2». Scegli «Regge un carico» e metti Resistenza 80, Velocità 40, Estetica 20, poi premi Genera strategie: la A è consigliata.
2. Sulla **A** premi **Applica al modello**. Nella Feature list di Onshape compaiono le feature «CoForma A · parete …». Il riepilogo dice «verificato 0,89 → 1,6 mm» per le nervature.
3. **Analisi:** apri il punto dei denti → **Guidami con Fillet** → segui i passi in Onshape → **Ho fatto: ricontrolla**. Deve comparire «Punto … risolto da te».
4. **Confronto:** prova PLA e PETG, poi **Procedi con l'esportazione**.
5. **Annulla strategia:** le feature di CoForma spariscono dalla Feature list.

## Se qualcosa non va

- **«Server locale spento» o «Le API non rispondono»:** avvia CoForma con `node server.js`, non con python.
- **«Chiavi API mancanti»:** manca `.env`, oppure è vuoto. Dopo averlo modificato, riavvia il server (Ctrl+C, poi `node server.js`).
- **«Onshape non accetta le chiavi»:** access e secret sono scambiate, incomplete o cancellate. Creane di nuove.
- **«Onshape non ha dato il permesso di modificare il modello»:** la chiave non ha «Application can write to your documents», oppure il documento è solo in lettura per te. Crea una chiave con entrambi i permessi (vedi passo 1).
- **«Stai guardando una versione»:** torna al workspace (Main) del documento.
- **Una feature «CoForma …» è rossa in Onshape:** CoForma la toglie da solo se Onshape la segna in errore. Se ne resta una, cancellala dall'elenco Funzioni.
- **Non trovi «Developer» in My account, o «Create application» non fa nulla:**
  - ricontrolla Redirect URL (niente `/` finale, niente https su localhost) e Primary format (prova un nome diverso);
  - se la voce Developer proprio non c'è, il tuo piano non la include: usa l'estensione (Piano B).
- **Usate Chrome o Brave.** Onshape è in https e il pannello in http su localhost: Chrome e Brave lo accettano, Safari può bloccarlo.
- **I download (STL, GLB, report) non partono dentro Onshape:** alcuni iframe bloccano i download. Usa l'estensione, oppure esporta da Onshape (tasto destro sulla parte → Esporta).
- **Pannello bianco:** il server è spento, oppure l'Action URL non punta a `localhost:8000`.
- **«Anteprima · esempio» dentro Onshape:** l'Action URL non contiene `documentId`. Ricontrolla i segnaposto.

## Prossimi passi

1. Usare il messaggio `SELECTION` di Onshape per controllare che lo spigolo selezionato sia proprio quello del passo della guida.
2. Provare le strategie su altri pezzi: Move face su facce curve o di pattern può essere rifiutata da Onshape. CoForma la toglie e lo dice, ma va visto quanto spesso succede.
3. Passare dalle chiavi API a **OAuth**: è l'accesso previsto per un'app che usano altre persone (ognuno con il proprio account). Per i test in locale le chiavi bastano.
