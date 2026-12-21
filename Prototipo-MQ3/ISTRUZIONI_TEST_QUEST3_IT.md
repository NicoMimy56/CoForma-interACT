# Guida di test su Meta Quest 3 — CoForma XR (Prototipo MR)

> *Versione in spagnolo / Versión en español:* [`INSTRUCCIONES_PRUEBA_QUEST3.md`](./INSTRUCCIONES_PRUEBA_QUEST3.md)

Questa cartella contiene tutto il necessario per installare e testare il prototipo di **CoForma XR** (Realtà Mista con Passthrough, parte 3D `Ingranaggio Z24` e finestra interattiva del plugin) su un visore **Meta Quest 3**.

## Contenuto di questa cartella
- `CoFormaXR.apk` — Applicazione compilata per Meta Quest 3 (Android ARM64 / Vulkan / OpenXR / Passthrough).
- `INSTRUCCIONES_PRUEBA_QUEST3.md` — Guida passo dopo passo in spagnolo.
- `ISTRUZIONI_TEST_QUEST3_IT.md` — Questa guida passo dopo passo in italiano.

---

## Passo 1 — Preparare Meta Quest 3 (solo la prima volta)

1. Sul tuo smartphone, apri l'app **Meta Horizon** (con lo stesso account collegato al visore).
2. Vai su **Menu → Dispositivi → Meta Quest 3 → Impostazioni visore → Modalità sviluppatore** e attivala.
3. Se l'hai appena attivata, **riavvia il visore** una volta per applicare l'impostazione.
4. Tieni a portata di mano un **cavo USB-C per dati** per collegare il visore al computer.

---

## Passo 2 — Installare `CoFormaXR.apk` sul visore

Scegli una di queste 3 opzioni (l'**Opzione A** è la più rapida se non vuoi usare il terminale):

### Opzione A — Con SideQuest (interfaccia grafica, la più semplice)
1. Collega Meta Quest 3 al computer tramite USB-C.
2. Indossa il visore e accetta l'avviso **"Consentire il debug USB?"** (seleziona *Consenti sempre da questo computer*).
3. Apri **SideQuest** sul computer (Windows, macOS o Linux).
4. Fai clic sull'icona **Install APK file from folder** (in alto a destra) e seleziona `CoFormaXR.apk`.

### Opzione B — Con Meta Quest Developer Hub (MQDH, ufficiale Meta)
1. Collega il visore tramite USB-C e accetta il debug USB all'interno del visore.
2. Apri **Meta Quest Developer Hub** → **Device Manager**.
3. Trascina il file `CoFormaXR.apk` nella sezione delle applicazioni installate.

### Opzione C — Da terminale con `adb` (Android Platform Tools)
1. Collega il visore tramite USB-C e accetta il debug USB all'interno del visore.
2. Verifica che il visore risulti collegato:
   ```bash
   adb devices
   ```
   *(Deve apparire un dispositivo con stato `device`.)*
3. Installa l'APK eseguendo da questa cartella:
   ```bash
   adb install -r CoFormaXR.apk
   ```

---

## Passo 3 — Aprire l'applicazione su Meta Quest 3

1. Indossa il visore e apri la **Libreria app** (*App Library*).
2. Nel selettore di categoria / filtro (in alto a destra o nella barra laterale), scegli **Origini sconosciute** (*Unknown Sources*).
3. Seleziona **CoForma XR**.
4. Al primo avvio, se il sistema richiede i permessi per **Passthrough / dati spaziali / tracciamento delle mani**, premi **Consenti**.

---

## Passo 4 — Controlli (Controller Touch Plus e Mani)

L'applicazione funziona sia con i **controller Touch Plus** sia con il **tracciamento delle mani** (passa automaticamente da uno all'altro quando appoggi o prendi i controller):

- **Premere pulsanti, schede, slider e pin 3D:**
  - *Con i controller:* punta con il raggio e premi il **Grilletto** (Trigger).
  - *Con le mani:* punta con il raggio della mano ed esegui un **pizzico** (unisci indice e pollice), oppure tocca direttamente i pulsanti da vicino.
- **Spostare e ruotare la parte 3D (`Ingranaggio Z24`):**
  - Avvicina o punta la mano/controller sulla parte e tieni premuto **Grip** (pulsante laterale del controller) oppure fai un **pizzico** diretto per spostarla e ruotarla liberamente in 3D.
- **Ridimensionare (scalare) la parte 3D o la finestra:**
  - Afferra l'oggetto con **entrambe le mani o entrambi i controller contemporaneamente** e allontana o avvicina le mani.
- **Spostare la finestra della UI:**
  - Afferra la finestra dalla **barra superiore blu scuro** (dove compare `CoForma`) con Grip o pizzico e posizionala dove preferisci.

---

## Passo 5 — Checklist di test (cosa verificare e annotare)

- [ ] **Passthrough (Realtà Mista):** si vede la stanza reale sullo sfondo e non uno sfondo nero o grigio.
- [ ] **Posizione iniziale:** all'apertura dell'app (da seduti o in piedi), sia l'ingranaggio sia la finestra compaiono davanti a te a distanza e altezza comode.
- [ ] **Manipolazione 3D:** puoi spostare, ruotare e scalare con due mani sia la parte sia la finestra (con controller e con mani).
- [ ] **Lingua:** il selettore **IT / ES / EN** nella barra superiore cambia correttamente tutti i testi dell'interfaccia.
- [ ] **Scheda 1 (`Vincoli`):** funziona il cambio di processo (*Fresatura CNC / Stampa 3D*), materiale e slider.
- [ ] **Scheda 2 (`Analisi`):**
  - [ ] Vengono mostrati gli overlay colorati su facce e spigoli.
  - [ ] I **4 pin 3D** sulla parte sono ben distinguibili e **non si sovrappongono** tra loro.
  - [ ] Premendo un pin 3D viene selezionata e aperta la relativa criticità nella finestra.
  - [ ] Funziona la **mappa spessori** e il pulsante **scala reale 1:1** / reset.
- [ ] **Scheda 3 (`Confronto`):** le caselle di controllo finali si selezionano correttamente senza che lo scorrimento salti in alto.
- [ ] **Scheda 4 (`Chat`) e finestre modali (`Decisioni` / `Aiuto`):** si aprono e si chiudono senza problemi.
- [ ] **Comfort visivo:** leggibilità del testo nella finestra flottante, fluidità generale e facilità d'uso di pulsanti/slider.

---

## Risoluzione rapida dei problemi

- **`CoForma XR` non compare in Origini sconosciute:** verifica che la *Modalità sviluppatore* sia attiva nell'app Meta Horizon, riavvia il visore e reinstalla l'APK.
- **Si vede uno sfondo nero invece della stanza (Passthrough):** vai in *Impostazioni di Quest 3 → App → Autorizzazioni* (o Privacy e sicurezza) e verifica che **CoForma XR** abbia il permesso per dati spaziali / Passthrough.
- **La parte o la finestra sono finite troppo lontano o fuori posizione:** chiudi e riapri l'app (oppure usa il pulsante di reset nella UI per riportare la parte alla posa iniziale).
