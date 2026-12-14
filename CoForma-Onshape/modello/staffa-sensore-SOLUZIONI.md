# Staffa porta-sensore · soluzioni

Aprilo **dopo** aver provato CoForma sul pezzo, per confrontare.

Il pezzo è una staffa a L con base 60 × 40 × 4 mm e muro alto 44 mm. Si stampa con la base sul piatto: ugello 0,4 mm, strato 0,2 mm, PLA.

## Gli errori messi apposta (6)

### 1. Nervature troppo sottili: 0,7 mm
- **Dove:** le due nervature triangolari tra muro e base (x = 10 e x = 50).
- **Calcolo:** linee di estrusione = spessore / larghezza linea = 0,7 / 0,4 = 1,75. Non arrivano a due linee intere: lo slicer ne mette una sola o salta la parete.
- **Soglia:** almeno 0,8 mm (2 linee); per un pezzo che lavora, 1,2 mm (3 perimetri).
- **Fonte:** [Formlabs · spessore minimo delle pareti](https://formlabs.com/blog/minimum-wall-thickness-3d-printing/)

### 2. Foro orizzontale per il cavo troppo grande: Ø10
- **Dove:** nel muro, al centro, a 24 mm dal piatto.
- **Calcolo:** la parte alta del foro è un tetto a sbalzo. Oltre i 45° dalla verticale manca un appoggio, e il tratto scoperto è lungo d · sin 45° = 10 × 0,707 ≈ 7,1 mm. Il cielo del foro cola e il foro esce schiacciato.
- **Soluzione:** foro a goccia, Ø ≤ 6 mm, oppure supporti.
- **Fonti:** [Onshape · regola dei 45°](https://www.onshape.com/en/resource-center/tech-tips/top-5-design-tips-for-3d-printing), [All3DP · fori stampati in 3D](https://all3dp.com/2/3d-printing-holes-screw-guide/)

### 3. Mensola a sbalzo orizzontale
- **Dove:** in cima al muro, 30 × 15 mm, con la faccia sotto a 40 mm dal piatto.
- **Calcolo:** la faccia sotto è a 90° dalla verticale, ben oltre i 45°. Sono 450 mm² stampati nel vuoto.
- **Soluzione:** uno smusso o una nervatura a 45° sotto la mensola, oppure i supporti.
- **Fonte:** [Onshape · regola dei 45°](https://www.onshape.com/en/resource-center/tech-tips/top-5-design-tips-for-3d-printing)

### 4. Clip snap-fit che si rompe al primo aggancio
- **Dove:** il braccio verticale sulla base (y = 34), con il dente in cima.
- **Misure:** spessore t = 1,5 mm, lunghezza L = 6 mm, sottosquadro y = 1,0 mm. La radice è a spigolo vivo.
- **Formula (trave a sbalzo, sezione costante):** ε = 1,5 · t · y / L² = 1,5 × 1,5 × 1,0 / 36 = **6,25 %**.
- **Limite del materiale:** il PLA si rompe al 6,3 % nel piano degli strati e all'**1,8 % tra gli strati**. La clip è stampata in verticale, quindi si piega proprio tra gli strati: 6,25 % è circa 3,5 volte il limite. Lo spigolo vivo alla radice concentra ancora di più lo sforzo.
- **Soluzione:**
  - braccio più lungo: con ε = 1,8 % serve L = √(1,5 × 1,5 × 1,0 / 0,018) ≈ 11,2 mm, meglio 15 mm per avere margine;
  - sottosquadro più piccolo;
  - raccordo alla radice;
  - clip stampata in orizzontale.
- **Fonti:**
  - [Bayer · Snap-Fit Joints for Plastics (formula della trave)](https://fab.cba.mit.edu/classes/S62.12/people/vernelle.noel/Plastic_Snap_fit_design.pdf)
  - [Polymaker · scheda PolyLite PLA V5.3 (allungamento a rottura)](https://polymaker.com/wp-content/uploads/lana-downloads/PolyLite_PLA_TDS_V5.3.pdf)
  - [Formlabs · snap-fit stampate](https://formlabs.com/blog/designing-3d-printed-snap-fit-enclosures)

### 5. Boss per vite M3 con parete troppo sottile
- **Dove:** due boss sulla base, Ø4 esterno, foro Ø2,5, alti 8 mm.
- **Calcolo:**
  - parete = (4 − 2,5) / 2 = 0,75 mm, meno di due linee da 0,4;
  - regola pratica: diametro esterno ≈ 2 × diametro della vite = 6 mm per una M3.
  
  Con 0,75 mm la vite autofilettante spacca il boss.
- **Soluzione:** boss Ø6 o più (parete ≈ 1,75 mm).
- **Fonti:** [Protolabs · progettare i boss per viti](https://protolabs.com/resources/blog/design-better-screw-bosses-on-molded-parts), [SPIROL · inserti nei pezzi stampati](https://www.spirol.com/resources/white-papers/how-to-select-a-threaded-insert-for-your-3d-printed-assembly/)

### 6. Foro verticale troppo piccolo: Ø1,5
- **Dove:** nella base, a x = 30, y = 22 (foro per il LED).
- **Perché:** con un ugello da 0,4 mm un foro così piccolo esce più stretto del disegno, o si chiude del tutto.
- **Soluzione:** Ø2 o più, oppure stamparlo più piccolo e passarlo con la punta del trapano.
- **Fonte:** [All3DP · fori stampati in 3D](https://all3dp.com/2/3d-printing-holes-screw-guide/)

## Controlli: fatti bene, CoForma non deve segnalarli

| Elemento | Misura | Perché va bene |
|---|---|---|
| Base | 4 mm | Molto sopra 1,2 mm |
| Muro | 3 mm | Molto sopra 1,2 mm |
| Due fori di fissaggio orizzontali nel muro | Ø4 | Sotto Ø6: il cielo si chiude senza supporti |
| Fori dei boss | Ø2,5 | Sopra Ø2: il problema dei boss è la parete, non il foro |
| Ingombro | 60 × 40 × 44 mm | Sta su qualsiasi piatto |

Se CoForma segnala uno di questi è un **falso positivo**. Se non trova uno dei 6 errori è un **mancato rilevamento**.
