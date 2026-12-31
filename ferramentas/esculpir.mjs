// Escultor: funde volumes (campos de distância) numa malha lisa, com cor e pesos de osso por vértice.
// Uso: node ferramentas/esculpir.mjs [id ...]   grava assets/modelos/<id>.bin
import fs from 'node:fs';
const THREE = await import('../vendor/three.module.min.js');
const { Oficina, almofada, tubo } = await import('../js/personagens.js');

const lim = (x, a, b) => (x < a ? a : x > b ? b : x), mix = (a, b, t) => a + (b - a) * t;
// A cor carrega junto o tipo de material: [r, g, b, pelo, pano]. Sem nenhum dos dois é pele.
const PELOS = new Set(), PANOS = new Set();
const lin = (c) => { const k = new THREE.Color(c); return [k.r, k.g, k.b, +PELOS.has(c), +PANOS.has(c)]; };

// ---------------- formas (devolvem função de distância)
const elip = (c, r, rot) => {
  let q = null; if (rot) q = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot))).transpose().elements;
  return (x, y, z) => {
    x -= c[0]; y -= c[1]; z -= c[2];
    if (q) { const a = q[0] * x + q[3] * y + q[6] * z, b = q[1] * x + q[4] * y + q[7] * z, d = q[2] * x + q[5] * y + q[8] * z; x = a; y = b; z = d; }
    const k0 = Math.hypot(x / r[0], y / r[1], z / r[2]), k1 = Math.hypot(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2);
    return k1 < 1e-9 ? -Math.min(...r) : k0 * (k0 - 1) / k1;
  };
};
const cano = (pts, raios) => (x, y, z) => { // corrente de cápsulas com raio variável
  let m = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
    const h = lim((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
    m = Math.min(m, Math.hypot(px - bx * h, py - by * h, pz - bz * h) - mix(raios[i], raios[i + 1], h));
  }
  return m;
};
const curva = (pts, n = 10) => new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))).getPoints(n).map((v) => [v.x, v.y, v.z]);
const afina = (n, a, b, exp = 1) => Array.from({ length: n + 1 }, (_, i) => mix(a, b, (i / n) ** exp));

// ---------------- argila: lista de volumes somados, cavados ou pintados
class Argila {
  constructor() { this.v = []; }
  soma(f, cor, osso, k = 0.03, op = {}) { this.v.push({ t: 1, f, cor: lin(cor), osso, k, kc: op.kc ?? 0.012, kb: op.kb ?? Math.max(k, 0.05) }); return this; }
  cava(f, cor, k = 0.015) { this.v.push({ t: 2, f, cor: cor && lin(cor), k }); return this; }
  pinta(f, cor, borda = 0.012) { this.v.push({ t: 3, f, cor: lin(cor), k: borda }); return this; }
  dist(x, y, z) {
    let d = 1e3;
    for (const v of this.v) {
      if (v.t === 3) continue;
      const e = v.f(x, y, z);
      if (v.t === 1) { const h = lim(0.5 + 0.5 * (d - e) / v.k, 0, 1); d = mix(d, e, h) - v.k * h * (1 - h); }
      else { const h = lim(0.5 - 0.5 * (d + e) / v.k, 0, 1); d = mix(d, -e, h) + v.k * h * (1 - h); }
    }
    return d;
  }
  tudo(x, y, z) { // cor e pesos no ponto
    let d = 1e3, c = [0, 0, 0, 0, 0], w = {};
    for (const v of this.v) {
      const e = v.f(x, y, z);
      if (v.t === 1) {
        const h = lim(0.5 + 0.5 * (d - e) / v.k, 0, 1), hc = lim(0.5 + 0.5 * (d - e) / v.kc, 0, 1), hb = lim(0.5 + 0.5 * (d - e) / v.kb, 0, 1);
        d = mix(d, e, h) - v.k * h * (1 - h); c = c.map((a, i) => mix(a, v.cor[i], hc));
        for (const n in w) w[n] *= 1 - hb;
        const o = typeof v.osso === 'function' ? v.osso(x, y, z) : { [v.osso]: 1 };
        for (const n in o) w[n] = (w[n] || 0) + o[n] * hb;
      } else if (v.t === 2) { const h = lim(0.5 - 0.5 * (d + e) / v.k, 0, 1); d = mix(d, -e, h) + v.k * h * (1 - h); if (v.cor) { const hc = lim(0.5 - 0.5 * (e - 0.004) / 0.008, 0, 1); c = c.map((a, i) => mix(a, v.cor[i], hc)); } }
      else { const h = lim(0.5 - 0.5 * e / v.k, 0, 1); c = c.map((a, i) => mix(a, v.cor[i], h)); }
    }
    return { c, w };
  }
  frente(x, y, z0 = 0.8) { let z = z0; for (let i = 0; i < 200; i++) { const d = this.dist(x, y, z); if (d < 5e-4) break; z -= Math.max(d * 0.7, 4e-4); if (z < -1) break; } return z; }
  // Surface nets: um vértice por célula que cruza a superfície, depois puxado para cima dela.
  malha(min, max, h) {
    const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / h) + 1), [X, Y, Z] = n, g = new Float32Array(X * Y * Z), id = (i, j, k) => i + X * (j + Y * k);
    for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) g[id(i, j, k)] = this.dist(min[0] + i * h, min[1] + j * h, min[2] + k * h);
    const mapa = new Int32Array(X * Y * Z).fill(-1), P = [], idx = [];
    for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) {
      let sx = 0, sy = 0, sz = 0, m = 0;
      for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) {
        if (a & b) continue; const c = a | b, A = [a & 1, (a >> 1) & 1, a >> 2], B = [c & 1, (c >> 1) & 1, c >> 2];
        const u = g[id(i + A[0], j + A[1], k + A[2])], v = g[id(i + B[0], j + B[1], k + B[2])];
        if ((u < 0) === (v < 0)) continue; const t = u / (u - v); sx += mix(A[0], B[0], t); sy += mix(A[1], B[1], t); sz += mix(A[2], B[2], t); m++;
      }
      if (m) { mapa[id(i, j, k)] = P.length; P.push([min[0] + (i + sx / m) * h, min[1] + (j + sy / m) * h, min[2] + (k + sz / m) * h]); }
    }
    const quad = (a, b, c, d, inv) => { if (Math.min(a, b, c, d) < 0) return; const q = inv ? [a, c, b, a, d, c] : [a, b, c, a, c, d]; idx.push(...q); };
    for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) {
      const s = g[id(i, j, k)] < 0;
      if (s !== g[id(i + 1, j, k)] < 0) quad(mapa[id(i, j - 1, k - 1)], mapa[id(i, j, k - 1)], mapa[id(i, j, k)], mapa[id(i, j - 1, k)], !s);
      if (s !== g[id(i, j + 1, k)] < 0) quad(mapa[id(i - 1, j, k - 1)], mapa[id(i - 1, j, k)], mapa[id(i, j, k)], mapa[id(i, j, k - 1)], !s);
      if (s !== g[id(i, j, k + 1)] < 0) quad(mapa[id(i - 1, j - 1, k)], mapa[id(i, j - 1, k)], mapa[id(i, j, k)], mapa[id(i - 1, j, k)], !s);
    }
    const E = 0.0035, grad = (p) => { const [x, y, z] = p, a = [this.dist(x + E, y, z) - this.dist(x - E, y, z), this.dist(x, y + E, z) - this.dist(x, y - E, z), this.dist(x, y, z + E) - this.dist(x, y, z - E)], l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
    const N = [];
    for (const p of P) { for (let r = 0; r < 2; r++) { const q = grad(p), d = lim(this.dist(...p), -h * 0.6, h * 0.6); for (let a = 0; a < 3; a++) p[a] -= q[a] * d * 0.8; } N.push(grad(p)); }
    return { P, N, idx };
  }
}

function assentar(of, argila, min, max, h, op = {}) {
  const { P, N, idx } = argila.malha(min, max, h), n = P.length, g = new THREE.BufferGeometry();
  const cor = new Float32Array(n * 3), ix = new Uint8Array(n * 4), pe = new Float32Array(n * 4), lu = new Float32Array(n), mt = new Float32Array(n * 3);
  P.forEach((p, v) => {
    const { c, w } = argila.tudo(...p), luz = 1 - (op.baixo ?? 0.2) * (0.5 - 0.5 * N[v][1]);
    // cavidades mais escuras, como tinta que escorre na peça
    const fundo = lim(argila.dist(p[0] + N[v][0] * 0.03, p[1] + N[v][1] * 0.03, p[2] + N[v][2] * 0.03) / 0.03, 0, 1), f = luz * mix(0.5, 1, fundo ** 0.8);
    for (let i = 0; i < 3; i++) cor[v * 3 + i] = c[i] * f;
    lu[v] = op.umido ? op.umido(...p) : 0;
    // quina saliente = onde o pano desbota e o pelo gasta
    const quina = lim(argila.dist(p[0] - N[v][0] * 0.02, p[1] - N[v][1] * 0.02, p[2] - N[v][2] * 0.02) / -0.02, 0, 1);
    mt[v * 3] = c[3]; mt[v * 3 + 1] = c[4]; mt[v * 3 + 2] = lim((0.97 - quina) * 5, 0, 1);
    const l = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 4), s = l.reduce((a, b) => a + b[1], 0);
    l.forEach(([o, q], i) => { ix[v * 4 + i] = of.nomes.indexOf(o); pe[v * 4 + i] = q / s; });
  });
  g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N.flat(), 3));
  g.setAttribute('color', new THREE.BufferAttribute(cor, 3)); g.setAttribute('lustro', new THREE.BufferAttribute(lu, 1)); g.setAttribute('materia', new THREE.BufferAttribute(mt, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(ix, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(pe, 4));
  g.setIndex(idx); g.userData.argila = argila; of.pecas.push(g); return n;
}

// ================================================================ o macaco
const RABO = ['rabo1', 'rabo2', 'rabo3', 'rabo4', 'rabo5'], FITA_E = ['fitaE1', 'fitaE2', 'fitaE3'], FITA_D = ['fitaD1', 'fitaD2', 'fitaD3'];
const VERM = '#e2202b', VERM_ESC = '#a8121e', OURO = '#ffbf2a', PRETO = '#120d0c', ATADURA = '#efe3cb';
const ESTUDOS = {
  // boca: 'bico' (emburrado) | 'dentes' (rangendo); roupa: 'manto' | 'calca'; testa: faixa vermelha
  zangado: { pelo: '#7d4526', pele: '#f0b483', sobr: '#5c2f17', boca: 'bico', roupa: 'manto', pano: '#ff8a10', contas: true },
  furioso: { pelo: '#7d4526', pele: '#f0b483', sobr: '#5c2f17', boca: 'dentes', roupa: 'calca', pano: '#2b2a33', cinto: VERM, testa: true },
  brasa: { pelo: '#c4541a', pele: '#ffc791', sobr: '#8a3410', boca: 'dentes', roupa: 'manto', pano: '#ffb01c', contas: true, testa: true },
};

function esculpir(M) {
  PELOS.clear(); PANOS.clear(); [M.pelo, M.sobr].forEach((c) => PELOS.add(c)); [M.pano, M.cinto || VERM, VERM, VERM_ESC, ATADURA].forEach((c) => PANOS.add(c));
  const of = new Oficina({
    raiz: [null, 0, 0, 0], pernaE: ['raiz', 0.135, 0.3, 0], pernaD: ['raiz', -0.135, 0.3, 0], corpo: ['raiz', 0, 0.32, 0],
    bracoE: ['corpo', 0.24, 0.62, 0], bracoD: ['corpo', -0.24, 0.62, 0.02], cabeca: ['corpo', 0, 0.7, 0],
    olhos: ['cabeca', 0, 1.0, 0.24], xis: ['cabeca', 0, 1.0, 0.27], sobr: ['cabeca', 0, 1.08, 0.28], saia: ['corpo', 0, 0.36, 0],
    rabo1: ['corpo', 0, 0.36, -0.17], rabo2: ['rabo1', 0.02, 0.28, -0.4], rabo3: ['rabo2', 0.05, 0.38, -0.63], rabo4: ['rabo3', 0.08, 0.62, -0.72], rabo5: ['rabo4', 0.09, 0.83, -0.62],
    fitaE1: ['cabeca', 0.03, 1.13, -0.33], fitaE2: ['fitaE1', 0.1, 1.13, -0.48], fitaE3: ['fitaE2', 0.16, 1.09, -0.64],
    fitaD1: ['cabeca', -0.03, 1.12, -0.33], fitaD2: ['fitaD1', -0.09, 1.07, -0.46], fitaD3: ['fitaD2', -0.14, 0.98, -0.58],
  }, true);
  const poe = of.poe.bind(of); of.poe = (o, g, c, p, op) => { poe(o, g, c, p, op); of.pecas.at(-1).userData.pano = PANOS.has(c) && !(op && op.lustro); return of; };
  const rel = (o, x, y, z) => { const b = of.ossos[o]; return [x - b[1], y - b[2], z - b[3]]; }, abs = (n) => of.ossos[n].slice(1);
  const lados = [1, -1], F = M.pelo, S = M.pele;

  // ---- cabeça
  const cab = () => {
    const a = new Argila();
    a.soma(elip([0, 1.05, -0.03], [0.325, 0.285, 0.3]), F, 'cabeca', 0.03);
    for (const s of lados) a.soma(elip([s * 0.15, 0.9, 0.05], [0.185, 0.155, 0.2]), F, 'cabeca', 0.09);
    // máscara do rosto
    for (const s of lados) a.pinta(elip([s * 0.115, 1.0, 0.3], [0.165, 0.15, 0.2], [0, s * 0.3, 0]), S, 0.05);
    // focinhão
    a.soma(elip([0, 0.862, 0.175], [0.245, 0.145, 0.2]), S, 'cabeca', 0.05);
    for (const s of lados) a.soma(elip([s * 0.095, 0.892, 0.28], [0.125, 0.085, 0.105]), S, 'cabeca', 0.05);
    a.soma(elip([0, 0.79, 0.225], [0.165, 0.065, 0.13]), S, 'cabeca', 0.045);
    // órbitas, bolsas e sobrancelhas pesadas
    for (const s of lados) {
      a.cava(elip([s * 0.13, 1.012, 0.31], [0.1, 0.072, 0.085], [0, s * 0.35, s * 0.1]), null, 0.03);
      a.soma(cano(curva([[s * 0.045, 0.968, 0.315], [s * 0.125, 0.94, 0.31], [s * 0.225, 0.985, 0.235]], 6), afina(6, 0.017, 0.017)), S, 'cabeca', 0.03);
      a.soma(cano(curva([[s * 0.04, 1.032, 0.33], [s * 0.13, 1.092, 0.318], [s * 0.255, 1.128, 0.2]], 8), [0.047, 0.054, 0.058, 0.058, 0.055, 0.05, 0.043, 0.034, 0.024]), M.sobr, 'sobr', 0.02, { kb: 0.05 });
    }
    // vinco entre as sobrancelhas
    a.cava(cano([[0, 1.13, 0.31], [0, 1.045, 0.372]], [0.006, 0.011]), null, 0.02);
    // nariz de macaco: ponte curta, duas narinas abertas
    a.soma(cano([[0, 1.0, 0.31], [0, 0.965, 0.365]], [0.026, 0.034]), S, 'cabeca', 0.03);
    for (const s of lados) a.soma(elip([s * 0.042, 0.952, 0.385], [0.043, 0.034, 0.038], [0, 0, s * -0.35]), S, 'cabeca', 0.018);
    for (const s of lados) a.cava(elip([s * 0.043, 0.947, 0.424], [0.021, 0.015, 0.024], [0, 0, s * -0.4]), '#3a1810', 0.008);
    // orelhas em concha
    for (const s of lados) {
      const r = [0, s * 0.5, s * -0.12];
      a.soma(elip([s * 0.425, 1.055, -0.06], [0.145, 0.168, 0.062], r), F, 'cabeca', 0.05);
      a.cava(elip([s * 0.448, 1.052, -0.012], [0.103, 0.126, 0.055], r), S, 0.018);
      a.soma(elip([s * 0.352, 1.02, -0.012], [0.03, 0.045, 0.03]), F, 'cabeca', 0.025);
    }
    // topete: três chamas curtas
    for (const [p, r] of [
      [[[0.03, 1.29, -0.1], [0.02, 1.375, -0.05], [-0.04, 1.42, 0.03], [-0.13, 1.435, 0.09]], 0.072],
      [[[0.08, 1.29, 0.0], [0.075, 1.345, 0.06], [0.03, 1.375, 0.13], [-0.05, 1.375, 0.185]], 0.056],
      [[[-0.03, 1.29, -0.17], [-0.02, 1.36, -0.17], [-0.06, 1.405, -0.12], [-0.13, 1.425, -0.08]], 0.05]]) a.soma(cano(curva(p, 9), afina(9, r, 0.006, 1.15)), F, 'cabeca', 0.035);
    // boca
    if (M.boca === 'bico') {
      const pts = [-0.205, -0.15, -0.08, 0, 0.08, 0.15, 0.205].map((x) => [x, 0.853 - 0.056 * (Math.abs(x) / 0.205) ** 1.9, 0]);
      for (const p of pts) p[2] = a.frente(p[0], p[1]) - 0.001;
      a.cava(cano(curva(pts, 18), afina(18, 0.0125, 0.0125)), '#5a2216', 0.02);
      a.soma(cano(curva([[-0.13, 0.797, 0.3], [0, 0.812, 0.345], [0.13, 0.797, 0.3]], 8), afina(8, 0.026, 0.026)), S, 'cabeca', 0.035); // beiço
    } else {
      // rosnado torto: lábio sobe de um lado e mostra os dentes
      const topo = [[-0.17, 0.822], [-0.08, 0.862], [0.03, 0.88], [0.14, 0.895], [0.195, 0.868]], base = [[-0.17, 0.808], [-0.07, 0.8], [0.03, 0.797], [0.13, 0.81], [0.19, 0.84]];
      const ct = curva(topo.map(([x, y]) => [x, y, 0]), 14), cb = curva(base.map(([x, y]) => [x, y, 0]), 14), meio = ct.map((p, i) => [(p[0] + cb[i][0]) / 2, (p[1] + cb[i][1]) / 2, 0]), alt = ct.map((p, i) => (p[1] - cb[i][1]) / 2);
      for (const p of meio) p[2] = a.frente(p[0], p[1]);
      const labio = (l) => l.map((p) => [p[0], p[1], a.frente(p[0], p[1]) - 0.004]);
      const L1 = labio(ct.map((p) => [p[0], p[1] + 0.012, 0])), L2 = labio(cb.map((p) => [p[0], p[1] - 0.012, 0]));
      a.soma(cano(L1, afina(14, 0.02, 0.02)), S, 'cabeca', 0.018); a.soma(cano(L2, afina(14, 0.02, 0.02)), S, 'cabeca', 0.018);
      a.cava(cano(meio.map((p) => [p[0], p[1], p[2] + 0.004]), alt.map((v) => Math.max(0.008, v))), '#4a1210', 0.008);
      for (let i = 0; i < 7; i++) { // dentes
        const q = 1.6 + i * 1.75, j = Math.floor(q), u = q - j, z = mix(meio[j][2], meio[j + 1][2], u) - 0.021, x = mix(meio[j][0], meio[j + 1][0], u), al = mix(alt[j], alt[j + 1], u), y = mix(meio[j][1], meio[j + 1][1], u), giro = Math.atan2(x, 0.3) * 0.9;
        for (const c of [1, -1]) of.poe('cabeca', almofada(0.0205, Math.max(0.011, al * 0.54), 0.017, 4, 12), '#fff6e2', rel('cabeca', x, y + c * al * 0.5, z), { r: [0, giro, 0.1], lustro: 0.6, baixo: 0.08 });
      }
    }
    return a;
  };
  const C = cab();
  // olhos: grandes, meio cobertos, olhando feio para a frente
  for (const s of lados) {
    of.poe('olhos', almofada(0.088, 0.083, 0.083, 2, 22), '#fffaf0', rel('olhos', s * 0.125, 1.005, 0.225), { lustro: 0.85, baixo: 0.12 });
    of.poe('olhos', almofada(0.044, 0.046, 0.02, 2, 16), '#8a4a12', rel('olhos', s * 0.108, 1.0, 0.298), { r: [0.05, s * 0.05, 0], lustro: 1 });
    of.poe('olhos', almofada(0.024, 0.026, 0.014, 2, 12), PRETO, rel('olhos', s * 0.106, 1.0, 0.31), { lustro: 1 });
    of.poe('olhos', almofada(0.0095, 0.0095, 0.006, 2, 8), '#ffffff', rel('olhos', s * 0.106 + 0.014, 1.012, 0.321), { baixo: 0 });
    for (const r of [0.8, -0.8]) of.poe('xis', almofada(0.018, 0.075, 0.02, 2.5, 8), PRETO, rel('xis', s * 0.128, 1.0, 0.3), { r: [0, 0, r] });
  }
  const nCab = assentar(of, C, [-0.62, 0.66, -0.4], [0.62, 1.5, 0.5], 0.0135, { umido: (x, y, z) => { // só o nariz e o beiço brilham de úmidos
    const e = (c, r) => lim(1.6 - 1.6 * Math.hypot((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]), 0, 1);
    return 0.42 * Math.max(e([0, 0.955, 0.4], [0.1, 0.06, 0.09]), e([0, 0.815, 0.36], [0.2, 0.05, 0.13]) * 0.8);
  } });

  // ---- corpo atarracado, mãozonas e pezões
  const a = new Argila(), T = elip([0, 0.47, -0.01], [0.225, 0.26, 0.19]), B = elip([0, 0.4, 0.05], [0.222, 0.19, 0.195]);
  a.soma(T, F, 'corpo', 0.03).soma(B, F, 'corpo', 0.06);
  for (const s of lados) a.soma(elip([s * 0.09, 0.575, 0.1], [0.115, 0.075, 0.09]), F, 'corpo', 0.035);
  a.soma(elip([0, 0.68, -0.01], [0.15, 0.1, 0.14]), F, 'corpo', 0.05);
  a.pinta(elip([0, 0.47, 0.24], [0.175, 0.245, 0.17]), S, 0.03);
  for (const s of lados) {
    const n = s > 0 ? 'pernaE' : 'pernaD';
    a.soma(cano([[s * 0.12, 0.29, 0], [s * 0.16, 0.18, 0.03], [s * 0.155, 0.08, 0.0]], [0.125, 0.105, 0.085]), F, n, 0.05, { kb: 0.1 });
    a.soma(elip([s * 0.17, 0.055, 0.065], [0.105, 0.062, 0.15], [0, s * 0.22, 0]), S, n, 0.035);
    for (let d = 0; d < 4; d++) a.soma(elip([s * (0.105 + d * 0.052), 0.043, 0.215 - Math.abs(d - 0.8) * 0.017], [0.034, 0.04, 0.05], [0, s * 0.2, 0]), S, n, 0.014);
  }
  // braço esquerdo solto, punho fechado
  a.soma(cano(curva([[0.21, 0.63, -0.01], [0.33, 0.53, -0.03], [0.375, 0.41, 0.0], [0.365, 0.33, 0.06]], 8), [0.1, 0.096, 0.088, 0.08, 0.076, 0.078, 0.082, 0.082, 0.078]), F, 'bracoE', 0.04, { kb: 0.09 });
  a.soma(elip([0.362, 0.268, 0.09], [0.088, 0.086, 0.095]), S, 'bracoE', 0.02);
  for (let d = 0; d < 4; d++) a.soma(cano([[0.4 - d * 0.004, 0.292 - d * 0.034, 0.16 - Math.abs(d - 1.4) * 0.008], [0.318, 0.288 - d * 0.034, 0.165 - Math.abs(d - 1.4) * 0.008]], [0.027, 0.027]), S, 'bracoE', 0.011);
  a.soma(cano([[0.29, 0.32, 0.1], [0.3, 0.315, 0.17], [0.345, 0.32, 0.186]], [0.03, 0.028, 0.025]), S, 'bracoE', 0.012);
  // braço direito à frente, segurando a arma
  a.soma(cano(curva([[-0.21, 0.63, 0], [-0.32, 0.57, 0.1], [-0.352, 0.595, 0.26], [-0.35, 0.645, 0.42]], 8), [0.1, 0.098, 0.09, 0.084, 0.08, 0.08, 0.08, 0.078, 0.074]), F, 'bracoD', 0.04, { kb: 0.09 });
  a.soma(elip([-0.35, 0.655, 0.51], [0.09, 0.085, 0.09]), S, 'bracoD', 0.02);
  for (let d = 0; d < 4; d++) a.soma(cano([[-0.29, 0.7 - d * 0.034, 0.5 + 0.055], [-0.35, 0.7 - d * 0.034, 0.59], [-0.405, 0.7 - d * 0.034, 0.555]], [0.025, 0.026, 0.025]), S, 'bracoD', 0.011);
  // rabo
  const pr = curva([[0, 0.36, -0.12], abs('rabo2'), abs('rabo3'), abs('rabo4'), abs('rabo5'), [0.06, 0.88, -0.48], [0.03, 0.78, -0.42]], 26), rr = afina(26, 0.046, 0.04);
  const cadeia = (x, y, z) => { let m = 1e9, t = 0; pr.forEach((p, i) => { const d = Math.hypot(x - p[0], y - p[1], z - p[2]); if (d < m) { m = d; t = i / 26; } }); const q = lim(t * 5 - 0.5, 0, 4), i = Math.floor(q), f = q - i, o = { [RABO[i]]: 1 - f }; if (f > 0) o[RABO[Math.min(4, i + 1)]] = (o[RABO[Math.min(4, i + 1)]] || 0) + f; return o; };
  a.soma(cano(pr, rr), F, cadeia, 0.03);
  const nCorpo = assentar(of, a, [-0.52, -0.03, -0.84], [0.52, 0.98, 0.68], 0.0165);

  // ---- roupas: cascas por fora do corpo
  const corpoBase = (x, y, z) => { const d = T(x, y, z), e = B(x, y, z), h = lim(0.5 + 0.5 * (d - e) / 0.06, 0, 1); let r = mix(d, e, h) - 0.06 * h * (1 - h);
    for (const s of lados) { const p = elip([s * 0.09, 0.575, 0.1], [0.115, 0.075, 0.09])(x, y, z), g = lim(0.5 + 0.5 * (r - p) / 0.035, 0, 1); r = mix(r, p, g) - 0.035 * g * (1 - g); } return r; };
  const inter = (...f) => (x, y, z) => { let d = -1e9; for (const g of f) { const e = g(x, y, z), k = 0.022, h = lim(0.5 - 0.5 * (d - e) / k, 0, 1); d = d < -1e8 ? e : mix(d, e, h) + k * h * (1 - h); } return d; };
  const anel = (y, r, rx, rz) => (x, yy, z) => { const a = Math.atan2(z / rz, x / rx), px = Math.cos(a) * rx, pz = Math.sin(a) * rz; return Math.hypot(Math.hypot(x - px, z - pz), (yy - y) * 0.72) - r; };
  if (M.roupa === 'manto') {
    const m = new Argila();
    // pano atravessado num ombro só, com dobra na beirada
    const corte = (x, y) => (y - 0.55 - 0.95 * (x + 0.03)) * 0.72;
    m.soma(inter((x, y, z) => corpoBase(x, y, z) - 0.026 - 0.006 * Math.sin((y - 0.95 * x) * 62), corte, (x, y) => 0.33 - y), M.pano, 'corpo', 0.02);
    const ang = Math.atan(0.95), beira = []; // rolinho da beirada
    for (let i = 0; i <= 40; i++) { const w = i / 40 * 2 * Math.PI, u = [Math.cos(ang) * Math.cos(w), Math.sin(ang) * Math.cos(w), Math.sin(w)]; let r = 0.05; for (let q = 0; q < 60; q++) { const d = corpoBase(-0.03 + u[0] * r, 0.55 + u[1] * r, u[2] * r); if (d > 0.022) break; r += Math.max(0.002, (0.022 - d) * 0.6); } beira.push([-0.03 + u[0] * r, 0.55 + u[1] * r, u[2] * r]); }
    m.soma(cano(beira, afina(40, 0.021, 0.021)), M.pano, 'corpo', 0.015);
    m.soma(elip([0.235, 0.635, -0.005], [0.122, 0.095, 0.125], [0, 0, -0.5]), M.pano, (x) => ({ corpo: 0.5, bracoE: 0.5 }), 0.04);
    // saiote com pregas
    m.soma(inter((x, y, z) => { const a = Math.atan2(x, z), q = lim((0.36 - y) / 0.2, 0, 1), R = 0.238 + 0.085 * q + 0.012 * q * Math.cos(a * 9); return (Math.hypot(x, z * 1.05) - R) * 0.85; }, (x, y) => y - 0.36, (x, y, z) => 0.165 + 0.01 * Math.cos(Math.atan2(x, z) * 9) - y, (x, y, z) => { const q = lim((0.36 - y) / 0.2, 0, 1); return (0.178 + 0.085 * q - Math.hypot(x, z * 1.05)) * 0.85; }), M.pano, 'saia', 0.02);
    assentar(of, m, [-0.42, 0.1, -0.42], [0.42, 0.84, 0.42], 0.0135, { baixo: 0.3 });
  } else {
    const m = new Argila();
    m.soma(inter((x, y, z) => corpoBase(x, y, z) - 0.022, (x, y) => y - 0.36), M.pano, 'corpo', 0.02);
    for (const s of lados) { const n = s > 0 ? 'pernaE' : 'pernaD'; m.soma(cano([[s * 0.125, 0.3, 0], [s * 0.168, 0.19, 0.025], [s * 0.16, 0.125, 0.0]], [0.148, 0.146, 0.11]), M.pano, n, 0.04, { kb: 0.1 }); m.soma(cano([[s * 0.158, 0.122, 0.0], [s * 0.157, 0.095, 0]], [0.103, 0.1]), ATADURA, n, 0.006, { kc: 0.004 }); }
    assentar(of, m, [-0.4, -0.02, -0.36], [0.4, 0.45, 0.36], 0.0155, { baixo: 0.3 });
  }
  const cinto = M.cinto || VERM, f = new Argila();
  f.soma(anel(0.378, 0.041, 0.25, 0.25), cinto, 'saia', 0.01).soma(anel(0.34, 0.038, 0.254, 0.254), cinto, 'saia', 0.008);
  f.soma(elip([0.09, 0.36, 0.282], [0.052, 0.047, 0.042]), cinto, 'saia', 0.012);
  for (const [x, c] of [[0.072, 0.21], [0.13, 0.165]]) of.poe('saia', tubo([[x, 0.36, 0.28], [x + 0.008, 0.36 - c * 0.45, 0.325], [x + 0.025, 0.36 - c, 0.34]], (u) => 0.031 + 0.012 * u, 0.013, 8, 10, [1, 0, 0], 0.06), x < 0.1 ? cinto : cinto === VERM ? VERM_ESC : cinto, rel('saia', 0, 0, 0));
  assentar(of, f, [-0.33, 0.27, -0.33], [0.33, 0.47, 0.42], 0.0125);

  if (M.contas) for (let i = 0; i < 26; i++) { // colar de contas pousado no peito
    const w = (i / 26) * 2 * Math.PI, fr = Math.max(0, Math.sin(w)), x = Math.cos(w) * 0.165, y = 0.665 - fr * 0.12; let z = Math.sin(w) * 0.16;
    if (fr > 0.05) { z = 0.4; while (Math.min(a.dist(x, y, z)) > 0.02) z -= 0.004; }
    const g = i === 7 || i === 6 ? 0.036 : 0.029; if (i === 7) continue;
    of.poe('corpo', almofada(g, g, g, 2, 12), i === 6 ? OURO : '#6e2416', rel('corpo', x, y, z + 0.012), { lustro: 0.75 });
  }
  // ataduras nos pulsos
  const p = new Argila();
  p.soma(cano([[0.372, 0.4, 0.005], [0.366, 0.335, 0.055]], [0.09, 0.09]), ATADURA, 'bracoE', 0.004); p.soma(cano([[-0.352, 0.615, 0.33], [-0.35, 0.642, 0.42]], [0.088, 0.086]), ATADURA, 'bracoD', 0.004);
  const plan = (f0, c, n) => (x, y, z) => inter(f0, (x, y, z) => Math.abs((x - c[0]) * n[0] + (y - c[1]) * n[1] + (z - c[2]) * n[2]) - 0.045)(x, y, z);
  p.v[0].f = plan(p.v[0].f, [0.369, 0.37, 0.028], [-0.07, -0.79, 0.61]); p.v[1].f = plan(p.v[1].f, [-0.351, 0.628, 0.375], [0.02, 0.29, 0.957]);
  assentar(of, p, [-0.47, 0.25, -0.12], [0.49, 0.75, 0.49], 0.011);

  if (M.testa) { // faixa na testa, casca da própria cabeça
    const q = new Argila(), cr = elip([0, 1.05, -0.03], [0.325, 0.285, 0.3]);
    const meio = (z) => 1.158 + 0.16 * z;
    q.soma(inter((x, y, z) => cr(x, y, z) - 0.026, (x, y, z) => Math.abs(y - meio(z)) - 0.05, (x, y, z) => -(cr(x, y, z) + 0.03)), VERM, 'cabeca', 0.01);
    q.soma(elip([0, 1.11, -0.335], [0.055, 0.05, 0.04]), VERM, 'cabeca', 0.02);
    assentar(of, q, [-0.4, 1.0, -0.42], [0.4, 1.32, 0.36], 0.0115);
    const larg = (t) => 0.036 + 0.036 * t;
    of.poe('raiz', tubo([abs('fitaE1'), abs('fitaE2'), abs('fitaE3'), [0.22, 1.05, -0.82]], larg, 0.012, 12, 8, [0.6, 0.8, 0], 0.04), VERM, [0, 0, 0], { cadeia: FITA_E });
    of.poe('raiz', tubo([abs('fitaD1'), abs('fitaD2'), abs('fitaD3'), [-0.19, 0.89, -0.7]], larg, 0.012, 12, 8, [-0.6, 0.8, 0], 0.04), VERM_ESC, [0, 0, 0], { cadeia: FITA_D });
  }
  // Comprimento do pelo (materia.z): some perto da pele e embaixo do pano, mais curto em sobrancelha, orelha e topete.
  const comPelo = [C, a], panos = of.pecas.map((g) => g.userData.argila).filter((x) => x && !comPelo.includes(x)), iSobr = of.nomes.indexOf('sobr');
  for (const g of of.pecas) if (comPelo.includes(g.userData.argila)) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, mt = g.attributes.materia.array, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array;
    for (let v = 0; v < mt.length / 3; v++) {
      const p = [0, 1, 2].map((i) => P[v * 3 + i]), n = [0, 1, 2].map((i) => N[v * 3 + i]); let L = mt[v * 3] > 0.2 ? 1 : 0;
      if (L && g.userData.argila === C) {
        let s = 0; for (let i = 0; i < 4; i++) if (si[v * 4 + i] === iSobr) s += sw[v * 4 + i];
        L = mix(L, 0.3, s); if (p[1] > 1.3) L = mix(L, 0.62, lim((p[1] - 1.3) / 0.06, 0, 1)); L = mix(L, 0.5, lim((Math.abs(p[0]) - 0.31) / 0.05, 0, 1));
      }
      for (let t = 0; L > 0 && t <= 1.15; t += 0.115) { const q = p.map((x, i) => x + n[i] * t * 0.044); if (panos.some((o) => o.dist(...q) < 0.004)) L = Math.min(L, Math.max(0, t - 0.2)); }
      if (L > 0) for (const o of panos) L = Math.min(L, 0.22 + Math.max(0, o.dist(...p)) / 0.05);
      mt[v * 3 + 2] = L;
    }
  }
  for (const g of of.pecas) if (!g.attributes.materia) { // peças avulsas: fitas são pano, o resto é liso
    const m = g.attributes.position.count, f = new Float32Array(m * 3); if (g.userData.pano) for (let i = 0; i < m; i++) f[i * 3 + 1] = 1; g.setAttribute('materia', new THREE.BufferAttribute(f, 3));
  }
  return { molde: of.fechar(2, 0.7), nCab, nCorpo };
}

// Grava: cabeçalho JSON + posições (float16-like int16), normais int8, cores sRGB uint8, ossos/pesos uint8, índices.
function gravar(id, { geo, ossos }) {
  const n = geo.attributes.position.count, q = 1 / 30000 * 2, A = geo.attributes, idx = geo.index.array;
  const pos = new Int16Array(n * 4), nor = new Int8Array(n * 4), cor = new Uint8Array(n * 4), si = new Uint8Array(A.skinIndex.array), sw = new Uint8Array(n * 4), k = new THREE.Color();
  for (let v = 0; v < n; v++) {
    for (let i = 0; i < 3; i++) { pos[v * 4 + i] = Math.round(A.position.array[v * 3 + i] / q); nor[v * 4 + i] = Math.round(A.normal.array[v * 3 + i] * 127); }
    k.setRGB(...[0, 1, 2].map((i) => lim(A.color.array[v * 3 + i], 0, 1))).convertLinearToSRGB(); cor.set([k.r * 255, k.g * 255, k.b * 255, A.lustro.array[v] * 255].map(Math.round), v * 4);
    pos[v * 4 + 3] = Math.round(A.materia.array[v * 3] * 255) * 128 + Math.round(A.materia.array[v * 3 + 1] * 127); nor[v * 4 + 3] = Math.round(A.materia.array[v * 3 + 2] * 127);
    let s = 0; for (let i = 3; i > 0; i--) { sw[v * 4 + i] = Math.round(A.skinWeight.array[v * 4 + i] * 255); s += sw[v * 4 + i]; } sw[v * 4] = 255 - s;
  }
  let cab = JSON.stringify({ n, i: idx.length, q, ossos }); while (Buffer.byteLength(cab) % 4) cab += ' ';
  const tam = Buffer.alloc(4); tam.writeUInt32LE(Buffer.byteLength(cab));
  const b = Buffer.concat([tam, Buffer.from(cab), ...[pos, nor, cor, si, sw, new Uint32Array(idx)].map((x) => Buffer.from(x.buffer, x.byteOffset, x.byteLength))]);
  fs.writeFileSync(new URL(`../assets/modelos/${id}.bin`, import.meta.url), b);
  return b.length;
}
for (const id of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(ESTUDOS)) {
  const t = Date.now(), r = esculpir(ESTUDOS[id]), b = gravar(id, r.molde);
  console.log(id, 'cabeça', r.nCab, 'corpo', r.nCorpo, 'vértices', r.molde.geo.attributes.position.count, 'triângulos', r.molde.geo.index.count / 3, (b / 1024 | 0) + ' KB', Date.now() - t + ' ms');
}
