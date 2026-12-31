// Modelos e animação do macaco e dos engravatados.
// Cada personagem é UM SkinnedMesh: partes rígidas fundidas numa geometria só, com cor por vértice,
// presas a ossos. Um personagem = 1 draw call (+1 na sombra). Geometria, material e matrizes de
// repouso são compartilhados entre as instâncias; só os ossos são de cada uma.
import * as THREE from '../vendor/three.module.min.js';
import { CFG } from './config.js';
import { mergeGeometries } from '../vendor/addons/BufferGeometryUtils.js';

const PI = Math.PI;
const limitar = (x, a, b) => (x < a ? a : x > b ? b : x);
const mistura = (a, b, k) => a + (b - a) * k;
const suave = (x) => { x = limitar(x, 0, 1); return x * x * (3 - 2 * x); };
const quica = (x) => { // queda com dois quiques (0..1)
  x = limitar(x, 0, 1);
  if (x < 0.55) return (x / 0.55) ** 2;
  if (x < 0.82) { x = (x - 0.685) / 0.135; return 1 - 0.1 * (1 - x * x); }
  x = (x - 0.91) / 0.09; return 1 - 0.025 * (1 - x * x);
};

// ---------------------------------------------------------------- materiais
// Atributo `lustro` (0 fosco, 1 envernizado) deixa olhos e óculos brilhantes no mesmo material.
let matMassinha, matClaraoBranco, matClaraoVermelho;
function materiais() {
  if (matMassinha) return;
  matMassinha = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0 });
  matMassinha.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float lustro;\nvarying float vLustro;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLustro = lustro;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLustro;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.16, vLustro);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float contorno = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
        totalEmissiveRadiance += diffuseColor.rgb * contorno * contorno * contorno * 0.28;`);
  };
  matClaraoBranco = new THREE.MeshBasicMaterial({ color: 0xffffff });
  matClaraoVermelho = new THREE.MeshBasicMaterial({ color: 0xff4a36 });
}

// ---------------------------------------------------------------- formas
// Almofada: esfera "quadrada" (n = 2 elipsoide, n maior = caixa arredondada). `afina` alarga (+) ou estreita (-) o topo.
function almofada(a, b, c, n = 2, seg = 16, afina = 0) {
  const g = new THREE.SphereGeometry(1, seg, Math.max(6, Math.round(seg * 0.7)));
  const p = g.attributes.position, nn = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = (Math.abs(x) ** n + Math.abs(y) ** n + Math.abs(z) ** n) ** (-1 / n);
    const X = x * k, Y = y * k, Z = z * k, f = 1 + afina * Y;
    p.setXYZ(i, X * a * f, Y * b, Z * c * f);
    const gx = Math.sign(X) * Math.abs(X) ** (n - 1) / a, gy = Math.sign(Y) * Math.abs(Y) ** (n - 1) / b, gz = Math.sign(Z) * Math.abs(Z) ** (n - 1) / c;
    const l = Math.hypot(gx, gy, gz) || 1;
    nn.setXYZ(i, gx / l, gy / l, gz / l);
  }
  return g;
}

// Tubo macio por pontos; seção elíptica de meias-medidas ra(t) (lateral) e rb(t); pontas arredondadas.
function tubo(pts, ra, rb = ra, n = 10, m = 8, lateral = [1, 0, 0], ponta = 0.12) {
  const curva = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const comp = curva.getLength(), fa = typeof ra === 'function' ? ra : () => ra, fb = typeof rb === 'function' ? rb : () => rb;
  const cap = (t) => { const d = Math.min(t, 1 - t) / ponta; return d >= 1 ? 1 : Math.sqrt(Math.max(0, 1 - (1 - d) ** 2)); };
  const ts = [0, ponta * 0.08, ponta * 0.35];
  for (let i = 0; i <= n; i++) ts.push(mistura(ponta, 1 - ponta, i / n));
  ts.push(1 - ponta * 0.35, 1 - ponta * 0.08, 1);
  const pos = [], nor = [], uv = [], idx = [], P = new THREE.Vector3(), T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3();
  for (const t of ts) {
    curva.getPointAt(t, P); curva.getTangentAt(t, T);
    A.set(...lateral).addScaledVector(T, -T.dot(A.set(...lateral))).normalize(); B.crossVectors(T, A);
    const e = 0.01, t0 = Math.max(0, t - e), t1 = Math.min(1, t + e), a = fa(t) * cap(t), b = fb(t) * cap(t);
    const inc = limitar((fb(t1) * cap(t1) - fb(t0) * cap(t0)) / ((t1 - t0) * comp), -4, 4);
    for (let j = 0; j <= m; j++) {
      const w = (j / m) * 2 * PI, c = Math.cos(w), s = Math.sin(w);
      pos.push(P.x + A.x * a * c + B.x * b * s, P.y + A.y * a * c + B.y * b * s, P.z + A.z * a * c + B.z * b * s);
      N.set(0, 0, 0).addScaledVector(A, c * b).addScaledVector(B, s * a);
      if (N.lengthSq() < 1e-12) N.addScaledVector(A, c).addScaledVector(B, s);
      N.normalize().addScaledVector(T, -inc).normalize();
      nor.push(N.x, N.y, N.z); uv.push(t, j / m);
    }
  }
  for (let i = 0; i < ts.length - 1; i++) for (let j = 0; j < m; j++) {
    const q = i * (m + 1) + j, r = q + m + 1;
    idx.push(q, q + 1, r, r, q + 1, r + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// Correia num plano inclinado que passa por O, colada por fora dos elipsoides dados ({c, r}).
const raioAte = (d, O, corpos) => {
  let maior = 0;
  for (const { c, r } of corpos) {
    let qa = 0, qb = 0, qc = -1;
    for (let k = 0; k < 3; k++) { const dd = d[k] / r[k], oo = (O[k] - c[k]) / r[k]; qa += dd * dd; qb += 2 * dd * oo; qc += oo * oo; }
    const D = qb * qb - 4 * qa * qc;
    if (D > 0) maior = Math.max(maior, (-qb + Math.sqrt(D)) / (2 * qa));
  }
  return maior;
};
function planoCorreia(O, incl, corpos) { // devolve f(ang) -> ponto na superfície e vetor largura
  const U = [Math.cos(incl), Math.sin(incl), 0], L = [-Math.sin(incl), Math.cos(incl), 0];
  return (w, folga = 0) => {
    const d = [U[0] * Math.cos(w), U[1] * Math.cos(w), Math.sin(w)], R = raioAte(d, O, corpos) + folga;
    return { p: [O[0] + d[0] * R, O[1] + d[1] * R, O[2] + d[2] * R], d, L };
  };
}
function correia(f, larg, esp, n = 36) {
  const perfil = [[-1, -0.6], [-1, 0.6], [-0.8, 1], [0.8, 1], [1, 0.6], [1, -0.6]];
  const pos = [], idx = [], uv = [];
  for (let i = 0; i < n; i++) for (const [l, e] of perfil) {
    const q = f((i / n) * 2 * PI, e * esp);
    pos.push(q.p[0] + q.L[0] * l * larg, q.p[1] + q.L[1] * l * larg, q.p[2] + q.L[2] * l * larg); uv.push(0, 0);
  }
  const m = perfil.length;
  for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) {
    const a = i * m + j, b = ((i + 1) % n) * m + j;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- montagem do esqueleto
// ossos: { nome: [pai|null, x, y, z] } em posição absoluta de repouso.
class Oficina {
  constructor(ossos, quente) {
    this.quente = quente;
    this.ossos = ossos; this.nomes = Object.keys(ossos); this.pecas = [];
  }
  // Peça presa a um osso; `p` é relativo ao osso. op: { r: rotação, lustro, luz: escurecimento de baixo, corDe(t): cor pela uv.x }
  poe(osso, geo, cor, p = [0, 0, 0], op = {}) {
    const g = geo, o = this.ossos[osso], n = g.attributes.position.count, i = this.nomes.indexOf(osso);
    const M = new THREE.Matrix4().compose(new THREE.Vector3(o[1] + p[0], o[2] + p[1], o[3] + p[2]),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(op.r || [0, 0, 0]))), new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(M);
    const c = new THREE.Color(cor), c2 = op.cor2 && new THREE.Color(op.cor2), cv = new Float32Array(n * 3), ix = new Uint8Array(n * 4), pe = new Float32Array(n * 4);
    const baixo = op.baixo ?? 0.18, k = new THREE.Color();
    for (let v = 0; v < n; v++) {
      const t = g.attributes.uv.getX(v);
      k.copy(c2 && op.quando(t, g.attributes.position, v) ? c2 : c);
      const f = 1 - baixo * (0.5 - 0.5 * g.attributes.normal.getY(v)); // oclusão falsa: por baixo é mais escuro
      cv[v * 3] = k.r * f; cv[v * 3 + 1] = k.g * f; cv[v * 3 + 2] = k.b * f ** (this.quente ? 1.2 : 0.8); // sombra quente no pelo, azulada na porcelana
      if (op.cadeia) { // corrente de ossos ao longo do tubo, com pesos suaves
        const q = limitar(t * op.cadeia.length - 0.5, 0, op.cadeia.length - 1), a = Math.floor(q), b = Math.min(a + 1, op.cadeia.length - 1);
        ix[v * 4] = this.nomes.indexOf(op.cadeia[a]); ix[v * 4 + 1] = this.nomes.indexOf(op.cadeia[b]);
        pe[v * 4] = 1 - (q - a); pe[v * 4 + 1] = q - a;
      } else { ix[v * 4] = i; pe[v * 4] = 1; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(cv, 3));
    g.setAttribute('lustro', new THREE.BufferAttribute(new Float32Array(n).fill(op.lustro || 0), 1));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(ix, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(pe, 4));
    this.pecas.push(g);
    return this;
  }
  fechar(raioLimite, alturaLimite) {
    const geo = mergeGeometries(this.pecas.map((g) => { g.deleteAttribute('uv'); return g; }));
    this.pecas.forEach((g) => g.dispose()); this.pecas = null;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, alturaLimite, 0), raioLimite);
    const inversas = this.nomes.map((n) => { const o = this.ossos[n]; return new THREE.Matrix4().makeTranslation(-o[1], -o[2], -o[3]); });
    return { geo, ossos: this.ossos, nomes: this.nomes, inversas };
  }
}

function instanciar(molde, nome) {
  materiais();
  const malha = new THREE.SkinnedMesh(molde.geo, matMassinha), b = {}, lista = [];
  for (const n of molde.nomes) {
    const [pai, x, y, z] = molde.ossos[n], o = new THREE.Bone(), q = molde.ossos[pai];
    o.name = n; o.position.set(x - (q ? q[1] : 0), y - (q ? q[2] : 0), z - (q ? q[3] : 0));
    o.userData.x = o.position.x; o.userData.y = o.position.y; o.userData.z = o.position.z;
    (pai ? b[pai] : malha).add(o); b[n] = o; lista.push(o);
  }
  malha.bind(new THREE.Skeleton(lista, molde.inversas), new THREE.Matrix4());
  malha.boundingSphere = molde.geo.boundingSphere; // folgada: evita recalcular pelos ossos
  malha.castShadow = malha.receiveShadow = true;
  const grupo = new THREE.Group(); grupo.name = nome; grupo.add(malha);
  return { grupo, malha, b, lista };
}
function repouso(lista) {
  for (const o of lista) { o.position.set(o.userData.x, o.userData.y, o.userData.z); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); }
}

// ================================================================ MACACO
const PELO = '#b8611f', PELO_ESC = '#7a3a12', CREME = '#ffe2ae', ROSA = '#f7a883', VERM = '#ee2430', VERM_ESC = '#c01426', PRETO = '#17110f', OURO = '#ffc42e', COURO = '#5a3218';
const MANTO = '#ff9a12', MANTO_ESC = '#d9620c', FAIXA_PANO = '#f4ead6', CONTA = '#7a1f16';
const RABO = ['rabo1', 'rabo2', 'rabo3', 'rabo4', 'rabo5'], FITA_E = ['fitaE1', 'fitaE2', 'fitaE3'], FITA_D = ['fitaD1', 'fitaD2', 'fitaD3'];
let moldeMacaco;
function fazerMacaco() {
  const of = new Oficina({
    raiz: [null, 0, 0, 0],
    pernaE: ['raiz', 0.135, 0.3, 0], pernaD: ['raiz', -0.135, 0.3, 0],
    corpo: ['raiz', 0, 0.32, 0],
    bracoE: ['corpo', 0.22, 0.63, 0], bracoD: ['corpo', -0.22, 0.63, 0.02],
    cabeca: ['corpo', 0, 0.68, 0],
    olhos: ['cabeca', 0, 1.0, 0.3], xis: ['cabeca', 0, 1.0, 0.3], sobr: ['cabeca', 0, 1.1, 0.33],
    saia: ['corpo', 0, 0.4, 0],
    rabo1: ['corpo', 0, 0.4, -0.17], rabo2: ['rabo1', 0, 0.33, -0.4], rabo3: ['rabo2', 0, 0.46, -0.64], rabo4: ['rabo3', 0, 0.71, -0.72], rabo5: ['rabo4', 0, 0.9, -0.6],
    fitaE1: ['cabeca', 0.03, 1.1, -0.36], fitaE2: ['fitaE1', 0.09, 1.09, -0.5], fitaE3: ['fitaE2', 0.14, 1.04, -0.64],
    fitaD1: ['cabeca', -0.03, 1.1, -0.36], fitaD2: ['fitaD1', -0.08, 1.05, -0.48], fitaD3: ['fitaD2', -0.12, 0.97, -0.58],
  }, true);
  // Tronco e barriga
  const T = { c: [0, 0.48, 0], r: [0.25, 0.27, 0.215] }, B = { c: [0, 0.465, 0.05], r: [0.185, 0.215, 0.2] };
  // Manto xaolin: cobre o ombro esquerdo e deixa o direito (o da arma) de fora. O colar esconde a divisa.
  const coberto = { cor2: MANTO, quando: (_, p, v) => p.getY(v) - 0.5 < 0.877 * p.getX(v) };
  of.poe('corpo', almofada(...T.r, 2.15, 48), PELO, [0, 0.16, 0], coberto);
  of.poe('corpo', almofada(...B.r, 2.1, 44), CREME, [0, 0.145, 0.05], coberto);
  // Colar de contas de monge, cruzado como bandoleira
  const plano = planoCorreia([0, 0.5, 0], 0.72, [T, B]);
  const gola = correia(plano, 0.05, 0.014); gola.translate(0, -0.32, 0);
  of.poe('corpo', gola, MANTO_ESC);
  for (let i = 0; i < 20; i++) {
    const w = (i / 20) * 2 * PI, q = plano(w, 0.03), grande = i % 5 === 0;
    if (Math.abs(Math.cos(w)) > 0.95) continue;
    of.poe('corpo', almofada(grande ? 0.05 : 0.041, grande ? 0.05 : 0.041, grande ? 0.05 : 0.041, 2, 10), grande ? OURO : CONTA, [q.p[0], q.p[1] - 0.32, q.p[2]], { lustro: 0.7 });
  }
  // Saia do manto, faixa na cintura e nó com pontas
  const barra = [[0.215, 0.05], [0.262, 0.0], [0.29, -0.08], [0.325, -0.165], [0.33, -0.18], [0.3, -0.175], [0.25, -0.06]].map((p) => new THREE.Vector2(...p));
  const saia = new THREE.LatheGeometry(barra.reverse(), 36), ps = saia.attributes.position;
  for (let v = 0; v < ps.count; v++) { // pregas
    const x = ps.getX(v), z = ps.getZ(v), f = 1 + 0.05 * limitar(-ps.getY(v) / 0.18, 0, 1) * Math.cos(Math.atan2(x, z) * 9);
    ps.setX(v, x * f); ps.setZ(v, z * f * 0.95);
  }
  saia.computeVertexNormals();
  of.poe('saia', saia, MANTO, [0, 0, 0], { baixo: 0.3 });
  of.poe('saia', new THREE.TorusGeometry(0.236, 0.042, 10, 32).rotateX(PI / 2).scale(1, 1.15, 0.93), VERM, [0, 0.03, 0.005]);
  of.poe('saia', almofada(0.06, 0.05, 0.04, 2.2, 12), VERM, [0.11, 0.03, 0.235]);
  for (const [x, c] of [[0.1, VERM], [0.155, VERM_ESC]]) of.poe('saia', tubo([[x, 0.02, 0.245], [x + 0.01, -0.08, 0.3], [x + 0.02, -0.19, 0.33]], 0.032, 0.012, 5, 8, [1, 0, 0], 0.08), c);
  // Pernas e pezões
  for (const [n, s] of [['pernaE', 1], ['pernaD', -1]]) {
    of.poe(n, tubo([[0, 0.04, 0], [0, -0.1, 0.01], [0, -0.24, 0]], 0.092, 0.092, 10, 12, [1, 0, 0], 0.3), MANTO_ESC, [0, 0, 0], { cor2: FAIXA_PANO, quando: (t) => t > 0.4 });
    for (const y of [-0.12, -0.17]) of.poe(n, new THREE.TorusGeometry(0.091, 0.012, 6, 18).rotateX(PI / 2), COURO, [0, y, 0.01]); // ataduras
    of.poe(n, almofada(0.105, 0.065, 0.16, 2.2, 14), CREME, [s * 0.015, -0.235, 0.06], { r: [0, s * 0.18, 0] });
    for (let d = -1; d <= 1; d++) of.poe(n, almofada(0.036, 0.036, 0.042, 2, 8), CREME, [s * 0.045 + d * 0.058, -0.24, 0.195 - Math.abs(d) * 0.018]);
  }
  // Braço esquerdo pendurado; direito esticado à frente, longe o bastante para aparecer de cima
  of.poe('bracoE', tubo([[-0.03, 0.02, 0], [0.09, -0.08, 0.02], [0.13, -0.24, 0.05]], 0.07, 0.07, 10, 12, [0, 0, 1], 0.2), PELO, [0, 0, 0], { cor2: FAIXA_PANO, quando: (t) => t > 0.66 });
  of.poe('bracoE', tubo([[-0.04, 0.03, 0], [0.07, -0.05, 0.015], [0.115, -0.15, 0.03]], (t) => 0.082 + 0.03 * t, undefined, 6, 14, [0, 0, 1], 0.12), MANTO);
  of.poe('bracoE', almofada(0.082, 0.085, 0.082, 2, 14), CREME, [0.14, -0.29, 0.06]);
  of.poe('bracoE', almofada(0.034, 0.05, 0.034, 2, 8), CREME, [0.085, -0.28, 0.12], { r: [0.4, 0, -0.5] });
  of.poe('bracoD', tubo([[0.05, -0.01, -0.02], [-0.07, -0.03, 0.14], [-0.12, 0.0, 0.32], [-0.12, 0.02, 0.47]], 0.07, 0.07, 8, 12, [1, 0, 0], 0.14), PELO);
  of.poe('bracoD', tubo([[-0.12, 0.012, 0.385], [-0.12, 0.018, 0.45]], 0.083, 0.083, 2, 14, [1, 0, 0], 0.25), VERM); // munhequeira
  of.poe('bracoD', almofada(0.085, 0.08, 0.085, 2.2, 14), CREME, [-0.12, 0.02, 0.52]);
  // Cabeção
  const C = [0, 0.29, 0]; // centro da cabeça em relação ao osso (y absoluto 0,97)
  of.poe('cabeca', almofada(0.375, 0.325, 0.335, 2.15, 40), PELO, C, { cor2: '#c57030', quando: (_, p, v) => p.getY(v) > 1.11 + 0.1 * p.getZ(v) }); // topo raspado
  for (const s of [1, -1]) {
    of.poe('cabeca', almofada(0.165, 0.17, 0.07, 2.1, 20), PELO, [s * 0.42, 0.35, -0.03], { r: [-0.35, s * 0.25, 0] });
    of.poe('cabeca', almofada(0.112, 0.118, 0.05, 2.1, 16), ROSA, [s * 0.43, 0.362, 0.008], { r: [-0.35, s * 0.25, 0] });
    of.poe('cabeca', almofada(0.165, 0.165, 0.13, 2.1, 20), CREME, [s * 0.118, 0.315, 0.225], { r: [0, s * 0.35, 0] });
    of.poe('cabeca', almofada(0.04, 0.027, 0.012, 2, 12), '#ff9d78', [s * 0.155, 0.2, 0.357], { r: [0, s * 0.62, 0] }); // bochecha
    // Olhos: branco, íris, brilhos
    of.poe('olhos', almofada(0.088, 0.105, 0.045, 2.1, 20), '#ffffff', [s * 0.118, 0, 0.032], { r: [-0.05, s * 0.22, 0], lustro: 0.8, baixo: 0.05 });
    of.poe('olhos', almofada(0.066, 0.082, 0.026, 2, 18), PRETO, [s * 0.104, -0.008, 0.061], { r: [-0.05, s * 0.2, 0], lustro: 1 });
    of.poe('olhos', almofada(0.025, 0.029, 0.012, 2, 10), '#ffffff', [s * 0.104 + 0.022, 0.026, 0.083], { baixo: 0 });
    of.poe('olhos', almofada(0.011, 0.012, 0.008, 2, 8), '#ffffff', [s * 0.104 - 0.022, -0.036, 0.084], { baixo: 0 });
    of.poe('sobr', tubo([[s * 0.022, -0.012, 0.045], [s * 0.11, 0.035, 0.04], [s * 0.215, 0.062, -0.015]], (t) => 0.031 - t * 0.01, 0.024, 5, 10, [0, 1, 0], 0.2), '#3b1c0c');
    for (const r of [0.8, -0.8]) of.poe('xis', almofada(0.022, 0.095, 0.02, 2.5, 8), PRETO, [s * 0.12, 0, 0.055], { r: [0, 0, r] });
  }
  of.poe('cabeca', almofada(0.2, 0.128, 0.155, 2.15, 24), '#ffebc4', [0, 0.18, 0.27]); // focinho
  of.poe('cabeca', almofada(0.052, 0.032, 0.026, 2, 12), '#4a1f12', [0, 0.258, 0.412], { lustro: 0.9, r: [-0.45, 0, 0] });
  of.poe('cabeca', tubo([[-0.085, 0.158, 0.41], [-0.02, 0.136, 0.426], [0.06, 0.15, 0.42], [0.118, 0.193, 0.39]], 0.011, 0.011, 8, 6, [0, 0, 1], 0.08), '#5a1f14'); // sorriso torto
  of.poe('cabeca', tubo([[0.062, 0.16, 0.412], [0.066, 0.118, 0.418]], (t) => 0.017 * (1 - t * 0.75), 0.008, 3, 8, [1, 0, 0], 0.1), '#ffffff', [0, 0, 0]); // presinha
  // Faixa: anel que acompanha a curva da cabeça
  const perfil = [];
  for (let i = 0; i <= 8; i++) {
    const h = mistura(0.075, 0.2, i / 8), cos = Math.sqrt(1 - (h / 0.325) ** 2), borda = i === 0 || i === 8 ? -0.03 : i === 1 || i === 7 ? 0.05 : 0.068;
    perfil.push(new THREE.Vector2(cos + borda, h));
  }
  const faixa = new THREE.LatheGeometry(perfil, 40); faixa.scale(0.378, 1, 0.345);
  of.poe('cabeca', faixa, VERM, C, { r: [-0.1, 0, 0] });
  of.poe('cabeca', almofada(0.062, 0.055, 0.045, 2.2, 12), VERM, [0, 0.42, -0.355]);
  // Cabeça raspada de monge, com as seis marcas
  for (const x of [-0.06, 0.06]) for (const z of [0.105, 0.01, -0.085]) {
    const y = 0.29 + 0.325 * (1 - Math.abs(x / 0.375) ** 2.15 - Math.abs(z / 0.335) ** 2.15) ** (1 / 2.15);
    of.poe('cabeca', almofada(0.02, 0.006, 0.02, 2, 10), '#5a2a0e', [x, y, z], { r: [z * 1.1, 0, -x], baixo: 0 });
  }
  // Rabo e pontas da faixa: correntes de ossos
  const pAbs = (n) => { const o = of.ossos[n], r = of.ossos.raiz; return [o[1] - r[1], o[2] - r[2], o[3] - r[3]]; };
  const rabo = tubo([[0, 0.42, -0.1], pAbs('rabo2'), pAbs('rabo3'), pAbs('rabo4'), pAbs('rabo5'), [0.02, 0.93, -0.44], [0.05, 0.84, -0.35]], (t) => 0.054 + 0.014 * suave((t - 0.6) / 0.3), undefined, 26, 10, [1, 0, 0], 0.07);
  of.poe('raiz', rabo, PELO, [0, 0, 0], { cadeia: RABO, cor2: CREME, quando: (t) => t > 0.8 });
  const larg = (t) => 0.036 + 0.03 * t;
  of.poe('raiz', tubo([pAbs('fitaE1'), pAbs('fitaE2'), pAbs('fitaE3'), [0.19, 0.99, -0.78]], larg, 0.013, 9, 8, [0.6, 0.8, 0], 0.05), VERM, [0, 0, 0], { cadeia: FITA_E });
  of.poe('raiz', tubo([pAbs('fitaD1'), pAbs('fitaD2'), pAbs('fitaD3'), [-0.17, 0.88, -0.68]], larg, 0.013, 9, 8, [-0.6, 0.8, 0], 0.05), VERM_ESC, [0, 0, 0], { cadeia: FITA_D });
  return of.fechar(2, 0.7);
}

// `molde`: outro modelo com os mesmos nomes de ossos (ver macacos.js); sem ele, o do jogo.
export function criarMacaco(molde) {
  molde ??= moldeMacaco ??= fazerMacaco();
  materiais();
  const matBase = molde.material || matMassinha;
  const vento = molde.vento || 0; // levanta as pontas de pano
  const { grupo, malha, b, lista } = instanciar(molde, 'macaco');
  const mao = new THREE.Object3D(); mao.name = 'mao';
  mao.position.set(-0.12, 0.03, 0.55); b.bracoD.add(mao);
  const rabo = RABO.map((n) => b[n]), fitas = [FITA_E.map((n) => b[n]), FITA_D.map((n) => b[n])];
  const pelos = molde.pelagem ? molde.pelagem(malha) : null;
  let rel = 0, fase = 0, v = 0, recuo = 0, tranco = 0, clarao = 0, pisca = 2, mortoAntes = false, cor = 0, ar = 0, arco = 0;

  function reiniciar() {
    rel = fase = v = recuo = tranco = clarao = cor = ar = arco = 0; pisca = 2; mortoAntes = false;
    malha.material = matBase; repouso(lista); b.xis.scale.setScalar(0.0001);
  }

  function animar(dt, e) {
    const morto = !!e.morto;
    if (mortoAntes && !morto) reiniciar();
    mortoAntes = morto;
    rel += dt;
    v += ((morto ? 0 : limitar(e.vel || 0, 0, 1)) - v) * (1 - Math.exp(-12 * dt));
    fase += dt * 12.5 * (1 + 0.45 * cor) * (0.35 + 0.65 * v) * (v > 0.02 ? 1 : 0);
    if (e.atirou) recuo = 1;
    if (e.dano) { tranco = 1; clarao = 0.09; }
    recuo *= Math.exp(-15 * dt); tranco *= Math.exp(-7 * dt); clarao -= dt;
    malha.material = clarao > 0 ? matClaraoBranco : matBase;
    pelos?.animar(dt, v * (1 + 0.5 * cor), b.raiz.position.y, grupo.rotation.y, clarao > 0);

    const s = Math.sin(fase), pulo = Math.abs(s), par = 1 - v, resp = Math.sin(rel * 2.6);
    const sacode = Math.sin(rel * 48) * tranco;
    // Raiz: pulinho com squash & stretch
    const sy = 1 + v * (0.17 * pulo - 0.1) + par * 0.018 * resp - 0.2 * tranco, sx = 1 / Math.sqrt(sy);
    b.raiz.position.set(0, v * 0.15 * pulo, -0.05 * recuo - 0.1 * tranco);
    b.raiz.rotation.set(0, 0, v * 0.07 * Math.cos(fase) + 0.14 * sacode);
    b.raiz.scale.set(sx, sy, sx);
    // Tronco inclina para correr; o braço da arma compensa e fica sempre nivelado
    const incl = 0.17 * v - 0.12 * recuo - 0.25 * tranco;
    b.corpo.rotation.set(incl, 0.1 * v * Math.cos(fase), 0);
    b.cabeca.rotation.set(-0.12 * v - 0.08 * recuo + par * 0.025 * resp + 0.2 * tranco, -0.08 * v * Math.cos(fase) + par * 0.12 * Math.sin(rel * 0.7), par * 0.05 * Math.sin(rel * 1.1) - v * 0.05 * Math.cos(fase));
    b.bracoD.rotation.set(-incl - 0.38 * recuo + par * 0.02 * resp, -0.1 * v * Math.cos(fase), 0);
    b.bracoD.position.z = b.bracoD.userData.z - 0.11 * recuo;
    b.bracoE.rotation.set(0.95 * v * Math.cos(fase) - 0.1 * par * resp, 0, 0.28 * v + 0.06 * par * (1 + resp) + 0.7 * tranco);
    b.pernaE.rotation.x = -1.0 * v * Math.cos(fase); b.pernaD.rotation.x = 1.0 * v * Math.cos(fase);
    b.pernaE.position.y = b.pernaE.userData.y + 0.05 * v * Math.max(0, s); b.pernaD.position.y = b.pernaD.userData.y + 0.05 * v * Math.max(0, -s);
    // Rabo e fita
    const agita = 0.16 + 0.12 * v;
    for (let i = 0; i < rabo.length; i++) {
      rabo[i].rotation.set(0.1 * v * Math.sin(fase * 2 - i * 0.7) - 0.05 * v, agita * Math.sin(rel * (2.6 + 5 * v) - i * 0.75), agita * 0.7 * Math.sin(rel * (2.6 + 5 * v) - i * 0.75 - 0.4));
    }
    for (let f = 0; f < 2; f++) for (let i = 0; i < 3; i++) {
      const w = rel * (3 + 13 * v) - i * 1.1 + f * 1.7;
      fitas[f][i].rotation.set((i === 0 ? 0.28 * v - 0.4 * par + vento : -0.12 * par + vento * 0.15) + (0.08 + 0.22 * v) * Math.sin(w), (0.05 + 0.16 * v) * Math.sin(w * 0.8 + 1), 0);
    }
    // Piscar de olhos; franze ao atirar
    pisca -= dt;
    if (pisca < -0.13) pisca = 1.6 + ((rel * 7.31) % 1) * 2.6;
    const fecho = pisca < 0 ? Math.abs(pisca + 0.065) / 0.065 : 1;
    b.olhos.scale.set(1, Math.max(0.08, fecho * (1 - 0.32 * recuo) * (1 - 0.6 * tranco)), 1);
    b.sobr.position.y = b.sobr.userData.y - 0.022 * recuo - 0.025 * (1 - fecho) + 0.05 * tranco;
    b.sobr.rotation.z = 0.05 * Math.sin(rel * 0.9);
    b.xis.scale.setScalar(0.0001);

    // Corrida: corpo lançado à frente, braço livre para trás, passada larga
    cor += ((morto ? 0 : e.corrida || 0) - cor) * (1 - Math.exp(-10 * dt));
    b.saia.rotation.set(0.12 * v * Math.sin(fase * 2) - incl * 0.6, 0, 0.05 * v * s);
    b.saia.scale.set(1 + 0.06 * v * pulo, 1, 1 + 0.06 * v * pulo);
    if (cor > 0.01) {
      b.corpo.rotation.x += 0.28 * cor; b.cabeca.rotation.x -= 0.24 * cor; b.bracoD.rotation.x -= 0.28 * cor;
      b.bracoE.rotation.x = mistura(b.bracoE.rotation.x, 1.35 + 0.12 * s, cor); b.bracoE.rotation.z = mistura(b.bracoE.rotation.z, 0.35, cor);
      b.pernaE.rotation.x *= 1 + 0.25 * cor; b.pernaD.rotation.x *= 1 + 0.25 * cor;
      b.sobr.position.y -= 0.012 * cor;
    }
    // Salto xaolin: arco com a voadora (perna esquerda esticada, direita recolhida) e o manto aberto
    const noAr = !morto && e.salto >= 0;
    if (noAr) arco = e.salto;
    ar += ((noAr ? 1 : 0) - ar) * (1 - Math.exp(-(noAr ? 24 : 16) * dt));
    if (ar > 0.01) {
      const alt = noAr ? 4 * arco * (1 - arco) : 0, est = noAr ? 1 + 0.16 * Math.sin(Math.min(1, arco * 2.2) * PI) : 1 - 0.3 * ar;
      b.raiz.position.y = mistura(b.raiz.position.y, alt * CFG.salto.altura / CFG.jogador.escala, noAr ? 1 : ar * 0.2);
      b.raiz.scale.set(1 / Math.sqrt(est), est, 1 / Math.sqrt(est));
      b.raiz.rotation.z = mistura(b.raiz.rotation.z, 0, ar);
      b.pernaE.rotation.set(mistura(b.pernaE.rotation.x, -1.5, ar), 0, 0.12 * ar);
      b.pernaD.rotation.set(mistura(b.pernaD.rotation.x, 0.85, ar), 0, -0.4 * ar);
      b.pernaD.position.y += 0.1 * ar;
      b.bracoE.rotation.set(mistura(b.bracoE.rotation.x, -0.3, ar), 0, mistura(b.bracoE.rotation.z, 1.75, ar));
      b.saia.scale.set(1 + 0.22 * ar, 1 - 0.2 * ar, 1 + 0.22 * ar);
      for (let f = 0; f < 2; f++) fitas[f][0].rotation.x += 0.5 * ar * (1 - 2 * arco);
    } else { b.pernaE.rotation.z = b.pernaD.rotation.z = 0; }

    if (morto) { // salta girando, cai de costas, quica, perninhas para cima
      const tm = e.tempoMorto || 0, m = suave(tm / 0.12), giro = 1 - (1 - limitar(tm / 0.75, 0, 1)) ** 2, q = quica((tm - 0.3) / 0.75), ar = limitar(tm / 0.62, 0, 1);
      const tremor = Math.exp(-3 * Math.max(0, tm - 0.9)) * Math.sin(tm * 26) * suave((tm - 0.8) / 0.1);
      b.raiz.position.set(0, 0.95 * 4 * ar * (1 - ar) * 0.75 + 0.27 * q, 0.55 * q);
      b.raiz.rotation.set(-PI / 2 * q, giro * PI * 4, 0);
      const am = 1 - 0.22 * Math.exp(-14 * Math.abs(tm - 0.72));
      b.raiz.scale.set(1 / am, 1 / am, am);
      b.corpo.rotation.set(-0.1 * m, 0, 0);
      b.cabeca.rotation.set(0.12 * m, 0, 0.2 * q);
      b.bracoE.rotation.set(-0.3 * q, 0, m * (1.5 + 0.25 * Math.sin(tm * 24) * (1 - q)));
      b.bracoD.rotation.set(0.35 * q, -1.15 * q - 0.3 * m, 0);
      b.pernaE.rotation.set(-0.95 * q + 0.22 * tremor, 0, 0.3 * q); b.pernaD.rotation.set(-0.7 * q - 0.22 * tremor, 0, -0.35 * q);
      for (let i = 0; i < rabo.length; i++) rabo[i].rotation.set(0.42 * q * (i < 1 ? -1 : 0.25), (i < 2 ? 0.55 : 0.2) * q, i === 0 ? 0.9 * q : 0);
      for (let f = 0; f < 2; f++) for (let i = 0; i < 3; i++) fitas[f][i].rotation.set(i === 0 ? -1.3 * q : 0, (f ? -0.35 : 0.35) * q, 0);
      const cruz = suave((tm - 0.15) / 0.12);
      b.olhos.scale.setScalar(Math.max(0.0001, 1 - cruz)); b.xis.scale.setScalar(Math.max(0.0001, cruz));
      b.sobr.position.y = b.sobr.userData.y + 0.02 * m;
    }
  }
  reiniciar();
  return { grupo, mao, animar, reiniciar };
}

// ================================================================ ENGRAVATADOS
const BRANCO = '#fffdfa', PANO = '#f3f2f3', DOBRA = '#b3b6c2', LENTE = '#101116';
const TIPOS = {
  comum: { larg: 1, gravata: '#15161b', largG: 1, passo: 15, inclina: 0.03, salto: 0.035, perna: 0.62 },
  corredor: { larg: 0.8, gravata: '#e8202c', largG: 0.95, passo: 21, inclina: 0.36, salto: 0.09, perna: 1.0 },
  chefe: { larg: 1.32, gravata: '#f5b01c', largG: 1.65, passo: 11, inclina: 0.0, salto: 0.03, perna: 0.5 },
};
const moldes = {};
function fazerEngravatado(tipo) {
  const T = TIPOS[tipo], L = T.larg, corredor = tipo === 'corredor', chefe = tipo === 'chefe';
  const prof = 0.17 * (chefe ? 1.4 : corredor ? 0.86 : 1), ombro = 0.27 * L, quadril = 0.115 * L;
  const of = new Oficina({
    raiz: [null, 0, 0, 0],
    pernaE: ['raiz', quadril, 0.4, 0], pernaD: ['raiz', -quadril, 0.4, 0],
    corpo: ['raiz', 0, 0.4, 0],
    bracoE: ['corpo', ombro, 0.82, 0], bracoD: ['corpo', -ombro, 0.82, 0],
    gravata: ['corpo', 0, 0.86, prof * 0.9], gravata2: ['gravata', 0, 0.7, prof * 0.9 + 0.03], gravata3: ['gravata2', 0, 0.57, prof * 0.9 + 0.03],
    cabeca: ['corpo', 0, 0.9, 0], oculos: ['cabeca', 0, 1.2, 0.27], chapeu: ['cabeca', 0, 1.42, 0],
  });
  // Paletó: ombros largos, cintura marcada (o chefe é um barril)
  of.poe('corpo', almofada(0.225 * L, 0.29, prof, 2.7, 16, chefe ? -0.08 : 0.16), PANO, [0, 0.24, 0], { baixo: 0.26 });
  of.poe('corpo', almofada(0.262 * L, 0.085, prof * 0.86, 2.4, 14), PANO, [0, 0.43, 0]); // ombreiras
  of.poe('corpo', almofada(0.12, 0.06, 0.115, 2.2, 12), BRANCO, [0, 0.51, 0.01]); // colarinho
  const zf = prof * 1.0;
  for (const s of [1, -1]) { // lapelas e abotoadura
    of.poe('corpo', tubo([[s * 0.095, 0.47, zf * 0.62], [s * 0.105, 0.33, zf * 1.06], [s * 0.022, 0.13, zf * 1.05]], (t) => 0.042 * (1 - t * 0.55), 0.014, 5, 7, [1, 0.35 * s, 0], 0.1), BRANCO, [0, 0, 0], { baixo: 0.1 });
    of.poe('corpo', tubo([[s * 0.148, 0.42, zf * 0.78], [s * 0.147, 0.32, zf * 1.02], [s * 0.052, 0.12, zf * 1.03]], 0.009, 0.009, 5, 5, [1, 0, 0], 0.05), DOBRA);
    of.poe('corpo', almofada(0.05 * L, 0.009, 0.012, 2.6, 8), DOBRA, [s * 0.135 * L, 0.1, zf * (chefe ? 0.95 : 0.88)]); // bolso
  }
  for (const y of [0.075, 0.0]) of.poe('corpo', almofada(0.016, 0.016, 0.01, 2, 8), '#8d8f98', [0, y, zf * (y ? 0.97 : 0.86)], { lustro: 0.7 });
  of.poe('corpo', tubo([[0, 0.4, -zf * 0.93], [0, 0.22, -zf * 1.01], [0, 0.0, -zf * 0.8]], 0.008, 0.008, 4, 5, [1, 0, 0], 0.05), DOBRA); // costura das costas
  // Gravata
  const w = T.largG;
  of.poe('gravata', almofada(0.043 * w, 0.038, 0.034, 2.6, 12), T.gravata, [0, 0.035, 0.0], { lustro: 0.25 });
  const lar = (t) => (t < 0.8 ? mistura(corredor ? 0.042 : 0.028, 0.066, t / 0.8) : 0.066 * (1 - (t - 0.8) / 0.2) + 0.004) * w;
  const yG = 0.86, zG = prof * 0.9, zq = prof * 0.2 + zG; // três ossos: a do corredor voa por cima do ombro
  of.poe('raiz', tubo([[0, yG + 0.02, zG + 0.012], [0, yG - 0.14, zq + 0.026], [0, yG - 0.28, zq + 0.03], [0, yG - (chefe ? 0.42 : 0.4), zq + 0.012]], lar, 0.017, 9, 7, [1, 0, 0], 0.03), T.gravata, [0, 0, 0], { lustro: 0.25, cadeia: ['gravata', 'gravata2', 'gravata3'] });
  // Pernas curtas de calça com vinco e sapatos
  for (const [n, s] of [['pernaE', 1], ['pernaD', -1]]) {
    const r = 0.083 * (chefe ? 1.3 : corredor ? 0.88 : 1);
    of.poe(n, tubo([[0, 0.06, 0], [0, -0.14, 0], [0, -0.33, 0]], (t) => r * (1 - 0.1 * t), undefined, 1, 9, [1, 0, 0], 0.14), PANO, [0, 0, 0], { baixo: 0.3 });
    of.poe(n, almofada(0.083 * (chefe ? 1.2 : 1), 0.055, 0.145, 2.4, 12), '#b9bcc6', [s * 0.01, -0.345, 0.05], { r: [0, s * 0.12, 0], lustro: 0.6 });
  }
  // Braços: manga, punho e mão-luva
  for (const [n, s] of [['bracoE', 1], ['bracoD', -1]]) {
    const r = 0.066 * (chefe ? 1.3 : corredor ? 0.88 : 1);
    of.poe(n, tubo([[-s * 0.02, 0.03, 0], [s * 0.035, -0.12, 0], [s * 0.04, -0.29, 0.01]], r, r, 3, 8, [0, 0, 1], 0.2), PANO, [0, 0, 0], { baixo: 0.3 });
    of.poe(n, tubo([[s * 0.04, -0.265, 0.01], [s * 0.04, -0.31, 0.01]], r * 1.08, r * 1.08, 1, 10, [0, 0, 1], 0.2), DOBRA);
    of.poe(n, almofada(r * 1.1, r * 1.15, r * 1.1, 2, 10), BRANCO, [s * 0.04, -0.36, 0.015]);
    of.poe(n, almofada(r * 0.42, r * 0.7, r * 0.42, 2, 8), BRANCO, [s * 0.0, -0.345, 0.07], { r: [0.3, 0, 0] });
  }
  if (chefe) { // maleta preta com ferragens douradas
    const x = -0.045, y = -0.6;
    of.poe('bracoD', almofada(0.075, 0.15, 0.24, 6, 14), '#1b1a20', [x, y, 0.02], { lustro: 0.45 });
    of.poe('bracoD', almofada(0.079, 0.012, 0.243, 6, 12), '#3a3842', [x, y + 0.05, 0.02], { lustro: 0.3 });
    of.poe('bracoD', tubo([[x, y + 0.13, -0.06], [x, y + 0.2, -0.045], [x, y + 0.215, 0.02], [x, y + 0.2, 0.085], [x, y + 0.13, 0.1]], 0.017, 0.017, 8, 8, [1, 0, 0], 0.08), '#1b1a20');
    for (const z of [-0.1, 0.14]) of.poe('bracoD', almofada(0.086, 0.03, 0.026, 4, 8), OURO, [x, y + 0.05, z], { lustro: 0.8 });
  }
  // Cabeça lisa de porcelana
  const R = chefe ? [0.325, 0.315, 0.3] : corredor ? [0.272, 0.318, 0.285] : [0.3, 0.315, 0.29];
  of.poe('cabeca', almofada(...R, 2.25, 22), BRANCO, [0, 0.29, 0], { baixo: 0.24, lustro: 0.35 });
  // Óculos escuros: lentes grandes, ponte, hastes até atrás e reflexo de desenho animado
  for (const s of [1, -1]) {
    const xl = s * R[0] * 0.46, zl = R[2] * 0.87 - 0.27;
    of.poe('oculos', almofada(0.128, 0.092, 0.042, 2.9, 14, 0.08), LENTE, [xl, 0, zl], { r: [-0.04, s * 0.36, -s * 0.06], lustro: 1, baixo: 0 });
    of.poe('oculos', almofada(0.014, 0.046, 0.006, 2.4, 8), '#e9f3ff', [xl - 0.045, 0.022, zl + 0.043 - s * 0.018], { r: [-0.1, s * 0.36, -0.6], baixo: 0 });
    of.poe('oculos', almofada(0.007, 0.03, 0.006, 2.4, 8), '#aebccd', [xl - 0.014, 0.018, zl + 0.043 - s * 0.007], { r: [-0.1, s * 0.36, -0.6], baixo: 0 });
    of.poe('oculos', tubo([[s * R[0] * 0.84, 0.035, zl - 0.05], [s * (R[0] + 0.014), 0.035, -0.27], [s * R[0] * 0.95, 0.005, -0.36]], 0.024, 0.015, 5, 6, [0, 1, 0], 0.08), LENTE, [0, 0, 0], { lustro: 0.8 });
  }
  of.poe('oculos', almofada(0.06, 0.02, 0.026, 2.4, 10), LENTE, [0, 0.035, R[2] * 0.99 - 0.27], { lustro: 1 });
  if (chefe) { // chapéu-coco
    const copa = [[0.0, 0.235], [0.1, 0.228], [0.19, 0.19], [0.245, 0.11], [0.258, 0.02], [0.258, -0.005]].map((p) => new THREE.Vector2(p[0] || 0.0001, p[1])).reverse();
    of.poe('chapeu', new THREE.LatheGeometry(new THREE.SplineCurve(copa).getPoints(9), 24), '#1d1c22', [0, 0.02, 0], { lustro: 0.35 });
    of.poe('chapeu', new THREE.LatheGeometry([[0.25, -0.03], [0.35, -0.02], [0.39, 0.012], [0.392, 0.03], [0.375, 0.034], [0.33, 0.01], [0.25, 0.0]].map((p) => new THREE.Vector2(...p)), 32), '#1d1c22', [0, 0.02, 0], { lustro: 0.35 });
    of.poe('chapeu', new THREE.LatheGeometry([[0.255, 0.0], [0.268, 0.005], [0.268, 0.06], [0.25, 0.065]].map((p) => new THREE.Vector2(...p)), 28), OURO, [0, 0.02, 0], { lustro: 0.4 });
    of.poe('chapeu', almofada(0.262, 0.02, 0.262, 2.2, 14), '#111015', [0, 0.012, 0]); // forro, visto quando o chapéu voa
  }
  return of.fechar(2, 0.75);
}

let semente = 0;
export function criarEngravatado(variante = 'comum') {
  const tipo = TIPOS[variante] ? variante : 'comum', T = TIPOS[tipo], chefe = tipo === 'chefe', corredor = tipo === 'corredor';
  moldes[tipo] ??= fazerEngravatado(tipo);
  const { grupo, malha, b, lista } = instanciar(moldes[tipo], 'engravatado-' + tipo);
  const desvio = (++semente * 2.399) % (2 * PI), lado = semente % 2 ? 1 : -1;
  let rel = desvio, fase = desvio, v = 0, atk = 0, clarao = 0, tranco = 0, mortoAntes = false;

  function reiniciar() {
    rel = fase = desvio; v = atk = clarao = tranco = 0; mortoAntes = false;
    malha.material = matMassinha; repouso(lista);
  }
  function piscar() { clarao = 0.08; tranco = 1; malha.material = matClaraoVermelho; }

  function animar(dt, e) {
    const morto = !!e.morto;
    if (mortoAntes && !morto) reiniciar();
    mortoAntes = morto;
    rel += dt;
    v += ((morto ? 0 : limitar(e.vel || 0, 0, 1)) - v) * (1 - Math.exp(-10 * dt));
    atk += (limitar(e.atacando || 0, 0, 1) - atk) * (1 - Math.exp(-12 * dt));
    fase += dt * T.passo * v; tranco *= Math.exp(-10 * dt);
    if (clarao > 0) { clarao -= dt; if (clarao <= 0) malha.material = matMassinha; }

    // Passinho duro: seno achatado, quase um liga-desliga
    const s = limitar(Math.sin(fase) * 1.7, -1, 1), c = Math.cos(fase), par = 1 - v, resp = Math.sin(rel * 2.2);
    const sy = 1 + v * 0.05 * (Math.abs(c) - 0.5) + 0.01 * par * resp - 0.13 * tranco, sx = 1 / Math.sqrt(sy);
    b.raiz.position.set(0, T.salto * v * Math.abs(c), 0);
    b.raiz.rotation.set(0, 0, (corredor ? 0.05 : 0.1) * v * s);
    b.raiz.scale.set(sx, sy, sx);
    b.corpo.rotation.set(T.inclina * v + 0.12 * atk - 0.3 * tranco, 0.09 * v * s, 0);
    b.cabeca.rotation.set(-0.7 * T.inclina * v - 0.05 * atk + 0.25 * tranco, par * 0.25 * Math.sin(rel * 0.8), -0.12 * v * s);
    b.pernaE.rotation.x = T.perna * v * s; b.pernaD.rotation.x = -T.perna * v * s;
    const treme = Math.sin(rel * 17) * 0.12 * atk, bal = 0.55 * v * s;
    b.bracoE.rotation.set(mistura(corredor ? 0.9 * v + bal : -bal, -1.5 + treme, atk), 0, mistura(0.07, -0.12, atk));
    b.bracoD.rotation.set(chefe ? mistura(bal * 0.35, -1.15 - treme * 2.5, atk) : mistura(corredor ? 0.9 * v - bal : bal, -1.5 - treme, atk), 0, mistura(-0.07, 0.12, atk));
    if (corredor) {
      const onda = Math.sin(rel * 21) * v, k = 1 + 0.55 * v;
      b.gravata.rotation.set(0.1 * v, 0, 1.5 * v + 0.12 * onda); b.gravata.scale.y = k; b.gravata.position.z = b.gravata.userData.z + 0.03 * v;
      b.gravata2.rotation.set(1.3 * v + 0.15 * onda, -0.5 * v, 0); b.gravata2.scale.set(1 + 0.35 * v, 1 + 0.7 * v, 1); b.gravata3.scale.y = 1 + 0.5 * v; b.gravata3.rotation.set(-0.1 * v + 0.35 * Math.sin(rel * 21 - 1.3) * v, -0.7 * v, 0);
    }
    else b.gravata.rotation.set(-0.05 * v * Math.abs(s) - 0.35 * tranco, 0, 0.1 * v * s);
    b.oculos.position.set(0, b.oculos.userData.y + 0.02 * tranco, b.oculos.userData.z); b.oculos.rotation.set(0, 0, 0);
    b.chapeu.position.set(0, b.chapeu.userData.y + 0.02 * v * Math.abs(c) + 0.07 * tranco, 0); b.chapeu.rotation.set(0, 0, 0);

    if (morto) { // braços para o alto, rodopio e queda de tábua; óculos e chapéu saem voando
      const tm = e.tempoMorto || 0, m = suave(tm / 0.09), q = quica((tm - 0.14) / 0.64), ar = limitar(tm / 0.48, 0, 1), giro = 1 - (1 - limitar(tm / 0.55, 0, 1)) ** 2;
      b.raiz.position.set(0, 1.3 * ar * (1 - ar) + 0.17 * (chefe ? 1.35 : 1) * q, 0.45 * q);
      b.raiz.rotation.set(-PI / 2 * q, lado * giro * 2 * PI, 0);
      b.raiz.scale.setScalar(1);
      b.corpo.rotation.set(0, 0, 0); b.cabeca.rotation.set(0.12 * q, 0, lado * 0.25 * q);
      const abana = Math.sin(tm * 38) * 0.35 * (1 - q);
      b.bracoE.rotation.set(-0.15 * m, 0, m * mistura(2.5, 1.35, q) + abana); b.bracoD.rotation.set(-0.15 * m, 0, -m * mistura(2.5, 1.35, q) + abana);
      b.pernaE.rotation.set(-0.35 * q, 0, 0.32 * m); b.pernaD.rotation.set(-0.75 * q, 0, -0.32 * m);
      if (!corredor) b.gravata.rotation.set(-0.9 * m * (1 - 0.75 * q), 0, 0.3 * lado * q);
      // No espaço da cabeça deitada, +Z é para cima
      const f = limitar(tm / 0.8, 0, 1), voo = 4 * f * (1 - f);
      b.oculos.position.set(lado * 0.1 * f, b.oculos.userData.y + 0.22 * f, b.oculos.userData.z + 0.55 * voo + 0.03 * f); b.oculos.rotation.set(-2 * PI * f, 0, lado * 0.45 * f);
      b.chapeu.position.set(-lado * 0.2 * f, b.chapeu.userData.y + 0.3 * f + 0.4 * voo, 0.2 * voo - 0.1 * f); b.chapeu.rotation.set(0.35 * f, lado * 4 * f, -lado * 0.5 * f);
    }
  }
  reiniciar();
  return { grupo, animar, piscar, reiniciar };
}

// Ferramentas de escultura, usadas também por macacos.js
export { Oficina, almofada, tubo, suave, mistura };
