// CoForma · esportazione della geometria letta da Onshape (la stessa della mappa):
// - STL binario in millimetri, Z in alto, per lo slicer;
// - GLB (glTF 2.0) in metri, Y in alto, per vederlo in AR/XR a grandezza vera.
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
      nodes: [{ mesh: 0, name: 'Pezzo' }],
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

  const api = { stl, glb, triangoli };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Esporta = api;
})(typeof window !== 'undefined' ? window : globalThis);
