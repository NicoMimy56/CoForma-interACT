// CoForma · mappa del pezzo. Disegna il modello letto da Onshape e:
// - nell'Analisi colora facce e spigoli dei punti e mette il loro numero sopra il pezzo;
// - nel Confronto colora ogni faccia per spessore;
// - in «Scala 1:1» mostra il pezzo a grandezza vera sullo schermo (vista dall'alto).
// Solo lettura: non scrive nulla sul modello di Onshape.
// Usa vendor/three.module.min.js (three.js r160, MIT).

import * as THREE from './vendor/three.module.min.js';

const COLORE = { high: 0xd64545, mid: 0xe39a2d, low: 0xc9b23a, none: 0xc9d1db };
const GRIGIO = new THREE.Color(0xc9d1db);
const ORDINE = { high: 3, mid: 2, low: 1 };

// Onshape usa Z in alto; three.js usa Y in alto
const aTre = (x, y, z) => [x, z, -y];

export function crea(host, onPick = () => {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const pins = document.createElement('div');
  pins.className = 'pins';
  const righello = document.createElement('div');
  righello.className = 'righello';
  righello.hidden = true;
  host.replaceChildren(renderer.domElement, pins, righello);

  const scena = new THREE.Scene();
  const prospettica = new THREE.PerspectiveCamera(28, 1, 0.1, 100000);
  const orto = new THREE.OrthographicCamera(-1, 1, 1, -1, -100000, 100000);
  scena.add(new THREE.HemisphereLight(0xffffff, 0x6b7a8f, 1.8));
  const luce = new THREE.DirectionalLight(0xffffff, 1.1);
  luce.position.set(1, 2, 2);
  scena.add(luce);

  const vista = { theta: 0.8, phi: 1.0, zoom: 1, centro: new THREE.Vector3(), raggio: 1, pxMm: null };
  const stato = { dati: null, avvisi: [], attivo: null, mesh: null, linee: null, triFaccia: null, modo: 'punti' };
  const camera = () => (vista.pxMm ? orto : prospettica);

  function orbita() {
    const cam = camera();
    const d = vista.pxMm ? vista.raggio * 4 : (vista.raggio * 2.9) / vista.zoom;
    const { theta, phi } = vista;
    cam.position.set(
      vista.centro.x + d * Math.sin(phi) * Math.cos(theta),
      vista.centro.y + d * Math.cos(phi),
      vista.centro.z + d * Math.sin(phi) * Math.sin(theta),
    );
    cam.lookAt(vista.centro);
  }

  // Numeri dei punti: proiettati dal 3D al riquadro a ogni disegno
  function posaPin() {
    const w = host.clientWidth;
    const h = host.clientHeight;
    const cam = camera();
    const v = new THREE.Vector3();
    [...pins.children].forEach((b) => {
      const p = b._p;
      if (!p) return;
      v.set(...aTre(p[0], p[1], p[2])).project(cam);
      const fuori = v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05;
      b.hidden = fuori;
      b.style.left = `${((v.x + 1) / 2) * w}px`;
      b.style.top = `${((1 - v.y) / 2) * h}px`;
    });
  }

  function disegna() {
    orbita();
    renderer.render(scena, camera());
    posaPin();
  }

  function dimensiona() {
    const w = host.clientWidth || 300;
    const h = host.clientHeight || 240;
    renderer.setSize(w, h);
    prospettica.aspect = w / h;
    prospettica.updateProjectionMatrix();
    if (vista.pxMm) {
      // 1 mm sullo schermo = pxMm pixel CSS
      const mw = w / vista.pxMm / 2;
      const mh = h / vista.pxMm / 2;
      Object.assign(orto, { left: -mw, right: mw, top: mh, bottom: -mh });
      orto.updateProjectionMatrix();
      righello.innerHTML = '';
      const barra = document.createElement('i');
      barra.style.width = `${10 * vista.pxMm}px`;
      const testo = document.createElement('span');
      testo.textContent = '10 mm';
      righello.append(testo, barra);
    }
    disegna();
  }
  new ResizeObserver(dimensiona).observe(host);

  function gravitaPerFaccia(avvisi) {
    const m = new Map();
    avvisi.forEach((a) => (a.facce || []).forEach((id) => {
      const prec = m.get(id);
      if (!prec || ORDINE[a.sev] > ORDINE[prec.sev]) m.set(id, a);
    }));
    return m;
  }

  function costruisci(dati) {
    const facce = dati.geometria.flatMap((b) => b.facce);
    const vertici = facce.reduce((s, f) => s + f.p.length / 3, 0);
    const pos = new Float32Array(vertici * 3);
    const triFaccia = [];
    let v = 0;
    facce.forEach((f) => {
      for (let i = 0; i < f.p.length; i += 3) {
        const [x, y, z] = aTre(f.p[i], f.p[i + 1], f.p[i + 2]);
        pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z;
        v++;
        if (v % 3 === 0) triFaccia.push(f.id);
      }
    });
    const box = new THREE.Box3().setFromArray(pos);
    box.getCenter(vista.centro);
    vista.centroPezzo = vista.centro.clone();
    vista.zoom = 1;
    vista.raggio = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 1);
    return { pos, triFaccia };
  }

  function prepara(dati) {
    if (stato.dati === dati) return true;
    if (!dati?.geometria?.length) { svuota(); return false; }
    stato.dati = dati;
    const { pos, triFaccia } = costruisci(dati);
    stato.base = pos;
    stato.triFaccia = triFaccia;
    return true;
  }

  function metti(colori) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(stato.base, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colori, 3));
    geo.computeVertexNormals();
    if (stato.mesh) { scena.remove(stato.mesh); stato.mesh.geometry.dispose(); }
    stato.mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    scena.add(stato.mesh);
  }

  function coloraTri(fn) {
    const colori = new Float32Array(stato.base.length);
    const c = new THREE.Color();
    stato.triFaccia.forEach((faccia, t) => {
      fn(faccia, c);
      for (let k = 0; k < 3; k++) {
        colori[(t * 3 + k) * 3] = c.r; colori[(t * 3 + k) * 3 + 1] = c.g; colori[(t * 3 + k) * 3 + 2] = c.b;
      }
    });
    return colori;
  }

  function togliLinee() {
    if (stato.linee) { scena.remove(stato.linee); stato.linee.geometry.dispose(); stato.linee = null; }
  }

  // Analisi: avvisi = [{ id, sev, facce, spigoli, pin, numero }]
  function mostra(dati, avvisi = [], attivoId = null) {
    if (!prepara(dati)) return;
    stato.modo = 'punti';
    stato.avvisi = avvisi;
    stato.attivo = attivoId;
    const gravita = gravitaPerFaccia(avvisi);
    const attivo = avvisi.find((a) => a.id === attivoId);
    metti(coloraTri((faccia, c) => {
      const a = gravita.get(faccia);
      c.set(a ? COLORE[a.sev] : COLORE.none);
      if (attivo && !(attivo.facce || []).includes(faccia)) c.lerp(GRIGIO, a ? 0.6 : 0);
    }));

    const posL = [];
    const colL = [];
    avvisi.forEach((a) => (a.spigoli || []).forEach((id) => {
      const pts = dati.linee?.[id];
      if (!pts) return;
      const col = new THREE.Color(COLORE[a.sev]);
      if (attivo && attivo !== a) col.lerp(GRIGIO, 0.6);
      for (let i = 0; i + 5 < pts.length; i += 3) {
        posL.push(...aTre(pts[i], pts[i + 1], pts[i + 2]), ...aTre(pts[i + 3], pts[i + 4], pts[i + 5]));
        colL.push(col.r, col.g, col.b, col.r, col.g, col.b);
      }
    }));
    togliLinee();
    if (posL.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(posL), 3));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colL), 3));
      stato.linee = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true }));
      scena.add(stato.linee);
    }

    pins.replaceChildren();
    avvisi.filter((a) => a.pin && a.numero != null).forEach((a) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `pin ${a.sev}${a.id === attivoId ? ' is-on' : attivo ? ' is-dim' : ''}`;
      b.textContent = String(a.numero);
      b.setAttribute('aria-label', T`Punto ${a.numero}`);
      b._p = a.pin;
      b.addEventListener('click', () => onPick(a.id));
      pins.append(b);
    });
    disegna();
  }

  // Confronto: spessore di ogni faccia; rosso sotto il minimo, ambra sotto la soglia
  function spessori(dati, perFaccia, { critico = 0.8, soglia = 1.2 } = {}) {
    if (!prepara(dati)) return;
    stato.modo = 'spessori';
    pins.replaceChildren();
    togliLinee();
    const alto = soglia * 2; // da qui in su il colore resta il teal pieno
    const teal = new THREE.Color(0x08808f);
    const chiaro = new THREE.Color(0xbfe6eb);
    metti(coloraTri((faccia, c) => {
      const t = perFaccia[faccia];
      if (!Number.isFinite(t)) c.set(COLORE.none);
      else if (t < critico) c.set(COLORE.high);
      else if (t < soglia) c.set(COLORE.mid);
      else c.copy(chiaro).lerp(teal, Math.min(1, (t - soglia) / Math.max(alto - soglia, 0.1)));
    }));
    disegna();
  }

  // Grandezza vera: pxMm pixel per millimetro (null = vista normale)
  function scala(pxMm) {
    if ((pxMm || null) === vista.pxMm) return; // già così: la rotazione resta quella scelta
    vista.pxMm = pxMm || null;
    righello.hidden = !vista.pxMm;
    if (vista.pxMm) { vista.theta = Math.PI / 2; vista.phi = 0.0001; } else { vista.theta = 0.8; vista.phi = 1.0; }
    dimensiona();
  }

  // Porta la vista vicino a un punto (pin in coordinate Onshape, mm), girando il pezzo
  // in modo che il punto stia verso chi guarda. Senza punto torna alla vista intera.
  let animazione = null;
  function inquadra(pin) {
    if (!stato.dati || vista.pxMm || !vista.centroPezzo) return;
    const da = { centro: vista.centro.clone(), zoom: vista.zoom, theta: vista.theta, phi: vista.phi };
    const a = { centro: vista.centroPezzo.clone(), zoom: 1, theta: da.theta, phi: da.phi };
    if (pin) {
      a.centro = new THREE.Vector3(...aTre(pin[0], pin[1], pin[2]));
      a.zoom = 2.4;
      const dir = a.centro.clone().sub(vista.centroPezzo);
      if (dir.length() > vista.raggio * 0.05) {
        dir.normalize();
        a.theta = Math.atan2(dir.z, dir.x);
        // Un po' dall'alto: si vede la zona e anche dove si attacca al resto del pezzo
        a.phi = Math.min(Math.PI - 0.15, Math.max(0.35, Math.acos(Math.max(-1, Math.min(1, dir.y))) * 0.85));
        // La rotazione più corta
        while (a.theta - da.theta > Math.PI) a.theta -= 2 * Math.PI;
        while (da.theta - a.theta > Math.PI) a.theta += 2 * Math.PI;
      }
    }
    cancelAnimationFrame(animazione);
    const t0 = performance.now();
    const passo = (t) => {
      const k = Math.min(1, (t - t0) / 450);
      const e = k * (2 - k);
      vista.centro.lerpVectors(da.centro, a.centro, e);
      vista.zoom = da.zoom + (a.zoom - da.zoom) * e;
      vista.theta = da.theta + (a.theta - da.theta) * e;
      vista.phi = da.phi + (a.phi - da.phi) * e;
      disegna();
      posaPin();
      if (k < 1) animazione = requestAnimationFrame(passo);
    };
    animazione = requestAnimationFrame(passo);
  }

  function svuota() {
    if (stato.mesh) { scena.remove(stato.mesh); stato.mesh.geometry.dispose(); stato.mesh = null; }
    togliLinee();
    pins.replaceChildren();
    stato.dati = null;
    disegna();
  }

  /* —— Vista: trascina per ruotare, rotella per avvicinarsi, clic su una zona —— */
  let trascina = null;
  renderer.domElement.addEventListener('pointerdown', (e) => {
    trascina = { x: e.clientX, y: e.clientY, mossa: 0 };
    renderer.domElement.setPointerCapture(e.pointerId);
  });
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (!trascina) return;
    const dx = e.clientX - trascina.x;
    const dy = e.clientY - trascina.y;
    trascina.mossa += Math.abs(dx) + Math.abs(dy);
    trascina.x = e.clientX; trascina.y = e.clientY;
    vista.theta -= dx * 0.01;
    vista.phi = Math.min(Math.PI - 0.05, Math.max(0.0001, vista.phi - dy * 0.01));
    disegna();
  });
  renderer.domElement.addEventListener('pointerup', (e) => {
    const era = trascina;
    trascina = null;
    if (!era || era.mossa > 5 || !stato.mesh || stato.modo !== 'punti') return;
    const rect = renderer.domElement.getBoundingClientRect();
    const mouse = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(mouse, camera());
    const [hit] = ray.intersectObject(stato.mesh);
    if (!hit) return;
    const avviso = gravitaPerFaccia(stato.avvisi).get(stato.triFaccia[hit.faceIndex]);
    if (avviso) onPick(avviso.id);
  });
  renderer.domElement.addEventListener('wheel', (e) => {
    if (vista.pxMm) return; // in scala 1:1 lo zoom cambierebbe la misura
    e.preventDefault();
    vista.zoom = Math.min(6, Math.max(0.4, vista.zoom * Math.exp(-e.deltaY * 0.001)));
    disegna();
  }, { passive: false });

  dimensiona();
  return { mostra, spessori, scala, svuota, inquadra };
}
