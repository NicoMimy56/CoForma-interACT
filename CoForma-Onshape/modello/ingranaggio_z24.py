"""Ingranaggio Z24 (modulo 2) del prototipo Figma, per provare CoForma in Onshape.

Genera due file nella stessa cartella:
  - ingranaggio-z24.step  -> da importare in Onshape (Onshape lo apre come solido:
                              CoForma può misurarlo e si possono fare Fillet e Move face)
  - ingranaggio-z24.stl   -> mesh per lo slicer o per guardarlo (in Onshape uno STL
                              diventa una mesh e CoForma non può analizzarlo)

Il pezzo contiene apposta i tre punti che CoForma deve trovare, come nel Figma:
  1. spigolo vivo alla base dei denti: nessun raccordo al piede (48 spigoli concavi)
  2. sei nervature tra mozzo e corona spesse 0.9 mm (sotto 1.2 mm, tre linee da 0.4)
  3. labbro sul mozzo con la faccia inferiore inclinata di 60° dalla verticale
     (oltre i 45° serve un supporto)
Il foro dell'albero è Ø8 mm. Unità: millimetri, asse Z verso l'alto, base a z = 0.

Uso: python ingranaggio_z24.py  (richiede cadquery 2.5)
"""

import math
from pathlib import Path

import cadquery as cq

# —— Parametri (dal Figma: Ingranaggio Z24 · modulo 2 · fascia 12 mm) ——
Z = 24                 # numero di denti
M = 2.0                # modulo
ALFA = 20.0            # angolo di pressione, gradi
FASCIA = 12.0          # larghezza di fascia (altezza del pezzo)
FORO = 8.0             # foro dell'albero, vincolo fisso
MOZZO_R = 8.0          # raggio esterno del mozzo (Ø16)
CORONA_R = 18.0        # raggio interno della corona
ANIMA = 3.0            # spessore del disco tra mozzo e corona
NERVATURE = 6
NERV_T = 0.9           # spessore delle nervature: sotto soglia apposta
LABBRO_R = 10.5        # raggio esterno del labbro sul mozzo
LABBRO_ANGOLO = 60.0   # inclinazione della faccia sotto il labbro, dalla verticale
LABBRO_BORDO = 1.0     # parte verticale del labbro

R_P = M * Z / 2                       # primitivo: 24
R_B = R_P * math.cos(math.radians(ALFA))  # base: 22.55
R_A = R_P + M                         # testa: 26 (Ø52)
R_F = R_P - 1.25 * M                  # piede: 21.5


def involuta(r):
    """Angolo polare dell'involuta al raggio r (da base circle)."""
    if r <= R_B:
        return 0.0
    a = math.acos(R_B / r)
    return math.tan(a) - a


def fianco(segno, centro):
    """Punti di un fianco del dente, dal piede alla testa. segno: +1 o -1."""
    # Mezzo spessore angolare sul primitivo: π/(2Z), spostato dell'involuta al primitivo
    mezzo = math.pi / (2 * Z) + involuta(R_P)
    pts = []
    raggi = [R_F + (R_B - R_F) * t for t in (0.0, 0.5)] + [R_B + (R_A - R_B) * (i / 10) for i in range(11)]
    for r in raggi:
        th = centro + segno * (mezzo - involuta(r))
        pts.append((r * math.cos(th), r * math.sin(th)))
    return pts


def profilo():
    """Contorno chiuso dei 24 denti, con il piede a spigolo vivo."""
    passo = 2 * math.pi / Z
    w = cq.Workplane("XY")
    primo = None
    for k in range(Z):
        c = k * passo
        destro = fianco(-1, c)              # dal piede alla testa
        sinistro = list(reversed(fianco(+1, c)))  # dalla testa al piede
        if primo is None:
            primo = destro[0]
            w = w.moveTo(*destro[0])
        w = w.spline(destro[1:], includeCurrent=True)
        # testa: arco sul cerchio di testa
        am = c  # il centro del dente
        w = w.threePointArc((R_A * math.cos(am), R_A * math.sin(am)), sinistro[0])
        w = w.spline(sinistro[1:], includeCurrent=True)
        # piede: arco sul cerchio di piede fino al dente successivo (spigolo vivo all'attacco)
        prossimo = fianco(-1, c + passo)[0] if k < Z - 1 else primo
        bm = c + passo / 2  # il centro del vano tra due denti
        w = w.threePointArc((R_F * math.cos(bm), R_F * math.sin(bm)), prossimo)
    return w.close()


def build():
    corona = profilo().extrude(FASCIA)
    # Vuoto tra corona e mozzo sopra l'anima
    vuoto = cq.Workplane("XY").workplane(offset=ANIMA).circle(CORONA_R).circle(MOZZO_R).extrude(FASCIA)
    pezzo = corona.cut(vuoto)

    # Nervature radiali, dal mozzo alla corona
    for k in range(NERVATURE):
        ang = k * 360 / NERVATURE + 15
        lung = CORONA_R - MOZZO_R + 0.6
        nerv = (cq.Workplane("XY").workplane(offset=ANIMA)
                .center((MOZZO_R + CORONA_R) / 2, 0)
                .rect(lung, NERV_T).extrude(FASCIA - ANIMA)
                .rotate((0, 0, 0), (0, 0, 1), ang))
        pezzo = pezzo.union(nerv)

    # Labbro sul mozzo: sotto un cono a 60° dalla verticale, poi un bordo verticale
    salita = (LABBRO_R - MOZZO_R) / math.tan(math.radians(LABBRO_ANGOLO))
    z_top = FASCIA
    z_bordo = z_top - LABBRO_BORDO
    z_start = z_bordo - salita
    labbro = (cq.Workplane("XZ")
              .polyline([(MOZZO_R - 0.3, z_start), (LABBRO_R, z_bordo), (LABBRO_R, z_top), (MOZZO_R - 0.3, z_top)])
              .close().revolve(360, (0, 0, 0), (0, 1, 0)))
    pezzo = pezzo.union(labbro)

    # Foro dell'albero, passante
    pezzo = pezzo.cut(cq.Workplane("XY").circle(FORO / 2).extrude(FASCIA))
    return pezzo


if __name__ == "__main__":
    qui = Path(__file__).resolve().parent
    gear = build()
    cq.exporters.export(gear, str(qui / "ingranaggio-z24.step"))
    cq.exporters.export(gear, str(qui / "ingranaggio-z24.stl"), tolerance=0.01, angularTolerance=0.1)
    bb = gear.val().BoundingBox()
    print(f"Ingombro {bb.xlen:.2f} × {bb.ylen:.2f} × {bb.zlen:.2f} mm · volume {gear.val().Volume() / 1000:.2f} cm³")
