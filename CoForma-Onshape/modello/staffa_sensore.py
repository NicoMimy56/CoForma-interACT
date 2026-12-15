"""Staffa porta-sensore a L: pezzo di prova "alla cieca" per CoForma.

Genera staffa-sensore.step (da importare in Onshape) e staffa-sensore.stl.
Gli errori sono messi apposta; l'elenco con misure, formule e fonti è in
staffa-sensore-SOLUZIONI.md (da aprire solo dopo aver provato CoForma).

Unità: millimetri. Si stampa con la base sul piatto (Z in alto, base a z = 0).
Uso: python staffa_sensore.py  (richiede cadquery 2.5)
"""

from pathlib import Path

import cadquery as cq

# —— Corpo (corretto) ——
BASE = (60.0, 40.0, 4.0)        # X, Y, Z
MURO_T = 3.0                    # spessore del muro verticale (y 0..3)
MURO_H = 40.0                   # altezza del muro sopra la base

# —— Parti con errore ——
NERV_T = 0.7                    # due nervature triangolari (sotto due linee da 0.4)
NERV_LATO = 20.0
NERV_X = (10.0, 50.0)

FORO_CAVO = 10.0                # foro orizzontale per il cavo, nel muro
FORO_CAVO_Z = 24.0              # quota del centro (assoluta)

MENSOLA = (30.0, 15.0, 4.0)     # mensola in cima al muro, sbalzo orizzontale

CLIP_T = 1.5                    # clip snap-fit verticale sulla base, radice senza raccordo
CLIP_L = 6.0                    # lunghezza del braccio
CLIP_DENTE = 1.0                # sottosquadro (freccia che la clip deve fare)
CLIP_LARGH = 10.0
CLIP_Y = 34.0

BOSS_D = 4.0                    # boss per vite M3 autofilettante
BOSS_FORO = 2.5
BOSS_H = 8.0
BOSS_XY = ((8.0, 32.0), (52.0, 32.0))

FORO_LED = 1.5                  # foro verticale piccolo nella base
FORO_LED_XY = (30.0, 22.0)

# —— Controlli (fatti bene: CoForma non deve segnalarli) ——
FORI_FISSAGGIO = 4.0            # due fori orizzontali Ø4 nel muro
FORI_FISSAGGIO_XZ = ((8.0, 34.0), (52.0, 34.0))


def staffa():
    bx, by, bz = BASE
    corpo = cq.Workplane("XY").box(bx, by, bz, centered=False)

    # Muro verticale lungo il bordo y = 0
    muro = cq.Workplane("XY").box(bx, MURO_T, MURO_H, centered=False).translate((0, 0, bz))
    corpo = corpo.union(muro)

    # Nervature triangolari tra muro e base (piano YZ, estruse in X)
    for x in NERV_X:
        tri = (
            cq.Workplane("YZ", origin=(x - NERV_T / 2, 0, 0))
            .polyline([(MURO_T, bz), (MURO_T + NERV_LATO, bz), (MURO_T, bz + NERV_LATO)])
            .close()
            .extrude(NERV_T)
        )
        corpo = corpo.union(tri)

    # Mensola in cima al muro, a sbalzo verso +Y
    mx, my, mz = MENSOLA
    mensola = cq.Workplane("XY").box(mx, my, mz, centered=False).translate(
        ((bx - mx) / 2, MURO_T, bz + MURO_H - mz))
    corpo = corpo.union(mensola)

    # Clip snap-fit: braccio verticale con dente in cima, radice a spigolo vivo
    y0, y1 = CLIP_Y, CLIP_Y + CLIP_T
    profilo = [
        (y0, bz), (y1, bz), (y1, bz + CLIP_L),
        (y1 + CLIP_DENTE, bz + CLIP_L), (y1, bz + CLIP_L + 2.0), (y0, bz + CLIP_L + 2.0),
    ]
    clip = (
        cq.Workplane("YZ", origin=((bx - CLIP_LARGH) / 2, 0, 0))
        .polyline(profilo).close().extrude(CLIP_LARGH)
    )
    corpo = corpo.union(clip)

    # Boss per le viti, sulla base
    for x, y in BOSS_XY:
        boss = cq.Workplane("XY").circle(BOSS_D / 2).extrude(BOSS_H).translate((x, y, bz))
        corpo = corpo.union(boss)

    # Fori verticali: boss (passanti fino sotto la base) e LED
    for x, y in BOSS_XY:
        corpo = corpo.cut(cq.Workplane("XY").circle(BOSS_FORO / 2).extrude(bz + BOSS_H).translate((x, y, 0)))
    lx, ly = FORO_LED_XY
    corpo = corpo.cut(cq.Workplane("XY").circle(FORO_LED / 2).extrude(bz).translate((lx, ly, 0)))

    # Fori orizzontali nel muro (asse Y): cavo Ø10 (errore) e fissaggio Ø4 (controllo)
    def foro_muro(x, z, d):
        return cq.Workplane("XZ", origin=(x, MURO_T + 0.5, z)).circle(d / 2).extrude(MURO_T + 1.0)

    corpo = corpo.cut(foro_muro(bx / 2, FORO_CAVO_Z, FORO_CAVO))
    for x, z in FORI_FISSAGGIO_XZ:
        corpo = corpo.cut(foro_muro(x, z, FORI_FISSAGGIO))

    return corpo


if __name__ == "__main__":
    qui = Path(__file__).parent
    pezzo = staffa()
    cq.exporters.export(pezzo, str(qui / "staffa-sensore.step"))
    cq.exporters.export(pezzo, str(qui / "staffa-sensore.stl"), tolerance=0.02, angularTolerance=0.1)
    s = pezzo.val()
    bb = s.BoundingBox()
    print(f"solidi: {len(pezzo.solids().vals())}, valido: {s.isValid()}")
    print(f"ingombro: {bb.xlen:.1f} x {bb.ylen:.1f} x {bb.zlen:.1f} mm, volume: {s.Volume():.0f} mm³")
