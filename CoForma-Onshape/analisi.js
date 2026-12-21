// CoForma · analisi del pezzo. Dai dati letti da Onshape (server.js → /api/analisi)
// ricava i problemi di stampa 3D e gli errori di Onshape, con le facce e gli spigoli
// coinvolti. Solo fatti e misure: le parole (titoli, spiegazioni, guide) sono in regole.js.
// Funziona nel browser e in Node (per i test).

(function (root) {
  const STAMPANTE = { ugello: 0.4, layer: 0.2, piatto: [220, 220, 250] };
  const SOGLIE = {
    critico: 0.8, // sotto due linee di estrusione: la parete può non uscire
    parete: 1.2, // tre perimetri da 0.4 mm (cambia con il profilo di stampa della strategia)
    membro: 1.9, // clip, alette, nervature: parti sottili che lavorano a flessione
    bossParete: 1.6, // parete minima attorno al foro di una vite autofilettante
    foroRaggio: 1.0, // fori sotto Ø2 tendono a chiudersi
    foroOrizzRaggio: 3.0, // fori orizzontali sopra Ø6 hanno il cielo a sbalzo
    sbalzoCos: Math.cos(Math.PI / 4), // 45° dalla verticale
    sbalzoMinArea: 15, // mm²: sotto è rumore (smussi, piccoli raccordi)
    braccioMaxArea: 200, // mm²: una clip o un'aletta ha facce piccole, il guscio no
    sulPiatto: 0.25, // mm: facce a questa quota toccano il piatto
    raggioRadice: 1.2, // mm: raccordo alla radice della clip (tre perimetri, come nella Diagnosi)
    dentiMin: 16, // spigoli concavi uguali in cerchio: da qui in su sono la base di denti
    raccordoPiede: 0.38, // × modulo: raggio al piede del profilo di riferimento ISO 53
  };
  // Soglie della sessione: la parete minima segue i perimetri del profilo di stampa
  let S = SOGLIE;
  function sogliePer(profilo) {
    const perimetri = profilo?.perimetri || 3;
    const ugello = profilo?.ugello || STAMPANTE.ugello;
    return { ...SOGLIE, parete: Math.max(SOGLIE.critico, Math.round(perimetri * ugello * 100) / 100) };
  }
  const ORIENTAMENTI = {
    '+Z': { up: [0, 0, 1], nome: T('come nel Part Studio (Z in alto)') },
    '-Z': { up: [0, 0, -1], nome: T('capovolto (Z in basso)') },
    '+Y': { up: [0, 1, 0], nome: T('Y in alto') },
    '-Y': { up: [0, -1, 0], nome: T('Y in basso') },
    '+X': { up: [1, 0, 0], nome: T('X in alto') },
    '-X': { up: [-1, 0, 0], nome: T('X in basso') },
  };

  /* —— Vettori —— */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);

  /* —— Mesh: triangoli in array piatti —— */
  function buildMesh(geometria) {
    const faces = []; // { id, body, tris: [indici] }
    let count = 0;
    geometria.forEach((b) => b.facce.forEach((f) => { count += f.n.length / 3; }));
    const P = new Float64Array(count * 9);
    const N = new Float64Array(count * 3);
    const F = new Int32Array(count);
    const A = new Float64Array(count);
    let t = 0;
    geometria.forEach((b) => b.facce.forEach((f) => {
      const fi = faces.length;
      const tris = [];
      for (let i = 0; i < f.n.length / 3; i++, t++) {
        for (let k = 0; k < 9; k++) P[t * 9 + k] = f.p[i * 9 + k];
        for (let k = 0; k < 3; k++) N[t * 3 + k] = f.n[i * 3 + k];
        F[t] = fi;
        const a = [P[t * 9], P[t * 9 + 1], P[t * 9 + 2]];
        A[t] = len(cross(sub([P[t * 9 + 3], P[t * 9 + 4], P[t * 9 + 5]], a), sub([P[t * 9 + 6], P[t * 9 + 7], P[t * 9 + 8]], a))) / 2;
        tris.push(t);
      }
      faces.push({ id: f.id, body: b.id, tris });
    }));
    const byId = Object.fromEntries(faces.map((f, i) => [f.id, i]));
    return { P, N, F, A, count, faces, byId };
  }

  /* —— BVH per i raggi —— */
  function buildBVH(mesh) {
    const { P, count } = mesh;
    const cent = new Float64Array(count * 3);
    for (let t = 0; t < count; t++) {
      for (let k = 0; k < 3; k++) cent[t * 3 + k] = (P[t * 9 + k] + P[t * 9 + 3 + k] + P[t * 9 + 6 + k]) / 3;
    }
    const idx = Array.from({ length: count }, (_, i) => i);
    function bounds(list) {
      const mn = [Infinity, Infinity, Infinity];
      const mx = [-Infinity, -Infinity, -Infinity];
      for (const t of list) {
        for (let v = 0; v < 3; v++) {
          for (let k = 0; k < 3; k++) {
            const x = P[t * 9 + v * 3 + k];
            if (x < mn[k]) mn[k] = x;
            if (x > mx[k]) mx[k] = x;
          }
        }
      }
      return { mn, mx };
    }
    function node(list) {
      const b = bounds(list);
      if (list.length <= 8) return { ...b, tris: list };
      const ext = sub(b.mx, b.mn);
      const axis = ext[0] > ext[1] ? (ext[0] > ext[2] ? 0 : 2) : (ext[1] > ext[2] ? 1 : 2);
      list.sort((x, y) => cent[x * 3 + axis] - cent[y * 3 + axis]);
      const mid = list.length >> 1;
      return { ...b, l: node(list.slice(0, mid)), r: node(list.slice(mid)) };
    }
    return node(idx);
  }

  function hitBox(o, invD, b, tmax) {
    let t0 = 0;
    let t1 = tmax;
    for (let k = 0; k < 3; k++) {
      let a = (b.mn[k] - o[k]) * invD[k];
      let c = (b.mx[k] - o[k]) * invD[k];
      if (a > c) [a, c] = [c, a];
      if (a > t0) t0 = a;
      if (c < t1) t1 = c;
      if (t0 > t1) return false;
    }
    return true;
  }

  // Möller–Trumbore: distanza dal punto o lungo d al triangolo t
  function hitTri(P, t, o, d) {
    const a = [P[t * 9], P[t * 9 + 1], P[t * 9 + 2]];
    const e1 = [P[t * 9 + 3] - a[0], P[t * 9 + 4] - a[1], P[t * 9 + 5] - a[2]];
    const e2 = [P[t * 9 + 6] - a[0], P[t * 9 + 7] - a[1], P[t * 9 + 8] - a[2]];
    const p = cross(d, e2);
    const det = dot(e1, p);
    if (Math.abs(det) < 1e-12) return Infinity;
    const inv = 1 / det;
    const s = sub(o, a);
    const u = dot(s, p) * inv;
    if (u < -1e-9 || u > 1 + 1e-9) return Infinity;
    const q = cross(s, e1);
    const v = dot(d, q) * inv;
    if (v < -1e-9 || u + v > 1 + 1e-9) return Infinity;
    return dot(e2, q) * inv;
  }

  function castRay(mesh, bvh, o, d, skip) {
    const invD = d.map((x) => 1 / (x || 1e-12));
    let best = Infinity;
    let bestTri = -1;
    const stack = [bvh];
    while (stack.length) {
      const n = stack.pop();
      if (!hitBox(o, invD, n, best)) continue;
      if (n.tris) {
        for (const t of n.tris) {
          if (t === skip) continue;
          const h = hitTri(mesh.P, t, o, d);
          if (h > 1e-3 && h < best) { best = h; bestTri = t; }
        }
      } else {
        stack.push(n.l, n.r);
      }
    }
    return { t: best, tri: bestTri };
  }

  /* —— Spessore: un raggio verso l'interno da ogni triangolo —— */
  function measureThickness(mesh) {
    const bvh = buildBVH(mesh);
    const { P, N, F, count } = mesh;
    const triT = new Float64Array(count).fill(Infinity);
    const triPartner = new Int32Array(count).fill(-1);
    for (let t = 0; t < count; t++) {
      if (mesh.A[t] < 1e-4) continue;
      const n = [N[t * 3], N[t * 3 + 1], N[t * 3 + 2]];
      if (len(n) < 0.5) continue;
      const c = [0, 1, 2].map((k) => (P[t * 9 + k] + P[t * 9 + 3 + k] + P[t * 9 + 6 + k]) / 3);
      const o = sub(c, n.map((x) => x * 1e-3));
      const hit = castRay(mesh, bvh, o, n.map((x) => -x), t);
      if (hit.tri < 0) continue;
      const nh = [N[hit.tri * 3], N[hit.tri * 3 + 1], N[hit.tri * 3 + 2]];
      // Conta solo le pareti vere: la faccia di uscita guarda dalla parte opposta
      if (dot(n, nh) > -0.3) continue;
      triT[t] = hit.t;
      triPartner[t] = F[hit.tri];
    }
    const faceT = mesh.faces.map((f) => {
      let min = Infinity;
      let partner = -1;
      f.tris.forEach((t) => { if (triT[t] < min) { min = triT[t]; partner = triPartner[t]; } });
      return { min, partner };
    });
    return { triT, faceT };
  }

  /* —— Utilità sui gruppi di facce —— */
  function unionFind(n) {
    const p = Array.from({ length: n }, (_, i) => i);
    const find = (x) => (p[x] === x ? x : (p[x] = find(p[x])));
    return { find, join: (a, b) => { p[find(a)] = find(b); } };
  }

  function groups(indices, links) {
    const set = new Set(indices);
    const uf = unionFind(Math.max(0, ...indices) + 1);
    links.forEach(([a, b]) => { if (set.has(a) && set.has(b)) uf.join(a, b); });
    const out = new Map();
    indices.forEach((i) => {
      const r = uf.find(i);
      if (!out.has(r)) out.set(r, []);
      out.get(r).push(i);
    });
    return [...out.values()];
  }

  function boxOf(mesh, faceIdx) {
    const mn = [Infinity, Infinity, Infinity];
    const mx = [-Infinity, -Infinity, -Infinity];
    faceIdx.forEach((fi) => mesh.faces[fi].tris.forEach((t) => {
      for (let v = 0; v < 3; v++) {
        for (let k = 0; k < 3; k++) {
          const x = mesh.P[t * 9 + v * 3 + k];
          if (x < mn[k]) mn[k] = x;
          if (x > mx[k]) mx[k] = x;
        }
      }
    }));
    return { mn, mx, c: [0, 1, 2].map((k) => (mn[k] + mx[k]) / 2), ext: sub(mx, mn) };
  }

  function areaOf(mesh, faceIdx) {
    return faceIdx.reduce((s, fi) => s + mesh.faces[fi].tris.reduce((a, t) => a + mesh.A[t], 0), 0);
  }

  const r1 = (x) => Math.round(x * 10) / 10;
  const r2 = (x) => Math.round(x * 100) / 100;

  /* —— Parti indipendenti dall'orientamento (calcolate una volta) —— */
  function prepare(dati) {
    const mesh = buildMesh(dati.geometria || []);
    const spess = measureThickness(mesh);
    const misure = dati.misure || { spigoli: [], facce: {} };
    const edges = (misure.spigoli || [])
      .map((e) => ({ ...e, f: e.facce.map((id) => mesh.byId[id]).filter((x) => x != null) }))
      .filter((e) => e.f.length);
    const links = edges.filter((e) => e.f.length === 2).map((e) => e.f);
    const partnerLinks = spess.faceT.map((ft, i) => (ft.partner >= 0 ? [i, ft.partner] : null)).filter(Boolean);
    const box = boxOf(mesh, mesh.faces.map((_, i) => i));
    return { mesh, spess, misure, edges, links, partnerLinks, box };
  }

  function edgeMid(dati, id) {
    const pts = dati.linee?.[id];
    if (!pts || pts.length < 3) return null;
    const i = Math.floor(pts.length / 6) * 3;
    return [pts[i], pts[i + 1], pts[i + 2]];
  }

  /* —— Controlli —— */
  // Facce che stanno sul contorno esterno del pezzo: spostarle cambierebbe gli ingombri
  function sulContorno(prep, fi) {
    const b = boxOf(prep.mesh, [fi]);
    return [0, 1, 2].some((k) => b.ext[k] < 0.02
      && (Math.abs(b.mn[k] - prep.box.mn[k]) < 0.02 || Math.abs(b.mx[k] - prep.box.mx[k]) < 0.02));
  }

  function checkBoss(prep) {
    const cyl = Object.entries(prep.misure.facce || {}).filter(([, f]) => f.tipo === 'CYLINDER');
    const holes = cyl.filter(([, f]) => f.cil === 'hole');
    const bosses = cyl.filter(([, f]) => f.cil === 'boss');
    const found = [];
    holes.forEach(([hid, h]) => {
      bosses.forEach(([bid, b]) => {
        if (b.r <= h.r) return;
        if (Math.abs(dot(h.asse, b.asse)) < 0.999) return;
        const d = sub(b.origine, h.origine);
        const off = len(cross(d, h.asse));
        if (off > 0.05) return;
        const parete = b.r - h.r;
        if (parete < S.bossParete) found.push({ hid, bid, parete, rh: h.r, rb: b.r });
      });
    });
    // Un problema per ogni misura di boss (es. «2 boss Ø5 con foro Ø2.5»)
    const byDim = new Map();
    found.forEach((x) => {
      const k = `${x.rb}/${x.rh}`;
      if (!byDim.has(k)) byDim.set(k, []);
      byDim.get(k).push(x);
    });
    return [...byDim.values()].map((list) => ({
      tipo: 'boss',
      facce: list.flatMap((x) => [x.hid, x.bid]),
      spigoli: [],
      // Un centro per boss: servono a dire dove si trova ciascuno (lato, in alto/in basso)
      centri: list.map((x) => boxOf(prep.mesh, [prep.mesh.byId[x.hid], prep.mesh.byId[x.bid]].filter((i) => i != null)).c),
      // Per una strategia che rinforza i boss: le facce esterne da allargare
      ritocchi: [{ facce: [...new Set(list.map((x) => x.bid))], lati: 1 }],
      dati: { quanti: list.length, diametro: r2(list[0].rb * 2), foro: r2(list[0].rh * 2), parete: r2(list[0].parete), soglia: S.bossParete },
    }));
  }

  function checkSmallHoles(prep) {
    const small = Object.entries(prep.misure.facce || {})
      .filter(([, f]) => f.tipo === 'CYLINDER' && f.cil === 'hole' && f.r < S.foroRaggio);
    if (!small.length) return [];
    return [{
      tipo: 'foro',
      facce: small.map(([id]) => id),
      spigoli: [],
      dati: { quanti: small.length, diametro: r2(Math.min(...small.map(([, f]) => f.r)) * 2), soglia: S.foroRaggio * 2 },
    }];
  }

  // Pareti sotto la soglia. Gruppi uguali (es. sei nervature) diventano un solo problema.
  function checkWalls(prep, escluse) {
    const { mesh, spess } = prep;
    const thin = mesh.faces.map((f, i) => i).filter((i) => {
      if (escluse.has(mesh.faces[i].id)) return false;
      const t = spess.faceT[i].min;
      if (!(t < S.parete)) return false;
      // Conta solo se la zona sottile non è un puntino
      const thinArea = mesh.faces[i].tris.reduce((s, tr) => s + (spess.triT[tr] < S.parete ? mesh.A[tr] : 0), 0);
      return thinArea > 1;
    });
    // Si uniscono solo facce con spessore simile: una nervatura e il labbro che tocca
    // sono due problemi diversi
    const tMin = (i) => spess.faceT[i].min;
    const simili = (a, b) => Math.abs(tMin(a) - tMin(b)) < 0.2;
    const withPartners = new Set(thin);
    thin.forEach((i) => { const p = spess.faceT[i].partner; if (p >= 0 && !escluse.has(mesh.faces[p].id) && simili(i, p)) withPartners.add(p); });
    const legami = [...prep.links, ...prep.partnerLinks].filter(([a, b]) => simili(a, b));
    const trovate = groups([...withPartners], legami).map((g) => {
      const min = Math.min(...g.map((i) => spess.faceT[i].min));
      const box = boxOf(mesh, g);
      // Per ispessire: si spostano le facce interne; se una faccia è sul contorno esterno
      // resta ferma e si sposta solo l'altra lato
      const esterne = g.filter((i) => sulContorno(prep, i));
      const mobili = g.filter((i) => !esterne.includes(i));
      return {
        min, box, area: Math.round(areaOf(mesh, g)),
        facce: g.map((i) => mesh.faces[i].id),
        // lati: su quante facce si divide l'aumento di spessore (2 = metà per parte)
        ritocco: mobili.length && mobili.length <= 12 ? { facce: mobili.map((i) => mesh.faces[i].id), lati: esterne.length || mobili.length < 2 ? 1 : 2 } : null,
      };
    });
    const uniti = [];
    trovate.forEach((x) => {
      const same = uniti.find((u) => Math.abs(u.min - x.min) < 0.06 && Math.abs(u.area - x.area) <= 0.15 * Math.max(u.area, x.area));
      if (same) {
        same.membri.push(x);
      } else {
        uniti.push({ min: x.min, area: x.area, membri: [x] });
      }
    });
    return uniti.map((u) => {
      const min = Math.min(...u.membri.map((m) => m.min));
      return {
        tipo: 'parete',
        facce: u.membri.flatMap((m) => m.facce),
        spigoli: [],
        centri: u.membri.map((m) => m.box.c),
        ritocchi: u.membri.every((m) => m.ritocco) ? u.membri.map((m) => m.ritocco) : null,
        dati: { spessore: r2(min), soglia: S.parete, critica: min < S.critico, area: u.membri.reduce((s, m) => s + m.area, 0), quanti: u.membri.length },
      };
    });
  }

  // Spigoli interni vivi ripetuti in cerchio, nella parte esterna del pezzo: la base dei
  // denti di un ingranaggio (o di alette disposte a raggiera)
  function checkDenti(prep, dati) {
    const dritti = prep.edges.filter((e) => e.conv === 'CONCAVE' && e.f.length === 2).map((e) => {
      const pts = dati.linee?.[e.id];
      if (!pts || pts.length < 6) return null;
      const a = pts.slice(0, 3);
      const b = pts.slice(-3);
      const d = sub(b, a);
      const L = len(d);
      if (L < 1) return null;
      const u = d.map((x) => x / L);
      // Rettilineo: tutti i punti stanno sulla retta da a a b
      for (let i = 3; i < pts.length - 3; i += 3) {
        if (len(cross(sub(pts.slice(i, i + 3), a), u)) > 0.05) return null;
      }
      return { e, u: u[2] < 0 || (u[2] === 0 && u[1] < 0) ? u.map((x) => -x) : u, L, mid: [0, 1, 2].map((k) => (a[k] + b[k]) / 2) };
    }).filter(Boolean);

    const famiglie = [];
    dritti.forEach((x) => {
      const fam = famiglie.find((f) => Math.abs(dot(f.u, x.u)) > 0.9999 && Math.abs(f.L - x.L) < 0.05);
      if (fam) fam.membri.push(x); else famiglie.push({ u: x.u, L: x.L, membri: [x] });
    });

    const out = [];
    famiglie.filter((f) => f.membri.length >= S.dentiMin).forEach((f) => {
      // Proietta i punti medi sul piano perpendicolare alla direzione comune
      const piano = (p) => sub(p, f.u.map((k) => k * dot(p, f.u)));
      const pts = f.membri.map((m) => piano(m.mid));
      const c = [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length);
      const r = pts.map((p) => len(sub(p, c)));
      const rm = r.reduce((s, x) => s + x, 0) / r.length;
      if (rm < 2 || r.some((x) => Math.abs(x - rm) > 0.01 * rm)) return;
      // Raggio massimo del pezzo attorno allo stesso asse
      const { P, count } = prep.mesh;
      let rmax = 0;
      for (let i = 0; i < count * 3; i++) {
        const q = piano([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
        const d = len(sub(q, c));
        if (d > rmax) rmax = d;
      }
      if (rm < 0.75 * rmax) return; // spigoli interni, non sul contorno: non sono denti
      const n = f.membri.length;
      const denti = n % 2 === 0 ? n / 2 : n;
      const modulo = (2 * rmax) / (denti + 2);
      const raggio = Math.max(0.2, Math.round(S.raccordoPiede * modulo * 10) / 10);
      const facce = [...new Set(f.membri.flatMap((m) => m.e.f.map((i) => prep.mesh.faces[i].id)))];
      // Tutta la dentatura (fianchi, teste, vani): non va misurata come parete o clip
      const zona = prep.mesh.faces.filter((fc, i) => {
        const b = boxOf(prep.mesh, [i]);
        let dmin = Infinity;
        let dmax = 0;
        fc.tris.forEach((t) => {
          for (let v = 0; v < 3; v++) {
            const q = piano([P[t * 9 + v * 3], P[t * 9 + v * 3 + 1], P[t * 9 + v * 3 + 2]]);
            const d = len(sub(q, c));
            if (d < dmin) dmin = d;
            if (d > dmax) dmax = d;
          }
        });
        return b && dmin > rm - 0.3 && dmax < rmax + 0.3;
      }).map((fc) => fc.id);
      out.push({
        zona,
        tipo: 'denti',
        facce,
        spigoli: f.membri.map((m) => m.e.id),
        centri: [f.membri[0].mid],
        dati: { quanti: n, denti, modulo: r2(modulo), raggio, lunghezza: r1(f.L), diametro: r1(2 * rmax) },
      });
    });
    return out;
  }

  // Clip e alette con la radice a spigolo vivo; gli altri spigoli interni vanno in un riepilogo
  function checkRoots(prep, dati, escluse, giaContati) {
    const { mesh, spess, edges } = prep;
    // Un braccio (clip, aletta) ha facce piccole: il cielo del guscio, anche se sottile in un punto, no
    const piccola = (i) => areaOf(mesh, [i]) < S.braccioMaxArea;
    const piana = (id) => prep.misure.facce?.[id]?.tipo !== 'CYLINDER';
    const member = mesh.faces.map((f, i) => i).filter((i) => !escluse.has(mesh.faces[i].id)
      && spess.faceT[i].min >= S.parete && spess.faceT[i].min < S.membro
      && piccola(i) && piana(mesh.faces[i].id));
    const memberSet = new Set(member);
    const found = [];
    const altri = [];
    groups(member, [...prep.links, ...prep.partnerLinks]).forEach((g) => {
      const gs = new Set(g);
      // Una radice è uno spigolo rettilineo tra il braccio e il corpo (non il bordo di un foro)
      const roots = edges.filter((e) => e.conv === 'CONCAVE' && e.f.length === 2 && !giaContati.has(e.id)
        && ((gs.has(e.f[0]) && !memberSet.has(e.f[1])) || (gs.has(e.f[1]) && !memberSet.has(e.f[0])))
        && e.f.every((i) => piana(mesh.faces[i].id)));
      if (!roots.length) return;
      const box = boxOf(mesh, g);
      const axis = box.ext.indexOf(Math.max(...box.ext));
      const L = box.ext[axis];
      const thick = Math.min(...g.map((i) => spess.faceT[i].min));
      const mids = roots.map((e) => edgeMid(dati, e.id)).filter(Boolean);
      const near = (end) => mids.every((m) => Math.abs(m[axis] - end) < 0.3 * L);
      const cantilever = L >= 3 * thick && mids.length && (near(box.mn[axis]) || near(box.mx[axis]));
      if (cantilever) {
        found.push({
          tipo: 'radice',
          facce: g.map((i) => mesh.faces[i].id),
          spigoli: roots.map((e) => e.id),
          centro: box.c,
          dati: { spessore: r2(thick), lunghezza: r1(L), raggio: S.raggioRadice },
        });
      } else {
        altri.push(...roots.map((e) => e.id));
      }
    });
    // Più clip uguali diventano un solo problema
    const merged = [];
    found.forEach((x) => {
      const same = merged.find((m) => Math.abs(m.dati.spessore - x.dati.spessore) < 0.05 && Math.abs(m.dati.lunghezza - x.dati.lunghezza) < 0.5);
      if (same) {
        same.facce.push(...x.facce);
        same.spigoli.push(...x.spigoli);
        same.dati.quanti++;
        same.centri.push(x.centro);
      } else {
        merged.push({ ...x, dati: { ...x.dati, quanti: 1 }, centri: [x.centro] });
      }
    });
    const out = merged;
    if (altri.length) {
      out.push({ tipo: 'spigoli', facce: [], spigoli: altri, dati: { quanti: altri.length } });
    }
    return out;
  }

  // Facce rivolte verso il basso oltre 45°, staccate dal piatto. Zone vicine con la stessa
  // inclinazione (es. un labbro interrotto dalle nervature) diventano un solo problema.
  function checkOverhangs(prep, up) {
    const { mesh, box } = prep;
    const { P, N, A, F, count } = mesh;
    let zmin = Infinity;
    for (let i = 0; i < count * 3; i++) {
      const z = P[i * 3] * up[0] + P[i * 3 + 1] * up[1] + P[i * 3 + 2] * up[2];
      if (z < zmin) zmin = z;
    }
    const perFace = new Map(); // faccia → { area, nz pesato }
    let total = 0;
    for (let t = 0; t < count; t++) {
      const nz = N[t * 3] * up[0] + N[t * 3 + 1] * up[1] + N[t * 3 + 2] * up[2];
      if (nz > -S.sbalzoCos) continue;
      let low = Infinity;
      for (let v = 0; v < 3; v++) {
        const z = P[t * 9 + v * 3] * up[0] + P[t * 9 + v * 3 + 1] * up[1] + P[t * 9 + v * 3 + 2] * up[2];
        if (z < low) low = z;
      }
      if (low - zmin < S.sulPiatto) continue;
      const x = perFace.get(F[t]) || { area: 0, nz: 0 };
      x.area += A[t];
      x.nz += nz * A[t];
      perFace.set(F[t], x);
      total += A[t];
    }
    const diag = len(box.ext);
    const zone = [];
    groups([...perFace.keys()], prep.links).forEach((g) => {
      const area = g.reduce((s, fi) => s + perFace.get(fi).area, 0);
      const nz = g.reduce((s, fi) => s + perFace.get(fi).nz, 0) / (area || 1);
      const c = boxOf(mesh, g).c;
      const quota = dot(c, up);
      const vicina = zone.find((z) => Math.abs(z.nz - nz) < 0.05 && Math.abs(z.quota - quota) < 1 && len(sub(z.c, c)) < 0.35 * diag);
      if (vicina) {
        vicina.g.push(...g);
        vicina.nz = (vicina.nz * vicina.area + nz * area) / (vicina.area + area);
        vicina.area += area;
      } else {
        zone.push({ g: [...g], area, nz, c, quota });
      }
    });
    const issues = zone.filter((x) => x.area >= S.sbalzoMinArea).sort((a, b) => b.area - a.area).map((x) => ({
      tipo: 'sbalzo',
      facce: x.g.map((i) => mesh.faces[i].id),
      spigoli: [],
      centro: boxOf(mesh, x.g).c,
      // Inclinazione della faccia dalla verticale: 90° = soffitto, 45° = limite senza supporti
      dati: { area: Math.round(x.area), angolo: Math.round(90 - (Math.acos(Math.min(1, -x.nz)) * 180) / Math.PI) },
    }));
    return { total: Math.round(total), issues };
  }

  function checkSize(prep, up) {
    const e = prep.box.ext;
    const axis = up.findIndex((x) => x !== 0);
    const h = e[axis];
    const base = e.filter((_, i) => i !== axis).sort((a, b) => b - a);
    const bed = [...STAMPANTE.piatto.slice(0, 2)].sort((a, b) => b - a);
    if (h <= STAMPANTE.piatto[2] && base[0] <= bed[0] && base[1] <= bed[1]) return [];
    return [{ tipo: 'ingombro', facce: [], spigoli: [], dati: { base: base.map(r1), altezza: r1(h), piatto: STAMPANTE.piatto } }];
  }

  function checkHorizontalHoles(prep, up) {
    const list = Object.entries(prep.misure.facce || {}).filter(([, f]) => f.tipo === 'CYLINDER' && f.cil === 'hole'
      && f.r > S.foroOrizzRaggio && Math.abs(dot(f.asse, up)) < 0.2);
    if (!list.length) return [];
    return [{ tipo: 'foroOrizzontale', facce: list.map(([id]) => id), spigoli: [], dati: { quanti: list.length, diametro: r2(Math.max(...list.map(([, f]) => f.r)) * 2) } }];
  }

  function checkOnshape(dati) {
    return (dati.feature || []).filter((f) => !f.soppressa && (f.stato === 'ERROR' || f.stato === 'WARNING'))
      .map((f) => ({ tipo: 'onshape', facce: [], spigoli: [], dati: { nome: f.nome, feature: f.tipo, stato: f.stato } }));
  }

  /* —— Gravità: dipende dai fatti, dalle priorità e dall'uso previsto —— */
  // priorità 0–100: resistenza, velocita (stampa e montaggio), estetica
  // uso: carico | montaggio | estetico | altro
  function severity(issue, pri, uso) {
    const d = issue.dati;
    const R = pri.resistenza ?? 80;
    const V = pri.velocita ?? 60;
    const E = pri.estetica ?? 20;
    const carico = uso === 'carico';
    const estetico = uso === 'estetico';
    switch (issue.tipo) {
      case 'onshape': return d.stato === 'ERROR' ? 'high' : 'mid';
      case 'ingombro': return 'high';
      case 'parete': return d.critica ? 'high' : (R >= 50 && !estetico ? 'mid' : 'low');
      case 'denti': return carico && R >= 50 ? 'high' : R >= 50 ? 'mid' : 'low';
      case 'radice': return R >= 60 && !estetico ? 'high' : 'mid';
      case 'boss': return d.parete < S.parete && R >= 60 ? 'high' : 'mid';
      case 'foro': return uso === 'montaggio' || V >= 70 ? 'mid' : 'low';
      case 'sbalzo': return d.area > 400 || E >= 60 || estetico ? 'mid' : 'low';
      case 'foroOrizzontale': return 'low';
      default: return 'low';
    }
  }
  const SEV_ORDER = { high: 0, mid: 1, low: 2 };

  function locate(prep, c) {
    if (!c) return null;
    const { mn, mx } = prep.box;
    const word = (k, neg, pos) => {
      const t = (c[k] - mn[k]) / ((mx[k] - mn[k]) || 1);
      return t < 0.33 ? neg : t > 0.67 ? pos : null;
    };
    const parts = [word(0, T('lato X−'), T('lato X+')), word(1, T('lato Y−'), T('lato Y+')), word(2, T('in basso'), T('in alto'))].filter(Boolean);
    return parts.length ? parts.join(', ') : T('al centro');
  }

  /* —— Analisi completa —— */
  const cache = new WeakMap();

  function analizza(dati, { priorita = { resistenza: 80, velocita: 60, estetica: 20 }, uso = 'carico', profilo = null, orientamento = 'auto' } = {}) {
    if (!cache.has(dati)) cache.set(dati, prepare(dati));
    const prep = cache.get(dati);
    S = sogliePer(profilo);
    if (!prep.mesh.count) return { vuoto: true, problemi: checkOnshape(dati).map((p) => ({ ...p, id: `onshape:${p.dati.nome}`, sev: severity(p, priorita, uso), dove: [] })), orientamenti: {}, orientamento: null, soglie: S };

    // Sbalzi per ogni orientamento: «auto» sceglie quello con meno area da sostenere
    const orientamenti = {};
    Object.entries(ORIENTAMENTI).forEach(([k, o]) => { orientamenti[k] = { ...o, ...checkOverhangs(prep, o.up) }; });
    const best = Object.keys(orientamenti).reduce((a, b) => (orientamenti[b].total < orientamenti[a].total - 1 ? b : a), '+Z');
    const orient = orientamento === 'auto' || !orientamenti[orientamento] ? best : orientamento;
    const up = ORIENTAMENTI[orient].up;

    const denti = checkDenti(prep, dati);
    const boss = checkBoss(prep);
    const escluse = new Set([...boss.flatMap((b) => b.facce), ...denti.flatMap((d) => [...d.facce, ...d.zona])]);
    const pareti = checkWalls(prep, escluse);
    pareti.forEach((p) => p.facce.forEach((id) => escluse.add(id)));
    const giaContati = new Set(denti.flatMap((d) => d.spigoli));

    const problemi = [
      ...checkOnshape(dati),
      ...checkSize(prep, up),
      ...denti,
      ...pareti,
      ...checkRoots(prep, dati, escluse, giaContati),
      ...boss,
      ...checkSmallHoles(prep),
      ...checkHorizontalHoles(prep, up),
      ...orientamenti[orient].issues,
    ].map((p) => {
      const centri = p.centri || (p.centro ? [p.centro] : []);
      const { zona, ...resto } = p;
      return {
        ...resto,
        id: `${p.tipo}:${p.facce[0] || p.spigoli[0] || p.dati.nome || p.tipo}`,
        sev: severity(p, priorita, uso),
        dove: centri.map((c) => locate(prep, c)).filter(Boolean),
        // Punto dove mettere il numero sulla mappa
        pin: p.tipo === 'denti' ? centri[0] : centri.length ? centri[0] : (p.facce.length ? boxOf(prep.mesh, p.facce.map((id) => prep.mesh.byId[id]).filter((i) => i != null)).c : null),
      };
    }).sort((a, b) => SEV_ORDER[a.sev] - SEV_ORDER[b.sev]);

    const spessori = prep.spess.faceT.map((f) => f.min).filter(Number.isFinite);
    return {
      problemi,
      orientamento: orient,
      consigliato: best,
      orientamenti: Object.fromEntries(Object.entries(orientamenti).map(([k, o]) => [k, { nome: o.nome, sbalzi_mm2: o.total }])),
      spessore_minimo: spessori.length ? r2(Math.min(...spessori)) : null,
      ingombro: prep.box.ext.map(r1),
      stampante: STAMPANTE,
      soglie: S,
    };
  }

  // Spessore misurato di una faccia (per verificare una modifica e per la mappa degli spessori)
  function spessoreFaccia(dati, faceId) {
    const prep = cache.get(dati) || (dati?.geometria ? (cache.set(dati, prepare(dati)), cache.get(dati)) : null);
    const i = prep?.mesh.byId[faceId];
    return i == null ? null : prep.spess.faceT[i].min;
  }

  // Spessore di ogni faccia, per la mappa del Confronto
  function spessori(dati) {
    if (!dati?.geometria?.length) return {};
    if (!cache.has(dati)) cache.set(dati, prepare(dati));
    const prep = cache.get(dati);
    return Object.fromEntries(prep.mesh.faces.map((f, i) => [f.id, prep.spess.faceT[i].min]));
  }

  // Gravità di un problema già misurato (serve per il pezzo d'esempio)
  function gravita(issue, priorita, uso, profilo) {
    S = sogliePer(profilo);
    return severity(issue, priorita, uso);
  }

  const api = { analizza, gravita, spessoreFaccia, spessori, prepare, sogliePer, STAMPANTE, SOGLIE, ORIENTAMENTI };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Analisi = api;
})(typeof window !== 'undefined' ? window : globalThis);
