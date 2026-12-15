# CoForma — Fondamenti di HCI

Progetto di gruppo del corso **Fondamenti di Human-Computer Interaction**
Politecnico di Milano · A.A. 2026/27 · Tema del corso: **Living with AI**

**Gruppo interACT:** Giovanni Lodovici · Federico Marletta · Sandu Nicholas Mihali · Marco Minora · Jaime Martín Nieto · Andrea Simoncini

**Prodotto:** CoForma — *Progetta, non farti progettare.*

---

## Il problema

Chi realizza **oggetti fisici** (prototipi, stampe 3D, montaggi, maquette, dettagli costruttivi) usa sempre più spesso assistenti AI e generatori 3D per capire *come farlo*, *come dimensionarlo* o *come modellarlo*.

Spesso però questi strumenti restituiscono **blocchi chiusi** e istruzioni già definitive: le segui o le importi, il risultato magari funziona, ma non ti costruisci un’idea dei vincoli, delle conseguenze e dei compromessi. Il rischio è un **doppio deskilling** (fisico e sul software) e decisioni che non sai giustificare.

## Obiettivo

Passare da un’AI esecutrice a una **guida nel flusso di progettazione**: alternative modificabili, diagnosi sul modello, trade-off e fonti visibili, *prima* di fabbricare.

> Dal needfinding il punto di partenza resta il **computer** e l’ambiente di modellazione; la realtà estesa resta un’estensione possibile.

## Utenti

Studenti, maker e giovani progettisti che progettano e realizzano pezzi fisici:

- team e associazioni studentesche (Formula SAE, moto, razzi, aeromodelli, robotica, spazio…)
- studenti di Design, Ingegneria e Architettura che realizzano prototipi o maquette
- chi frequenta laboratori e makerspace (es. Polifactory)
- giovani professionisti che passano dall’università allo studio

---

## Stato del progetto

| Fase | Stato |
|------|-------|
| Definizione del problema e del tema | Completata |
| Needfinding (questionario + interviste) | Completata — 12/10/2026 |
| Personas e identificazione del nome | Completata — ottobre 2026 |
| Task, storyboard e primi prototipi (bassa fedeltà) | Completata — 16/11/2026 |
| Prototipo a media fedeltà | Completata — 08/12/2026 |
| Valutazione euristica (prototipo *Tap* del gruppo RanocchIA) | In corso |
| User testing e report finale | Da fare |

---

## Consegne

| Consegna | Contenuto | Cartella |
|----------|-----------|----------|
| **C1 — Individuazione dei bisogni** | Presentazione, relazione, questionario, interviste | [`Consegne/C1-Needfinding/`](Consegne/C1-Needfinding/) |
| **C2 — Personas e identificazione del nome** | Presentazione, personas, questionario di raffinamento, intervista Giada | [`Consegne/C2-Personas/`](Consegne/C2-Personas/) |
| **C3 — Task, storyboard e primi prototipi** | Presentazione, HTA/TDH, storyboard, prototipi plugin e XR, intervista Centore | [`Consegne/C3-TaskStoryboardPrimiPrototipi/`](Consegne/C3-TaskStoryboardPrimiPrototipi/) |
| **C4 — Prototipo a media fedeltà** | Presentazione, sintesi delle scelte di progetto, guida per i valutatori esterni, modulo di valutazione euristica | [`Consegne/C4-RaffinamentoPrototipo/`](Consegne/C4-RaffinamentoPrototipo/) |
| **C5 — Valutazione euristica** | Report individuali sul prototipo *Tap* del gruppo RanocchIA | [`Consegne/C5 - Valutazioni Euristiche/`](Consegne/C5%20-%20Valutazioni%20Euristiche/) |

---

## Struttura della repository

<!-- STRUTTURA:INIZIO -->
```
index.html                       sito GitHub Pages (resta nella radice)
assets/                          logo, favicon, foto del gruppo
Bozza-CoForma/                   bozza desktop companion (HTML/CSS/JS, flusso C3)
Consegne/
├── C1-Needfinding/
│   ├── 01-Documenti/          presentazione e relazione
│   ├── 02-Questionario/       risposte e grafici
│   ├── 03-Interviste/         tracce, consensi, trascrizioni, profilazione
│   ├── 04-Allegati/           foto e screenshot
│   └── Archivio/              versioni precedenti
├── C2-Personas/
│   ├── C2 - Presentazione.pdf
│   ├── Interview Giada/       consenso, foto, trascrizione
│   ├── Materiali/             logo CoForma, PDF personas
│   └── Questionario/          risposte e grafici di raffinamento
├── C3-TaskStoryboardPrimiPrototipi/
│   ├── C3-Presentazione.pdf
│   ├── Interview Centore/     consenso e intervista
│   └── Materiali/             HTA/TDH, storyboard, prototipi plugin e XR
├── C4-RaffinamentoPrototipo/
│   ├── interACT - C4.pdf      presentazione
│   ├── C4 - CoForma – Sintesi delle Scelte di Progetto.pdf
│   ├── C4 - CoForma – Guida per i Valutatori Esterni.pdf
│   └── Copia di CoForma – Modulo Valutazione Euristica.xlsx
└── C5 - Valutazioni Euristiche/
    └── Personali/             report individuali sul prototipo Tap (RanocchIA)
OrganizzazioneInterACT/
├── 01-Tema/                   tema di progetto
└── 02-Needfinding/            domande e guida alle associazioni
```
<!-- STRUTTURA:FINE -->

---

## Needfinding (C1)

- **Questionario online**: 35 risposte (30 settembre – 9 ottobre 2026) su pratiche di fabbricazione, uso dell’AI, fiducia e reazione al concept.
- **5 interviste semi-strutturate** (20–60 min): utente target maker, giovane progettista, utente estremo, utente esperto, esperto di dominio.

**In sintesi:** l’AI è spesso uno spunto; davanti al dubbio si resta in chat; fiducia e verifica dipendono dall’importanza del pezzo; si impara guardando e chiedendo; il dispositivo di riferimento è il computer.

---

## Personas e nome (C2)

- **Questionario di raffinamento**: 24 risposte su fiducia, verifica, blocchi operativi e priorità dei bisogni.
- **Intervista target** a Giada Cardellini (Interior Design): dal 2D al 3D, blocchi chiusi dei generatori AI, deskilling sul software.
- **Personas**: Giulia Ferraris, Pablo Pérez, Mirko Morelli, Matteo Colombo, Sofia Rinaldi.
- **Quattro bisogni consolidati**: modificabilità post-generazione; assistenza e diagnosi contestuale; trasparenza su alternative e compromessi; tutela di competenze e fonti.
- **Nome del prodotto**: CoForma — collaborazione + forma; value proposition: *Progetta, non farti progettare.*

---

## Task, storyboard e primi prototipi (C3)

- **Intervista 07** a Berardino Centore (esperto di dominio, Tech Innovation Manager Gewiss): drifting dei vincoli, gap pensiero-parola nei prompt testuali, rischio di deskilling nei junior, fonti sempre citate con documento e pagina.
- **Tre task**: (1) dichiarazione dei vincoli e scelta tra 3 strategie; (2) diagnosi contestuale e correzione guidata di un errore geometrico; (3) esplorazione dei trade-off con calibrazione dei nodi, verifica delle fonti e check-list pre-esportazione.
- **HTA e TDH** dei tre task e **storyboard** (Gianni, progetto sotto scadenza).
- **Due prototipi a bassa fedeltà**: [plugin desktop nel CAD](https://www.figma.com/design/aj2TLUAVHHHPSVeftBzuVg/Prototipo-1---Plugin?node-id=0-1) e [mixed reality](https://www.figma.com/design/Pl8WYdtetV801fk5BZXzqa/CoFormaXR?node-id=13-3). Scartati chatbot puro e app mobile second-screen.
- **Scelta**: si porta avanti il plugin desktop (86% degli utenti progetta al PC, 83% non ha un visore XR). Dal prototipo XR si trasferiscono pannelli flottanti collassabili e un riferimento di scala 1:1; resta in valutazione un pulsante «Visualizza in AR/XR».

---

## Prototipo a media fedeltà (C4)

- **[Prototipo interattivo su Figma](https://www.figma.com/design/oTYpSBYu3549Or4ThDGnDL/CoForma-%E2%80%93-Prototipo-Compito-4--InterACT-?node-id=14-16753&p=f&t=uckgkvd06mHEqq9q-0)**: CoForma come pannello a destra dentro il CAD Onshape, con quattro schede in sequenza: Vincoli → Analisi → Confronto → Chat.
- **Dal C3**: interruttore *Scala 1:1 / Riferimento fisico* nella viewport, pannelli flottanti collassabili a sinistra, pulsante *Visualizza in AR/XR* e percorsi alternativi per errori e ripensamenti.
- **Controllo all’utente**: i vincoli si dichiarano prima di generare le strategie; per le criticità CoForma spiega cosa succede ma lascia eseguire all’utente il comando del CAD con una guida in 3 passi; i parametri decisi restano bloccati con un lucchetto; una check-list di 3 verifiche precede l’esportazione e il report delle decisioni.
- **Per i valutatori esterni**: guida con obiettivo, utenti, contesto d’uso, glossario e i tre task da percorrere.

---

## Valutazione euristica (C5)

Valutazione del prototipo a media fedeltà *Tap* del gruppo RanocchIA: un’estensione del browser che mostra quanta acqua ed energia consuma ogni richiesta a un’AI, in «gocce» raccolte in uno «stagno» settimanale. Ogni problema è legato alle 10 euristiche di Nielsen e ha una gravità sulla scala 0–4. I report individuali sono in [`Consegne/C5 - Valutazioni Euristiche/Personali/`](Consegne/C5%20-%20Valutazioni%20Euristiche/Personali/).

---

## Corso

Fondamenti di HCI · Politecnico di Milano
Tema: *Living with AI* — lavoro, creatività e deskilling.
