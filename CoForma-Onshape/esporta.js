// CoForma · esportazione della geometria letta da Onshape (la stessa della mappa):
// - STL binario in millimetri, Z in alto, per lo slicer;
// - GLB (glTF 2.0) in metri, Y in alto, per vederlo in AR/XR a grandezza vera.
// - PDF (A4) per il report delle decisioni, scritto qui senza librerie esterne.
// Lavora solo su dati già letti: non chiede nulla a Onshape e non scrive sul modello.

(function (root) {
  // Triangoli del pezzo con la normale verso l'esterno (stesso verso di quella di Onshape)
  function triangoli(dati) {
    const out = [];
    (dati?.geometria || []).forEach((b) => b.facce.forEach((f) => {
      for (let t = 0; t * 9 + 8 < f.p.length; t++) {
        const p = f.p.slice(t * 9, t * 9 + 9);
        const a = [p[0], p[1], p[2]];
        let b2 = [p[3], p[4], p[5]];
        let c = [p[6], p[7], p[8]];
        const u = [b2[0] - a[0], b2[1] - a[1], b2[2] - a[2]];
        const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const l = Math.hypot(...n);
        if (l < 1e-12) continue; // triangolo degenere
        n = n.map((x) => x / l);
        const nf = f.n ? [f.n[t * 3], f.n[t * 3 + 1], f.n[t * 3 + 2]] : null;
        if (nf && nf.every(Number.isFinite) && n[0] * nf[0] + n[1] * nf[1] + n[2] * nf[2] < 0) {
          [b2, c] = [c, b2];
          n = n.map((x) => -x);
        }
        out.push({ n, v: [a, b2, c] });
      }
    }));
    return out;
  }

  function stl(dati, nome = 'CoForma') {
    const tri = triangoli(dati);
    const buf = new ArrayBuffer(84 + tri.length * 50);
    const dv = new DataView(buf);
    const testa = `CoForma STL · ${nome}`.slice(0, 79);
    for (let i = 0; i < testa.length; i++) dv.setUint8(i, testa.charCodeAt(i) & 0x7f);
    dv.setUint32(80, tri.length, true);
    let o = 84;
    tri.forEach(({ n, v }) => {
      [n, ...v].forEach((xyz) => xyz.forEach((x) => { dv.setFloat32(o, x, true); o += 4; }));
      dv.setUint16(o, 0, true); o += 2;
    });
    return { buffer: buf, triangoli: tri.length };
  }

  // Onshape: Z in alto, mm. glTF: Y in alto, metri.
  const aGltf = ([x, y, z]) => [x / 1000, z / 1000, -y / 1000];

  function glb(dati) {
    const tri = triangoli(dati);
    const count = tri.length * 3;
    const pos = new Float32Array(count * 3);
    const nor = new Float32Array(count * 3);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    // Il pezzo appoggia sul piano (y = 0) ed è centrato: così in AR compare sul tavolo
    let k = 0;
    tri.forEach(({ n, v }) => v.forEach((p) => {
      const q = aGltf(p);
      const m = aGltf(n).map((x) => x * 1000);
      pos.set(q, k * 3); nor.set(m, k * 3);
      q.forEach((x, i) => { min[i] = Math.min(min[i], x); max[i] = Math.max(max[i], x); });
      k++;
    }));
    const centro = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
    for (let i = 0; i < count; i++) for (let j = 0; j < 3; j++) pos[i * 3 + j] -= centro[j];
    const mn = min.map((x, j) => x - centro[j]);
    const mx = max.map((x, j) => x - centro[j]);

    const bin = new Uint8Array(pos.byteLength + nor.byteLength);
    bin.set(new Uint8Array(pos.buffer), 0);
    bin.set(new Uint8Array(nor.buffer), pos.byteLength);
    const json = {
      asset: { version: '2.0', generator: 'CoForma' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0, name: T('Pezzo') }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, material: 0 }] }],
      materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.03, 0.5, 0.56, 1], metallicFactor: 0, roughnessFactor: 0.6 }, doubleSided: true }],
      buffers: [{ byteLength: bin.byteLength }],
      bufferViews: [
        { buffer: 0, byteOffset: 0, byteLength: pos.byteLength, target: 34962 },
        { buffer: 0, byteOffset: pos.byteLength, byteLength: nor.byteLength, target: 34962 },
      ],
      accessors: [
        { bufferView: 0, componentType: 5126, count, type: 'VEC3', min: mn, max: mx },
        { bufferView: 1, componentType: 5126, count, type: 'VEC3' },
      ],
    };
    const testo = new TextEncoder().encode(JSON.stringify(json));
    const pad = (x) => (4 - (x % 4)) % 4;
    const jLen = testo.length + pad(testo.length);
    const bLen = bin.length + pad(bin.length);
    const out = new ArrayBuffer(12 + 8 + jLen + 8 + bLen);
    const dv = new DataView(out);
    const u8 = new Uint8Array(out);
    dv.setUint32(0, 0x46546c67, true); // «glTF»
    dv.setUint32(4, 2, true);
    dv.setUint32(8, out.byteLength, true);
    dv.setUint32(12, jLen, true);
    dv.setUint32(16, 0x4e4f534a, true); // JSON
    u8.set(testo, 20);
    u8.fill(0x20, 20 + testo.length, 20 + jLen);
    dv.setUint32(20 + jLen, bLen, true);
    dv.setUint32(24 + jLen, 0x004e4942, true); // BIN
    u8.set(bin, 28 + jLen);
    return { buffer: out, triangoli: tri.length };
  }

  /* —— PDF: testo Helvetica, impaginato a mano —— */
  // Larghezze dei caratteri ASCII 32–126 (metriche standard Adobe, millesimi di corpo)
  const LARG = {
    F1: '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'.split(' ').map(Number),
    F2: '278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584'.split(' ').map(Number),
  };
  const LARG_EXTRA = { '·': 278, '°': 400, '±': 584, '×': 584, 'Ø': 778, '²': 333, '³': 333, '–': 556, '—': 1000, '…': 1000, '’': 278, 'ì': 278, 'í': 278 };
  const WIN = { '€': 0x80, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97 };
  const SIMBOLI = { '→': [0xae, 987], '≥': [0xb3, 549], '≤': [0xa3, 549] }; // dal font Symbol
  const pulisci = (t) => [...String(t ?? '').replace(/[−‑]/g, '-').replace(/[✓✔]\s?/g, '').replace(/\s+/g, ' ')]
    .map((c) => {
      if (SIMBOLI[c] || WIN[c] || (c >= ' ' && c <= '~') || (c >= '\u00a1' && c <= '\u00ff')) return c;
      const base = c.normalize('NFD')[0];
      return base >= ' ' && base <= '~' ? base : '?';
    }).join('');
  function largoChar(c, font) {
    if (SIMBOLI[c]) return SIMBOLI[c][1];
    if (LARG_EXTRA[c]) return LARG_EXTRA[c];
    const k = c.normalize('NFD').charCodeAt(0);
    return LARG[font][k - 32] ?? 556;
  }
  const largo = (t, font, corpo) => ([...t].reduce((s, c) => s + largoChar(c, font), 0) * corpo) / 1000;

  function aCapo(testo, font, corpo, max) {
    const righe = [];
    let riga = '';
    pulisci(testo).split(' ').forEach((parola) => {
      let p = parola;
      const prova = riga ? `${riga} ${p}` : p;
      if (largo(prova, font, corpo) <= max) { riga = prova; return; }
      if (riga) righe.push(riga);
      while (largo(p, font, corpo) > max) { // parola più lunga della riga (nomi di file, link)
        let n = p.length - 1;
        while (n > 1 && largo(p.slice(0, n), font, corpo) > max) n--;
        righe.push(p.slice(0, n));
        p = p.slice(n);
      }
      riga = p;
    });
    if (riga) righe.push(riga);
    return righe.length ? righe : [''];
  }

  // Una riga di testo; i simboli (→ ≥ ≤) passano per il font Symbol
  function scrivi(testo, x, y, font, corpo, colore) {
    const pezzi = [];
    [...testo].forEach((c) => {
      const f = SIMBOLI[c] ? 'F3' : font;
      const cod = SIMBOLI[c] ? SIMBOLI[c][0] : WIN[c] || c.charCodeAt(0);
      const hex = cod.toString(16).padStart(2, '0');
      const ultimo = pezzi[pezzi.length - 1];
      if (ultimo?.f === f) ultimo.h += hex; else pezzi.push({ f, h: hex });
    });
    return `BT ${colore} rg ${x.toFixed(2)} ${y.toFixed(2)} Td ${pezzi.map((p) => `/${p.f} ${corpo} Tf <${p.h}> Tj`).join(' ')} ET`;
  }

  // sezioni: [{ titolo, coppie: [[nome, valore]] }] oppure [{ titolo, voci: [testo], vuoto }]
  // logo: { jpeg: Uint8Array, lato } facoltativo
  function pdf({ titolo, sottotitolo, motto, sezioni, piede, logo = null }) {
    const W = 595.28; const H = 841.89; const M = 48; const LARGO = W - 2 * M;
    const NAVY = '0.043 0.106 0.2'; const TEAL = '0.024 0.388 0.439'; const TESTO = '0.169 0.184 0.212'; const GRIGIO = '0.373 0.42 0.486';
    const pagine = [];
    let op; let y;
    const nuova = () => { op = []; pagine.push(op); y = H - M; };
    const spazio = (serve) => { if (y - serve < M + 24) nuova(); };

    nuova();
    op.push(`${NAVY} rg 0 ${(H - 74).toFixed(2)} ${W} 74 re f`);
    if (logo) op.push(`q 34 0 0 34 ${M} ${(H - 54).toFixed(2)} cm /Logo Do Q`);
    const xt = M + (logo ? 46 : 0);
    op.push(scrivi('CoForma', xt, H - 36, 'F2', 16, '1 1 1'), scrivi(pulisci(motto), xt, H - 51, 'F1', 9, '0.72 0.776 0.855'));
    y = H - 108;
    aCapo(titolo, 'F2', 18, LARGO).forEach((r) => { op.push(scrivi(r, M, y, 'F2', 18, NAVY)); y -= 23; });
    op.push(scrivi(pulisci(sottotitolo), M, y, 'F1', 10, GRIGIO));
    y -= 14;

    sezioni.forEach((s) => {
      spazio(62); // il titolo non resta mai solo in fondo alla pagina
      y -= 18;
      op.push(scrivi(pulisci(s.titolo), M, y, 'F2', 12, TEAL), `0.86 0.89 0.92 RG 0.7 w ${M} ${(y - 6).toFixed(2)} m ${W - M} ${(y - 6).toFixed(2)} l S`);
      y -= 22;
      (s.coppie || []).forEach(([k, v]) => {
        const righe = aCapo(v, 'F1', 10, LARGO - 120);
        righe.forEach((r, i) => {
          spazio(15);
          if (!i) op.push(scrivi(pulisci(k), M, y, 'F1', 10, GRIGIO));
          op.push(scrivi(r, M + 120, y, 'F1', 10, TESTO));
          y -= 15;
        });
      });
      (s.voci || []).forEach((v) => {
        aCapo(v, 'F1', 10, LARGO - 14).forEach((r, i) => {
          spazio(14);
          if (!i) op.push(scrivi('•', M, y, 'F1', 10, TEAL));
          op.push(scrivi(r, M + 14, y, 'F1', 10, TESTO));
          y -= 14;
        });
        y -= 2;
      });
      if (!s.coppie?.length && !s.voci?.length) { op.push(scrivi(pulisci(s.vuoto || T('Niente da segnalare.')), M, y, 'F1', 10, GRIGIO)); y -= 14; }
    });

    pagine.forEach((p, i) => {
      const n = `${i + 1} / ${pagine.length}`;
      p.push(scrivi(pulisci(piede), M, 30, 'F1', 8, GRIGIO), scrivi(n, W - M - largo(n, 'F1', 8), 30, 'F1', 8, GRIGIO));
    });

    // Oggetti del file: 1 catalogo, 2 pagine, 3–5 font, 6 info, 7 logo, poi pagina + contenuto
    const enc = (t) => Uint8Array.from(t, (c) => c.charCodeAt(0) & 0xff);
    const hex16 = (t) => `<feff${[...pulisci(t)].map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('')}>`;
    const base = logo ? 8 : 7;
    const oggetti = [
      `<< /Type /Catalog /Pages 2 0 R /Lang (${Lingua.locale}) >>`,
      `<< /Type /Pages /Count ${pagine.length} /Kids [${pagine.map((_, i) => `${base + i * 2} 0 R`).join(' ')}] >>`,
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Symbol >>',
      `<< /Title ${hex16(T`${titolo} · report CoForma`)} /Creator (CoForma) >>`,
    ].map((t) => [enc(t)]);
    if (logo) oggetti.push([enc(`<< /Type /XObject /Subtype /Image /Width ${logo.lato} /Height ${logo.lato} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${logo.jpeg.length} >>\nstream\n`), logo.jpeg, enc('\nendstream')]);
    pagine.forEach((p, i) => {
      const flusso = enc(p.join('\n'));
      oggetti.push([enc(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >>${logo ? ' /XObject << /Logo 7 0 R >>' : ''} >> /Contents ${base + i * 2 + 1} 0 R >>`)]);
      oggetti.push([enc(`<< /Length ${flusso.length} >>\nstream\n`), flusso, enc('\nendstream')]);
    });
    const parti = [enc('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')];
    let pos = parti[0].length;
    const inizio = [];
    oggetti.forEach((o, i) => {
      inizio.push(pos);
      [enc(`${i + 1} 0 obj\n`), ...o, enc('\nendobj\n')].forEach((b) => { parti.push(b); pos += b.length; });
    });
    parti.push(enc(`xref\n0 ${oggetti.length + 1}\n0000000000 65535 f \n${inizio.map((x) => `${String(x).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${oggetti.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${pos}\n%%EOF\n`));
    const out = new Uint8Array(parti.reduce((n, b) => n + b.length, 0));
    let o = 0;
    parti.forEach((b) => { out.set(b, o); o += b.length; });
    return { buffer: out.buffer, pagine: pagine.length };
  }

  const api = { stl, glb, triangoli, pdf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Esporta = api;
})(typeof window !== 'undefined' ? window : globalThis);
