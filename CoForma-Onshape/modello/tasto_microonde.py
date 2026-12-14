"""Tasto Microonde (Rev A) per provare CoForma in Onshape.

Genera tasto-microonde.step, da importare in Onshape (uno STL non andrebbe bene:
Onshape lo importa come mesh e non permette il Fillet).
Il pezzo contiene apposta i punti critici che CoForma segnala:
  - clip con radice a spigolo vivo, spessore 1.4 mm  -> warning "Flessione alla radice della clip"
  - parete laterale assottigliata a 1.0 mm            -> warning "Parete base sotto soglia"
  - boss Ø5 con foro Ø2.5 (parete 1.25 mm)           -> warning "Ovalizzazione boss al serraggio"
Unità: millimetri. Asse Z verso l'alto, faccia superiore del tasto a z = 8.

Uso: python tasto_microonde.py  (richiede cadquery 2.5)
"""

from pathlib import Path

import cadquery as cq

# —— Parametri ——
L, W, H = 80.0, 26.0, 8.0          # guscio del tasto
TOP = 2.0                          # spessore del cielo
WALL = 1.6                         # pareti laterali
R_VERT, R_TOP = 4.0, 1.5           # raccordi esterni
THIN_WALL = 1.0                    # punto sotto soglia (parete +Y)
CLIP_X = 32.0                      # posizione delle clip (centro, ±X)
CLIP_T, CLIP_W = 1.4, 8.0          # spessore radice e larghezza clip
CLIP_BOTTOM = -12.0                # punta delle clip
HOOK, HOOK_H, HOOK_FLAT = 1.0, 2.5, 0.5   # dente di aggancio
BOSS_X, BOSS_D, BOSS_HOLE = 18.0, 5.0, 2.5
BOSS_BOTTOM, HOLE_DEPTH = 1.0, 3.5
DIMPLE_D, DIMPLE_DEPTH = 14.0, 0.6

CEIL = H - TOP                     # quota del cielo interno (z = 6)


def build() -> cq.Workplane:
    # Guscio esterno con raccordi
    body = (
        cq.Workplane("XY").box(L, W, H, centered=(True, True, False))
        .edges("|Z").fillet(R_VERT)
        .faces(">Z").edges().fillet(R_TOP)
    )

    # Cavità aperta sotto
    cavity = (
        cq.Workplane("XY").box(L - 2 * WALL, W - 2 * WALL, CEIL, centered=(True, True, False))
        .edges("|Z").fillet(R_VERT - WALL)
    )
    body = body.cut(cavity)

    # Punto sottile sulla parete +Y: tasca interna lunga 14 mm
    inner_y = W / 2 - WALL
    pocket = (
        cq.Workplane("XY")
        .box(14.0, WALL - THIN_WALL, CEIL - 1.0, centered=(True, False, False))
        .translate((0, inner_y, 0))
    )
    body = body.cut(pocket)

    # Clip a sbalzo: braccio + dente rivolto verso l'esterno, radice senza raccordo
    for side in (1, -1):
        arm = (
            cq.Workplane("XY")
            .box(CLIP_T, CLIP_W, CEIL - CLIP_BOTTOM, centered=(True, True, False))
            .translate((side * CLIP_X, 0, CLIP_BOTTOM))
        )
        x0 = side * (CLIP_X + CLIP_T / 2)
        hook = (
            cq.Workplane("XZ")
            .polyline([
                (x0, CLIP_BOTTOM),
                (x0 + side * HOOK, CLIP_BOTTOM + HOOK_H - HOOK_FLAT),
                (x0 + side * HOOK, CLIP_BOTTOM + HOOK_H),
                (x0, CLIP_BOTTOM + HOOK_H),
            ]).close()
            .extrude(CLIP_W / 2, both=True)
        )
        body = body.union(arm).union(hook)

    # Boss per vite autofilettante M3 (foro cieco)
    for side in (1, -1):
        boss = (
            cq.Workplane("XY").workplane(offset=BOSS_BOTTOM)
            .center(side * BOSS_X, 0).circle(BOSS_D / 2).extrude(CEIL - BOSS_BOTTOM)
        )
        hole = (
            cq.Workplane("XY").workplane(offset=BOSS_BOTTOM)
            .center(side * BOSS_X, 0).circle(BOSS_HOLE / 2).extrude(HOLE_DEPTH)
        )
        body = body.union(boss).cut(hole)

    # Incavo per il dito sulla faccia superiore
    dimple = (
        cq.Workplane("XY").workplane(offset=H - DIMPLE_DEPTH)
        .circle(DIMPLE_D / 2).extrude(DIMPLE_DEPTH + 1)
    )
    return body.cut(dimple)


if __name__ == "__main__":
    here = Path(__file__).resolve().parent
    part = build()
    cq.exporters.export(part, str(here / "tasto-microonde.step"))
    bb = part.val().BoundingBox()
    print(f"Solidi: {len(part.solids().vals())} · valido: {part.val().isValid()}")
    print(f"Ingombro: {bb.xlen:.1f} × {bb.ylen:.1f} × {bb.zlen:.1f} mm · volume {part.val().Volume():.0f} mm³")
