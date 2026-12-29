// Selva procedural infinita: chão, plantas, ruínas, luz, névoa e colisão.
// Tudo nasce da semente + coordenada do bloco. A parte lógica (obstáculos) existe em volta
// do jogador inteiro; a parte visual só existe onde a câmera enxerga, com folga.
// Cada tipo de objeto é UM InstancedMesh global, reescrito quando o conjunto de blocos muda.
import * as THREE from '../vendor/three.module.min.js';
import { mergeVertices } from '../vendor/addons/BufferGeometryUtils.js';
import { CFG } from './config.js';

const TAM = 12;               // lado do bloco
const FOLGA = 5.5;            // margem além da tela (raio de copa + sombra)
const HISTERESE = 5;          // folga extra antes de descartar um bloco visível
const LOGICO_X = 42, LOGICO_Z = 38; // meia-área sempre com obstáculos (inimigos somem a 32)
const VERT = 9, PASSO = TAM / (VERT - 1); // vértices do chão por lado do bloco
const MAX_BLOCOS = 72;        // capacidade do chão
const RAIO_MAX = 1;           // maior raio de obstáculo
const BIOMAS = ['selva', 'bambuzal', 'ruinas', 'brejo'];

// ---------------------------------------------------------------- números
const lim = (v, a, b) => (v < a ? a : v > b ? b : v);
const suave = (a, b, v) => { v = lim((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };

function hash(s, x, z) {
  let h = s ^ Math.imul(x, 0x27d4eb2d) ^ Math.imul(z, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
function sorteador(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const GX = new Float32Array(64), GZ = new Float32Array(64);
for (let i = 0; i < 64; i++) { GX[i] = Math.cos(i / 64 * Math.PI * 2); GZ[i] = Math.sin(i / 64 * Math.PI * 2); }
// Ruído de gradiente 2D, sem período, em torno de [-0,7; 0,7].
function ruido(s, x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = hash(s, xi, zi) & 63, b = hash(s, xi + 1, zi) & 63, c = hash(s, xi, zi + 1) & 63, d = hash(s, xi + 1, zi + 1) & 63;
  const n0 = GX[a] * fx + GZ[a] * fz, n1 = GX[b] * (fx - 1) + GZ[b] * fz;
  const n2 = GX[c] * fx + GZ[c] * (fz - 1), n3 = GX[d] * (fx - 1) + GZ[d] * (fz - 1);
  const p = n0 + (n1 - n0) * u, q = n2 + (n3 - n2) * u;
  return p + (q - p) * v;
}

// ---------------------------------------------------------------- modelagem
// Atributos de todo modelo: position, normal, color e aux = (quanto recebe da cor da instância, quanto balança).
const C = (h) => new THREE.Color(h);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

class Modelo {
  constructor(semente = 1) { this.p = []; this.n = []; this.c = []; this.a = []; this.i = []; this.fino = []; this.rnd = sorteador(semente); }
  // cor: Color ou função (posição, normal) -> Color.  vento: número ou função(posição).
  por(geo, { pos = [0, 0, 0], rot = [0, 0, 0], esc = 1, cor, tinta = 0, vento = 0, amassa = 0, facetado = false, fino = false } = {}) {
    geo = geo.clone();
    geo.deleteAttribute('uv');
    if (amassa) {
      geo.deleteAttribute('normal');
      geo = mergeVertices(geo, 1e-3);
      const P = geo.attributes.position, f = this.rnd() * 50;
      for (let k = 0; k < P.count; k++) {
        const x = P.getX(k), y = P.getY(k), z = P.getZ(k);
        const m = 1 + amassa * (Math.sin(x * 3.1 + f) * Math.cos(z * 2.7 + f * 1.3) + 0.6 * Math.sin(y * 4.3 + x * 2.2 + f * 2));
        P.setXYZ(k, x * m, y * m, z * m);
      }
      geo.computeVertexNormals();
    }
    if (facetado) { if (geo.index) geo = geo.toNonIndexed(); geo.computeVertexNormals(); }
    const e = Array.isArray(esc) ? esc : [esc, esc, esc];
    const m = new THREE.Matrix4().compose(V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(...e));
    geo.applyMatrix4(m);
    const P = geo.attributes.position, N = geo.attributes.normal, base = this.p.length / 3;
    const p = V(), n = V();
    for (let k = 0; k < P.count; k++) {
      p.fromBufferAttribute(P, k); n.fromBufferAttribute(N, k);
      const c = typeof cor === 'function' ? cor(p, n) : cor;
      this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(c.r, c.g, c.b);
      this.a.push(typeof tinta === 'function' ? tinta(p, n) : tinta, typeof vento === 'function' ? vento(p) : vento);
    }
    const I = fino ? this.fino : this.i; // "fino" = detalhe miúdo que não entra no mapa de sombra
    if (geo.index) for (let k = 0; k < geo.index.count; k++) I.push(base + geo.index.getX(k));
    else for (let k = 0; k < P.count; k++) I.push(base + k);
    return this;
  }
  pronto() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aux', new THREE.Float32BufferAttribute(this.a, 2));
    g.setIndex(this.i.concat(this.fino)); g.userData.nSombra = this.i.length;
    return g;
  }
}
const mistura = (a, b, t) => a.clone().lerp(b, lim(t, 0, 1));
const bola = (d = 1) => new THREE.IcosahedronGeometry(1, d);
// Folhinha simples de dois triângulos, ao longo de +Z.
function lasca(comp, larg, cai = 0.1) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -larg, -cai * 0.3, comp * 0.45, 0, -cai, comp, larg, -cai * 0.3, comp * 0.45], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
  return g;
}
const cilindro = (r1, r2, h, l = 7, s = 1, aberto = true) => new THREE.CylinderGeometry(r1, r2, h, l, s, aberto);

// Folha em tira ao longo de +Z, dobrada na nervura. perfil(u) -> meia-largura relativa.
function folha({ comp, larg, segs = 4, sobe = 0.5, cai = 0.6, dobra = 0.25, serra = 0, perfil = (u) => Math.sin(Math.PI * Math.min(1, u * 0.93 + 0.06)) }) {
  const p = [], ix = [], n = serra ? segs * 2 : segs;
  for (let k = 0; k <= n; k++) {
    const u = k / n, w = larg * perfil(u) * (serra && k % 2 ? 1 - serra : 1);
    const y = sobe * u - cai * u * u, z = comp * u * (1 - 0.12 * u), za = serra && k % 2 === 0 ? z + larg * 0.35 : z;
    p.push(-w, y - w * dobra, za, 0, y, z, w, y - w * dobra, za);
    if (k < n) { const b = k * 3; ix.push(b, b + 3, b + 1, b + 1, b + 3, b + 4, b + 1, b + 4, b + 2, b + 2, b + 4, b + 5); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix); g.computeVertexNormals();
  return g;
}
// Cor de folha: nervura clara, borda mais escura, base sombreada.
const corFolha = (claro, escuro, yBase, yTopo) => (p) => mistura(escuro, claro, 0.15 + 0.85 * suave(yBase, yTopo, p.y));

// Copa de espuma: bolotas amassadas cobertas de folhinhas soltas, como árvore de maquete.
function copa(m, bolas, { folhas = 40, tam = 0.3, tinta = 1, ymin, ymax, vento = 0.7 }) {
  const grad = (p, n) => { const k = 0.34 + 0.46 * suave(ymin, ymax, p.y) + 0.3 * lim(n.y, -0.4, 1); return new THREE.Color(k * 1.02, k, k * 0.86); };
  for (const [x, y, z, r, d = 1, ach = 0.82] of bolas) m.por(bola(d), { pos: [x, y, z], esc: [r, r * ach, r], cor: grad, tinta, vento, amassa: 0.07 });
  const total = bolas.reduce((s, b) => s + b[3] * b[3], 0), R = m.rnd;
  for (const [x, y, z, r, , ach = 0.82] of bolas) {
    const q = Math.round(folhas * r * r / total);
    for (let k = 0; k < q; k++) {
      const h = 1 - 1.15 * ((k + 0.5) / q), a = k * 2.399 + x * 5, s = Math.sqrt(Math.max(0, 1 - h * h));
      const nx = Math.cos(a) * s, nz = Math.sin(a) * s, L = tam * (0.75 + R() * 0.6);
      const g = new THREE.BufferGeometry(), w = L * 0.3;
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -L * 0.45, -w, 0.02, -0.02, 0, 0.05, L * 0.95, w, 0.02, -0.02], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
      const o = new THREE.Object3D(); o.position.set(x + nx * r * 1.01, y + h * r * ach * 1.03, z + nz * r * 1.01);
      const nrm = V(nx, h, nz).normalize(), dir = V(Math.cos(a + R() * 2 - 1), -0.35, Math.sin(a + R() * 2 - 1)).projectOnPlane(nrm).addScaledVector(nrm, 0.2).normalize();
      const lado = V().crossVectors(nrm, dir).normalize(), cima = V().crossVectors(dir, lado);
      const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(lado, cima, dir));
      const br = 0.92 + R() * 0.36;
      m.por(g, { pos: o.position.toArray(), rot: [e.x, e.y, e.z], cor: () => { const kk = (0.42 + 0.5 * suave(ymin, ymax, o.position.y) + 0.22 * h) * br; return new THREE.Color(kk * 1.05, kk, kk * 0.78); }, tinta, vento, fino: true });
    }
  }
}
const CASCA = C('#8a5a3a'), CASCA_CL = C('#b98657'), MUSGO = C('#7fb53a'), PEDRA = C('#a9ada3'), PEDRA_ESC = C('#6f7a74');
function tronco(m, h, r, { inclina = 0, lados = 7, cl = CASCA_CL, es = CASCA, vento = 0 } = {}) {
  const g = cilindro(r * 0.62, r, h, lados, 3); g.translate(0, h / 2, 0);
  const P = g.attributes.position;
  for (let k = 0; k < P.count; k++) { const y = P.getY(k) / h, f = 1 + 0.9 * Math.pow(1 - y, 5); P.setXYZ(k, P.getX(k) * f + inclina * y * y, P.getY(k), P.getZ(k) * f); }
  g.computeVertexNormals();
  m.por(g, { cor: (p, n) => mistura(mistura(es, cl, p.y / h + n.x * 0.3), MUSGO, suave(0.7, 0, p.y) * 0.6), vento: (p) => vento * p.y / h });
}
function raizes(m, r, q = 5) {
  for (let k = 0; k < q; k++) {
    const a = k / q * Math.PI * 2 + 0.3, g = new THREE.ConeGeometry(r * 0.42, r * 2.6, 4, 1, true);
    m.por(g, { pos: [Math.cos(a) * r * 1.45, 0.1, Math.sin(a) * r * 1.45], rot: [0, -a, -1.25], cor: (p) => mistura(CASCA, MUSGO, p.y * 1.6) });
  }
}
function cipo(m, x, z, y0, y1, fase) {
  const g = new THREE.PlaneGeometry(0.075, y0 - y1, 1, 3); g.translate(0, (y0 + y1) / 2, 0);
  m.por(g, { pos: [x, 0, z], rot: [0, fase, 0], cor: C('#5f8f35'), vento: (p) => 0.9 * (y0 - p.y) / (y0 - y1) + 0.6 });
  for (let k = 0; k < 4; k++) m.por(lasca(0.34, 0.1, 0.08), { pos: [x, y0 - (k + 0.7) / 4.2 * (y0 - y1), z], rot: [0.5, fase + k * 2.3, 0], cor: C(k % 2 ? '#8fd04a' : '#6fb83f'), vento: 1, fino: true });
}

const MODELOS = {
  // Árvore de copa redonda; a cor da copa vem da instância (verde, rosa, amarela).
  arvore() {
    const m = new Modelo(11); tronco(m, 2.7, 0.3); raizes(m, 0.3);
    for (const [a, l] of [[0.6, 0.9], [2.9, 0.8], [4.6, 0.85]]) m.por(cilindro(0.07, 0.12, l, 5), { pos: [Math.cos(a) * 0.4, 2.35, Math.sin(a) * 0.4], rot: [Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9], cor: CASCA });
    copa(m, [[0, 3.35, 0, 1.15, 2], [0.95, 2.95, 0.35, 0.74], [-0.75, 3.0, 0.72, 0.78], [-0.6, 3.0, -0.85, 0.74], [0.6, 3.15, -0.8, 0.7]], { folhas: 80, tam: 0.34, ymin: 2.2, ymax: 4.3 });
    return m.pronto();
  },
  // Árvore alta em guarda-sol, com cipós pendurados.
  gigante() {
    const m = new Modelo(23); tronco(m, 3.7, 0.4, { inclina: 0.25, cl: C('#c39a72'), es: C('#7a5540') }); raizes(m, 0.44, 6);
    copa(m, [[0.2, 4.15, 0, 1.3, 2, 0.5], [1.4, 3.7, 0.3, 0.85, 1, 0.58], [-0.9, 3.75, 0.95, 0.9, 1, 0.58], [-0.75, 3.8, -1.0, 0.88, 1, 0.58], [0.85, 3.8, -1.05, 0.75, 1, 0.58], [0.55, 3.6, 1.25, 0.72, 1, 0.58]], { folhas: 85, tam: 0.37, ymin: 3.1, ymax: 4.8 });
    for (const [x, z, y] of [[1.9, 0.7, 1.4], [-1.3, 1.5, 1.7], [0.9, 1.75, 1.2], [-1.5, -0.7, 1.9], [1.35, -1.3, 1.8]]) cipo(m, x, z, 3.55, y, x * 3);
    return m.pronto();
  },
  palmeira() {
    const m = new Modelo(5), H = 3.5, g = cilindro(0.13, 0.21, H, 7, 7); g.translate(0, H / 2, 0);
    const P = g.attributes.position;
    for (let k = 0; k < P.count; k++) { const y = P.getY(k) / H, i = Math.round(y * 7), f = i % 2 ? 1.16 : 0.92; P.setXYZ(k, P.getX(k) * f + 0.55 * y * y, P.getY(k), P.getZ(k) * f); }
    g.computeVertexNormals();
    m.por(g, { cor: (p) => mistura(C(Math.round(p.y / H * 7) % 2 ? '#d9ae78' : '#96683f'), MUSGO, suave(0.5, 0, p.y) * 0.5), vento: (p) => 0.5 * p.y / H });
    for (let k = 0; k < 10; k++) {
      const alto = k % 2, L = 1.75 + 0.25 * Math.sin(k * 5);
      m.por(folha({ comp: L, larg: 0.42, segs: 6, sobe: alto ? 0.95 : 0.45, cai: alto ? 1.35 : 1.3, dobra: 0.5, serra: 0.62, perfil: (u) => 0.18 + 0.95 * Math.sin(Math.PI * Math.min(1, u * 0.8 + 0.17)) }), {
        pos: [0.55, H - 0.02, 0], rot: [0, k / 10 * Math.PI * 2, 0], tinta: 1, vento: (p) => 0.5 + 0.8 * Math.hypot(p.x - 0.55, p.z) / L,
        cor: (p) => { const d = Math.hypot(p.x - 0.55, p.z) / L, q = 0.55 + 0.5 * d + (alto ? 0.14 : 0); return new THREE.Color(q * 1.02, q, q * 0.62); } });
    }
    for (let k = 0; k < 4; k++) m.por(bola(0), { pos: [0.55 + Math.cos(k * 1.6) * 0.22, H - 0.16, Math.sin(k * 1.6) * 0.22], esc: 0.15, cor: C(k % 2 ? '#8a5530' : '#a86b3a'), vento: 0.5, fino: true });
    return m.pronto();
  },
  bananeira() {
    const m = new Modelo(8), H = 1.75;
    for (const [x, z, h, e] of [[0, 0, H, 1], [0.42, 0.3, 1.0, 0.62]]) {
      m.por(cilindro(0.11 * e, 0.19 * e, h, 7, 2).translate(0, h / 2, 0), { pos: [x, 0, z], cor: (p) => mistura(C('#a9803f'), C('#b7d65a'), p.y / h), vento: (p) => 0.4 * p.y / h });
      const q = e === 1 ? 8 : 5;
      for (let k = 0; k < q; k++) {
        const L = (1.5 + 0.25 * Math.cos(k * 4)) * e, alto = k % 2;
        m.por(folha({ comp: L, larg: 0.34 * e, segs: 5, sobe: (alto ? 1.25 : 0.8) * e, cai: (alto ? 1.3 : 1.25) * e, dobra: 0.35, perfil: (u) => (u < 0.12 ? 0.12 : Math.pow(Math.sin(Math.PI * Math.min(1, (u - 0.08) * 0.98 + 0.06)), 0.6)) }), {
          pos: [x, h - 0.05, z], rot: [0, k / q * Math.PI * 2 + e, 0], tinta: 1, vento: 0.9,
          cor: (p, n) => { const q2 = 0.72 + 0.28 * alto + 0.3 * (1 - Math.min(1, Math.abs(n.y))); return new THREE.Color(q2 * 1.05, q2, q2 * 0.6); } });
      }
    }
    // cacho: pencas de bananas e o coração roxo
    const cx = 0.1, cz = 0.42;
    m.por(cilindro(0.035, 0.035, 0.7, 4), { pos: [0.05, 1.62, 0.26], rot: [0.9, 0, 0], cor: C('#8fae3f'), vento: 0.4 });
    for (let f = 0; f < 3; f++) for (let k = 0; k < 7; k++) {
      const a = k / 7 * Math.PI * 2 + f * 0.4, r = 0.17 - f * 0.02;
      m.por(new THREE.ConeGeometry(0.058, 0.32, 4, 1), { pos: [cx + Math.cos(a) * r, 1.42 - f * 0.17, cz + Math.sin(a) * r], rot: [Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55], cor: C(f === 2 ? '#ffe04a' : '#ffcf1f'), vento: 0.5, fino: true });
    }
    m.por(bola(1), { pos: [cx, 0.86, cz], esc: [0.1, 0.17, 0.1], cor: C('#a8336b'), vento: 0.5 });
    return m.pronto();
  },
  bambu() {
    const m = new Modelo(31), R = m.rnd;
    for (let k = 0; k < 6; k++) {
      const a = k * 2.4, r = k ? 0.2 + 0.2 * Math.sqrt(k / 7) : 0, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 3 + R() * 1.5, dx = Math.cos(a) * 0.55 * (k ? 1 : 0.2), dz = Math.sin(a) * 0.55 * (k ? 1 : 0.2);
      const segs = 4, g = cilindro(0.055, 0.08, h, 4, segs * 2); g.translate(0, h / 2, 0);
      const P = g.attributes.position, curva = (y) => y * y / (h * h);
      for (let q = 0; q < P.count; q++) { const y = P.getY(q), anel = Math.round(y / h * segs * 2) % 2 === 0; const f = anel ? 1.3 : 0.95; P.setXYZ(q, P.getX(q) * f + dx * curva(y), y, P.getZ(q) * f + dz * curva(y)); }
      g.computeVertexNormals();
      const cor = C(k % 3 === 0 ? '#e3cf5e' : '#b4d451'), no = C('#7d9a35');
      m.por(g, { pos: [x, 0, z], cor: (p) => mistura(Math.round(p.y / h * segs * 2) % 2 === 0 ? no : cor, C('#6d7a35'), suave(0.7, 0, p.y) * 0.6), vento: (p) => 1.1 * curva(p.y) });
      for (let q = 0; q < 13; q++) {
        const y = h * (0.5 + 0.5 * (q / 12)), b = q * 2.1 + k, kk = 0.62 + 0.45 * (y / 4.5) + R() * 0.12;
        m.por(lasca(0.66 + R() * 0.3, 0.1, 0.2), { pos: [x + dx * curva(y), y, z + dz * curva(y)], rot: [0, b, 0], tinta: 1, vento: 1.2, cor: new THREE.Color(kk * 1.05, kk, kk * 0.6) });
      }
    }
    return m.pronto();
  },
  samambaia() {
    const m = new Modelo(3);
    for (let k = 0; k < 8; k++) {
      const alto = k % 3 === 0;
      m.por(folha({ comp: alto ? 0.62 : 0.85, larg: 0.22, segs: 3, sobe: alto ? 0.85 : 0.6, cai: alto ? 0.62 : 0.6, dobra: 0.3, serra: 0.6, perfil: (u) => 0.25 + 0.95 * (1 - u) * Math.min(1, u * 5 + 0.2) }), {
        pos: [0, 0.03, 0], rot: [0, k / 8 * Math.PI * 2, 0], tinta: 1, vento: (p) => p.y * 0.9, cor: (p) => { const d = 0.42 + 0.65 * Math.min(1, Math.hypot(p.x, p.z) / 0.8); return new THREE.Color(d * 1.03, d, d * 0.6); } });
    }
    return m.pronto();
  },
  folhao() { // taioba: folhas em coração, bem gráficas de cima
    const m = new Modelo(4);
    for (let k = 0; k < 7; k++) {
      const a = k / 7 * Math.PI * 2, r = k % 2 ? 0.34 : 0.2, y = k % 2 ? 0.42 : 0.66, e = 0.8 + 0.25 * Math.sin(k * 7);
      m.por(new THREE.PlaneGeometry(0.05, y).translate(0, y / 2, 0), { rot: [r * 0.3, a, 0], cor: C('#8fbf4a'), vento: 0.15 });
      m.por(folha({ comp: 0.72 * e, larg: 0.34 * e, segs: 4, sobe: 0.05, cai: 0.34, dobra: 0.22, perfil: (u) => [0.55, 1, 0.86, 0.5, 0.02][Math.round(u * 4)] }), {
        pos: [Math.sin(a) * r * 0.3, y, Math.cos(a) * r * 0.3], rot: [0, a, 0], tinta: 1, vento: 0.35, cor: (p, n) => { const q = 0.62 + 0.5 * p.y + 0.35 * (1 - n.y); return new THREE.Color(q, q, q * 0.72); } });
    }
    return m.pronto();
  },
  arbusto() {
    const m = new Modelo(6);
    copa(m, [[0, 0.32, 0, 0.5, 1, 0.8], [0.42, 0.22, 0.2, 0.32, 0], [-0.3, 0.22, 0.34, 0.34, 0]], { folhas: 30, tam: 0.24, ymin: 0, ymax: 0.75, vento: 0.2 });
    for (let k = 0; k < 5; k++) { const a = k * 2.4, h = 0.5 + 0.2 * Math.sin(k * 3); m.por(new THREE.OctahedronGeometry(0.062), { pos: [Math.cos(a) * 0.4, h, Math.sin(a) * 0.4], cor: C(k % 2 ? '#ff5a4a' : '#ff8a3a'), vento: 0.2 }); }
    return m.pronto();
  },
  capim() {
    const m = new Modelo(7), p = [], ix = [];
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4, d = 0.03 + 0.022 * k, h = 0.34 - 0.012 * k + 0.07 * ((k * 7) % 5) / 5, x = Math.cos(a) * d, z = Math.sin(a) * d, lx = -Math.sin(a) * 0.036, lz = Math.cos(a) * 0.036, b = p.length / 3;
      p.push(x - lx, 0, z - lz, x + lx, 0, z + lz, x + Math.cos(a) * (0.05 + d * 0.7), h, z + Math.sin(a) * (0.05 + d * 0.7));
      ix.push(b, b + 2, b + 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
    m.por(g, { tinta: 1, vento: (q) => q.y * 1.3, cor: (q) => { const k = 0.6 + q.y * 1.9; return new THREE.Color(k, k, k * 0.8); } });
    return m.pronto();
  },
  flores() {
    const m = new Modelo(9), R = m.rnd;
    for (const [x, z, h, e] of [[0, 0, 0.42, 1], [0.24, 0.14, 0.3, 0.8], [-0.2, 0.2, 0.34, 0.85], [0.03, -0.27, 0.27, 0.75]]) {
      m.por(new THREE.PlaneGeometry(0.035, h).translate(0, h / 2, 0), { pos: [x, 0, z], rot: [0, x * 9, 0], cor: C('#5a9a35'), vento: (p) => p.y * 0.8 });
      for (let k = 0; k < 6; k++) {
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -0.068, 0.05, 0.11, 0, 0.045, 0.19, 0.068, 0.05, 0.11], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
        m.por(g, { pos: [x, h, z], rot: [0, k / 6 * Math.PI * 2 + x * 5, 0], esc: e, tinta: 1, vento: h * 0.8, cor: (p) => { const d = Math.hypot(p.x - x, p.z - z); return new THREE.Color(1, 1, 1).multiplyScalar(0.72 + d * 1.9); } });
      }
      m.por(new THREE.ConeGeometry(0.052, 0.05, 5, 1, true), { pos: [x, h + 0.035, z], esc: e, cor: C('#ffd23a'), vento: h * 0.8 });
      m.por(folha({ comp: 0.22, larg: 0.06, segs: 1, sobe: 0.12, cai: 0.05, perfil: () => 0.8 }), { pos: [x, 0.02, z], rot: [0, R() * 6, 0], cor: C('#6fb83f') });
    }
    return m.pronto();
  },
  cogumelos() {
    const m = new Modelo(10);
    for (const [x, z, h, r] of [[0, 0, 0.36, 0.25], [0.3, 0.12, 0.22, 0.17], [-0.16, 0.27, 0.17, 0.14]]) {
      m.por(cilindro(r * 0.3, r * 0.42, h, 6), { pos: [x, h / 2, z], cor: (p) => mistura(C('#cdbb96'), C('#fff3d8'), p.y / h) });
      m.por(new THREE.SphereGeometry(r, 8, 3, 0, Math.PI * 2, 0, Math.PI * 0.55), { pos: [x, h - r * 0.12, z], esc: [1, 0.78, 1], tinta: 1, cor: (p) => new THREE.Color(1, 1, 1).multiplyScalar(0.62 + 0.5 * suave(h - r * 0.2, h + r * 0.7, p.y)) });
      for (let k = 0; k < 5; k++) { const a = k * 1.257 + x, s = k ? 0.62 : 0.0; const y = Math.sqrt(1 - s * s) * 0.78; m.por(new THREE.CircleGeometry(r * (k ? 0.17 : 0.23), 5), { pos: [x + Math.cos(a) * r * s, h - r * 0.12 + r * y + 0.012, z + Math.sin(a) * r * s], rot: [-Math.PI / 2 + Math.sin(a) * s * 0.75, k ? Math.cos(a) * s * 0.75 : 0, 0], cor: C('#fff8ea') }); }
    }
    return m.pronto();
  },
  pedra() {
    const m = new Modelo(12);
    const cor = (p, n) => mistura(mistura(PEDRA_ESC, C('#c3c5b8'), 0.25 + p.y * 0.5 + n.x * -0.25), n.x + n.z > 0.2 ? C('#8fc23f') : MUSGO, suave(0.55, 0.85, n.y + 0.12 * Math.sin(p.x * 9 + p.z * 5)));
    m.por(bola(2), { pos: [0, 0.34, 0], esc: [0.78, 0.6, 0.68], cor, tinta: 0.35, amassa: 0.13, facetado: true });
    m.por(bola(0), { pos: [0.62, 0.15, 0.36], esc: [0.33, 0.27, 0.3], cor, tinta: 0.35, amassa: 0.12, facetado: true });
    m.por(bola(0), { pos: [-0.56, 0.1, 0.46], esc: 0.2, cor, tinta: 0.35, amassa: 0.12, facetado: true });
    return m.pronto();
  },
  tora() {
    const m = new Modelo(13), g = cilindro(0.36, 0.42, 3, 9, 4); g.rotateZ(Math.PI / 2);
    m.por(g, { pos: [0, 0.36, 0], amassa: 0, cor: (p, n) => mistura(mistura(CASCA, CASCA_CL, 0.5 + 0.5 * Math.sin(p.z * 14 + p.x * 2)), MUSGO, suave(0.45, 0.9, n.y + 0.35 * Math.sin(p.x * 2.6))) });
    for (const s of [-1, 1]) { const r = s > 0 ? 0.36 : 0.42; for (const [k, c] of [[1, '#c98f5a'], [0.7, '#f0c88c'], [0.35, '#d9a267']]) m.por(new THREE.CircleGeometry(r * k, 9), { pos: [s * (1.5 + (1 - k) * 0.03), 0.36, 0], rot: [0, s * Math.PI / 2, 0], cor: C(c) }); }
    m.por(cilindro(0.09, 0.14, 0.6, 6, 1, false), { pos: [0.5, 0.72, 0.25], rot: [0.7, 0, -0.4], cor: CASCA_CL });
    for (const [x, z, r] of [[-0.7, 0.1, 0.15], [-0.45, -0.08, 0.11], [-0.9, -0.12, 0.1]]) { m.por(cilindro(r * 0.35, r * 0.4, 0.2, 5), { pos: [x, 0.84, z], cor: C('#fff3d8') }); m.por(new THREE.SphereGeometry(r, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2), { pos: [x, 0.91, z], cor: C('#ff9a3c') }); }
    m.por(folha({ comp: 0.6, larg: 0.14, segs: 3, sobe: 0.5, cai: 0.4, serra: 0.5 }), { pos: [0.95, 0.68, 0], rot: [0, 0.5, 0], cor: C('#7cc443'), vento: 0.2 });
    m.por(folha({ comp: 0.55, larg: 0.14, segs: 3, sobe: 0.5, cai: 0.4, serra: 0.5 }), { pos: [0.95, 0.68, 0], rot: [0, 3.2, 0], cor: C('#6ab53c'), vento: 0.2 });
    return m.pronto();
  },
  montinho() { // almofada de musgo
    const m = new Modelo(14);
    m.por(new THREE.SphereGeometry(1, 9, 3, 0, Math.PI * 2, 0, Math.PI / 2), { esc: [1, 0.2, 1], amassa: 0.08, tinta: 1, cor: (p) => new THREE.Color(1, 1, 1).multiplyScalar(0.72 + p.y * 1.7) });
    return m.pronto();
  },
  seixos() {
    const m = new Modelo(15), R = m.rnd;
    for (let k = 0; k < 5; k++) { const r = 0.06 + R() * 0.1, a = k * 2.4, d = 0.14 + 0.1 * k; m.por(new THREE.OctahedronGeometry(1, 0), { pos: [Math.cos(a) * d, r * 0.3, Math.sin(a) * d], esc: [r * 1.25, r * 0.75, r], rot: [0, a, 0], tinta: 1, cor: (p) => new THREE.Color(1, 1, 1).multiplyScalar(0.7 + p.y * 3) }); }
    return m.pronto();
  },
  folhinhas() { // folhas e pétalas caídas
    const m = new Modelo(16), R = m.rnd;
    for (let k = 0; k < 7; k++) { const a = k * 2.4, d = 0.1 + 0.11 * k, q = 0.8 + R() * 0.35; m.por(lasca(0.17 + R() * 0.07, 0.055, -0.02), { pos: [Math.cos(a) * d, 0.02, Math.sin(a) * d], rot: [0, R() * 6, 0], tinta: 1, cor: new THREE.Color(q, q, q) }); }
    return m.pronto();
  },
  pilar() {
    const m = new Modelo(17), cor = corRuina();
    m.por(new THREE.BoxGeometry(1, 0.24, 1), { pos: [0, 0.12, 0], cor, facetado: true });
    m.por(cilindro(0.33, 0.37, 0.62, 8), { pos: [0, 0.55, 0], cor, facetado: true });
    m.por(cilindro(0.32, 0.34, 0.6, 8), { pos: [0.03, 1.17, 0.02], rot: [0, 0.3, 0.02], cor, facetado: true });
    m.por(cilindro(0.3, 0.33, 0.5, 8, 1, false), { pos: [0, 1.72, 0], rot: [0.02, 0.1, 0.03], cor, facetado: true });
    m.por(new THREE.BoxGeometry(0.86, 0.22, 0.86), { pos: [0.02, 2.06, 0], rot: [0.04, 0.12, -0.05], cor, facetado: true });
    for (let k = 0; k < 6; k++) m.por(folha({ comp: 0.42, larg: 0.13, segs: 2, sobe: 0.12, cai: 0.4, perfil: (u) => (u < 0.9 ? 1 : 0.1) }), { pos: [0.3 * Math.sin(k * 1.1), 2.15 - 0.32 * (k % 3), 0.34 * Math.cos(k * 1.1)], rot: [0, k * 1.1, 0], cor: C(k % 2 ? '#7cc443' : '#5aa83c'), vento: 0.1 });
    return m.pronto();
  },
  muro() {
    const m = new Modelo(18), R = m.rnd, cor = corRuina();
    for (const [n, y, x0] of [[4, 0.24, -1.17], [3, 0.7, -1.0], [2, 1.14, -0.95]]) for (let k = 0; k < n; k++) m.por(new THREE.BoxGeometry(0.74, 0.44, 0.6), { pos: [x0 + k * 0.78, y, (R() - 0.5) * 0.07], rot: [0, (R() - 0.5) * 0.12, (R() - 0.5) * 0.04], cor, facetado: true });
    m.por(new THREE.BoxGeometry(0.6, 0.4, 0.5), { pos: [1.25, 0.68, 0.1], rot: [0.2, 0.5, 0.35], cor, facetado: true });
    copa(m, [[-1.1, 1.42, 0, 0.34, 1, 0.55]], { folhas: 12, tam: 0.22, tinta: 0, ymin: 1.1, ymax: 1.6, vento: 0.05 });
    for (let k = m.a.length - 2, lim0 = 0; k >= lim0; k -= 2) { const i = k / 2; if (m.p[i * 3 + 1] > 1.2 && m.a[k + 1] > 0.04) { m.c[i * 3] *= 0.32; m.c[i * 3 + 1] *= 0.72; m.c[i * 3 + 2] *= 0.14; } }
    return m.pronto();
  },
  laje() {
    const m = new Modelo(19), R = m.rnd, cor = corRuina(0.3);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { if (i === 2 && j === 0) continue; m.por(new THREE.BoxGeometry(0.86, 0.1, 0.86), { pos: [(i - 1) * 0.95, 0.0 + R() * 0.02, (j - 1) * 0.95], rot: [(R() - 0.5) * 0.03, (R() - 0.5) * 0.12, (R() - 0.5) * 0.03], cor, facetado: true }); }
    return m.pronto();
  },
  idolo() { // cabeça de macaco de pedra
    const m = new Modelo(20), cor = corRuina();
    m.por(new THREE.BoxGeometry(1.7, 0.3, 1.5), { pos: [0, 0.15, 0], cor, facetado: true });
    m.por(new THREE.SphereGeometry(0.72, 9, 7), { pos: [0, 1.0, 0], esc: [1, 1.02, 0.92], cor, facetado: true });
    for (const s of [-1, 1]) { m.por(new THREE.SphereGeometry(0.27, 7, 5), { pos: [s * 0.76, 1.12, 0], esc: [1, 1, 0.55], cor, facetado: true }); m.por(new THREE.SphereGeometry(0.13, 6, 4), { pos: [s * 0.25, 1.18, 0.57], cor: C('#3b4a45') }); }
    m.por(new THREE.SphereGeometry(0.42, 8, 5), { pos: [0, 0.8, 0.48], esc: [1.05, 0.72, 0.62], cor, facetado: true });
    m.por(new THREE.BoxGeometry(0.9, 0.15, 0.2), { pos: [0, 1.4, 0.52], rot: [0.3, 0, 0], cor, facetado: true });
    m.por(cilindro(0.3, 0.52, 0.3, 7, 1, false), { pos: [0, 1.76, -0.03], cor: C('#e8b83a'), facetado: true });
    for (let k = 0; k < 7; k++) m.por(folha({ comp: 0.5, larg: 0.14, segs: 2, sobe: 0.1, cai: 0.4, perfil: (u) => (u < 0.9 ? 1 : 0.1) }), { pos: [Math.sin(k * 0.9 + 2) * 0.55, 1.45 - 0.2 * (k % 3), Math.cos(k * 0.9 + 2) * 0.5], rot: [0, k * 0.9 + 2, 0], cor: C(k % 2 ? '#7cc443' : '#5aa83c'), vento: 0.1 });
    return m.pronto();
  },
  ninfeias() {
    const m = new Modelo(21);
    for (const [x, z, r] of [[0, 0, 0.3], [0.5, 0.2, 0.22], [0.12, 0.52, 0.25], [-0.42, 0.3, 0.17]]) m.por(new THREE.CircleGeometry(r, 9, x * 4, 5.7), { pos: [x, 0.06, z], rot: [-Math.PI / 2, 0, 0], cor: (p) => mistura(C('#4fae4a'), C('#a5de5e'), Math.hypot(p.x - x, p.z - z) / r), vento: 0.05 });
    for (let c = 0; c < 2; c++) for (let k = 0; k < 7; k++) m.por(folha({ comp: 0.17 - c * 0.05, larg: 0.05, segs: 1, sobe: 0.07 + c * 0.07, cai: 0, perfil: (u) => (u < 0.5 ? 1 : 0.15) }), { pos: [0.02, 0.08, 0.02], rot: [0, k * 0.9 + c * 0.4, 0], cor: C(c ? '#fff0f5' : '#ff9cc4'), vento: 0.05 });
    return m.pronto();
  },
  taboa() { // junco da beira d'água
    const m = new Modelo(22);
    for (let k = 0; k < 9; k++) { const a = k * 2.4, d = 0.05 + 0.02 * k, h = 0.75 + 0.35 * Math.sin(k * 3); m.por(folha({ comp: 0.28, larg: 0.045, segs: 2, sobe: h * 1.25, cai: h * 0.25, dobra: 0.2, perfil: (u) => 1 - u * 0.9 }), { pos: [Math.cos(a) * d, 0, Math.sin(a) * d], rot: [0, a, 0], tinta: 1, vento: (p) => p.y * 0.6, cor: (p) => new THREE.Color(1, 1, 0.7).multiplyScalar(0.6 + p.y * 0.5) }); if (k % 3 === 0) m.por(cilindro(0.045, 0.045, 0.24, 5, 1, false), { pos: [Math.cos(a) * 0.12, h + 0.12, Math.sin(a) * 0.12], cor: C('#8a4f2c'), vento: 0.6 }); }
    return m.pronto();
  },
};
function corRuina(musgo = 1) {
  const a = C('#9c9a8c'), b = C('#d6cfb8');
  return (p, n) => mistura(mistura(a, b, 0.35 + 0.3 * p.y + 0.35 * n.y - 0.2 * n.x), C('#86b943'), musgo * (0.75 * suave(0.8, 1, n.y) * (0.5 + 0.5 * Math.sin(p.x * 6 + p.z * 4)) + 0.5 * suave(0.35, 0, p.y)));
}

// tipo -> [capacidade, faz sombra, dupla face]
const TIPOS = {
  arvore: [150, 1, 1], gigante: [120, 1, 1], palmeira: [90, 1, 1], bananeira: [80, 1, 1], bambu: [190, 1, 1],
  samambaia: [650, 0, 1], folhao: [520, 0, 1], arbusto: [420, 0, 1], capim: [7600, 0, 1], flores: [700, 0, 1], cogumelos: [260, 0, 1],
  pedra: [130, 1, 0], tora: [60, 1, 1], montinho: [420, 0, 0], seixos: [620, 0, 0], folhinhas: [900, 0, 1],
  pilar: [60, 1, 1], muro: [30, 1, 1], laje: [40, 0, 0], idolo: [14, 1, 1], ninfeias: [70, 0, 1], taboa: [160, 0, 1],
  lago: [16, 0, 0], contato: [900, 0, 0],
};
// até onde o objeto (com a sombra) alcança além do próprio centro
const PASSO_VISTA = 1.5; // a câmera anda isto antes de as instâncias serem recortadas de novo
const ALCANCE = Object.keys(TIPOS).map((n) => ({ arvore: 3.4, gigante: 4.4, palmeira: 3.8, bananeira: 2.6, bambu: 3, tora: 1.8, pilar: 2, muro: 2, idolo: 2, laje: 1.6, lago: 3.6, pedra: 1.4, contato: 2.2, montinho: 0.7 }[n] || 0.6));
const NOMES = Object.keys(TIPOS), ID = Object.fromEntries(NOMES.map((n, i) => [n, i]));

// ---------------------------------------------------------------- paletas por bioma (mesma ordem de BIOMAS)
const PAL = {
  grama: ['#4f9f2c', '#93b02c', '#58b252', '#2d8a62'],
  terra: ['#b98654', '#d6b466', '#cfa27e', '#86654a'],
  capim: ['#6cc02f', '#bcd43a', '#76d466', '#3bae7c'],
  mata: ['#5bb53a', '#8fc53f', '#5fbf73', '#2fa07f'], // plantas médias
  copas: [['#57b03a', '#7cc642', '#3b9c48', '#a3d04a'], ['#b5d04a', '#93c545', '#d9c84a'], ['#ff8fb4', '#ffb0c8', '#ff7a9c', '#ffd35e', '#84d38a'], ['#2f9f86', '#45b57c', '#3a8f94', '#7fb85a']],
  flor: [['#ff5a4d', '#ffb52e', '#ffffff'], ['#ffffff', '#ffd84a', '#ff8a3d'], ['#ff6fae', '#c78bff', '#ffffff', '#ff9ac6'], ['#7fb6ff', '#b58bff', '#ffffff']],
  chapeu: [['#ff4a3d', '#ff8a2e'], ['#ffb23a', '#f4e3b0'], ['#ff6fa5', '#ff4a3d'], ['#8f6bff', '#3fc7d9', '#c45aff']],
};
for (const k of ['grama', 'terra', 'capim', 'mata']) PAL[k] = PAL[k].map(C);
for (const k of ['copas', 'flor', 'chapeu']) PAL[k] = PAL[k].map((l) => l.map(C));
const CAIDAS = ['#e8a23c', '#d9652f', '#f0d050', '#b7d24a'].map(C);

// O que nasce nas células grandes (obstáculos): pesos por bioma.
const GRANDES = [
  [['arvore', 38], ['gigante', 17], ['palmeira', 13], ['bananeira', 15], ['pedra', 10], ['tora', 7]],
  [['bambu', 74], ['pedra', 12], ['arvore', 6], ['bananeira', 4], ['tora', 4]],
  [['arvore', 48], ['palmeira', 14], ['pedra', 15], ['pilar', 11], ['gigante', 6], ['bananeira', 6]],
  [['gigante', 42], ['palmeira', 22], ['pedra', 13], ['tora', 13], ['bananeira', 10]],
];
const DENSIDADE = [0.68, 0.76, 0.54, 0.58];
const MEDIAS = [
  [['samambaia', 30], ['folhao', 30], ['arbusto', 20], ['flores', 12], ['cogumelos', 4]],
  [['samambaia', 26], ['folhao', 12], ['arbusto', 16], ['flores', 20], ['cogumelos', 5]],
  [['flores', 48], ['arbusto', 24], ['samambaia', 14], ['folhao', 12], ['cogumelos', 3]],
  [['folhao', 34], ['samambaia', 28], ['cogumelos', 18], ['flores', 10], ['arbusto', 10]],
];
for (const T of [GRANDES, MEDIAS]) for (const l of T) { const s = l.reduce((a, b) => a + b[1], 0); let ac = 0; for (const e of l) { ac += e[1] / s; e[1] = ac; } }
const escolher = (l, r) => { for (const e of l) if (r <= e[1]) return e[0]; return l[l.length - 1][0]; };

// ---------------------------------------------------------------- textura de ruído ladrilhável (3 canais)
function texturaRuido() {
  const N = 256, d = new Uint8Array(N * N * 4);
  const canais = [[4, 5, 0.55], [8, 5, 0.6], [32, 3, 0.7]];
  canais.forEach(([f0, oit, ganho], c) => {
    const v = new Float32Array(N * N); let mi = 9, ma = -9;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let s = 0, a = 1;
      for (let o = 0, f = f0; o < oit && f <= 128; o++, f *= 2, a *= ganho) {
        const px = x / N * f, py = y / N * f, xi = Math.floor(px), yi = Math.floor(py);
        let u = px - xi, w = py - yi; u = u * u * (3 - 2 * u); w = w * w * (3 - 2 * w);
        const h = (i, j) => hash(77 + c * 13 + o, i % f, j % f) / 4294967296;
        const p = h(xi, yi) + (h(xi + 1, yi) - h(xi, yi)) * u, q = h(xi, yi + 1) + (h(xi + 1, yi + 1) - h(xi, yi + 1)) * u;
        s += a * (p + (q - p) * w);
      }
      v[y * N + x] = s; mi = Math.min(mi, s); ma = Math.max(ma, s);
    }
    for (let k = 0; k < N * N; k++) d[k * 4 + c] = 255 * (v[k] - mi) / (ma - mi);
  });
  for (let k = 0; k < N * N; k++) d[k * 4 + 3] = 255;
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------- materiais
function criarMateriais(U) {
  const cabV = `
    attribute vec2 aux; uniform float uTempo; varying vec3 vMundo; varying float vTinta;
    vec3 noMundo(vec3 p) {
      vec4 w = instanceMatrix * vec4(p, 1.0);
      float f = w.x * 0.33 + w.z * 0.27;
      w.x += aux.y * (0.085 * sin(uTempo * 1.35 + f) + 0.03 * sin(uTempo * 3.7 + w.x * 2.1 + w.y * 1.7));
      w.z += aux.y * (0.05 * sin(uTempo * 1.1 + f * 1.4 + 1.7) + 0.025 * sin(uTempo * 4.3 + w.z * 2.4));
      return w.xyz;
    }`;
  const projeta = 'vMundo = noMundo(transformed); vec4 mvPosition = viewMatrix * vec4(vMundo, 1.0); gl_Position = projectionMatrix * mvPosition;';
  const planta = (lados) => {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: lados ? THREE.DoubleSide : THREE.FrontSide });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + cabV)
        .replace('#include <color_vertex>', `vColor = vec4(color, 1.0); vTinta = aux.x;
          #ifdef USE_INSTANCING_COLOR
            vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, aux.x);
          #endif`)
        .replace('#include <project_vertex>', projeta)
        .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(vMundo, 1.0);');
      // Copas somem em pontilhado no cone entre a câmera e o jogador.
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vMundo; varying float vTinta; uniform sampler2D uRuido; uniform vec3 uJogador; uniform vec3 uCamera;
          float bayer(vec2 p) { vec2 q = floor(mod(p, 4.0)); vec2 a = floor(q * 0.5), b = mod(q, 2.0);
            float f1 = b.x + b.y * 2.0; f1 = f1 == 1.0 ? 2.0 : f1 == 2.0 ? 3.0 : f1 == 3.0 ? 1.0 : 0.0;
            float f2 = a.x + a.y * 2.0; f2 = f2 == 1.0 ? 2.0 : f2 == 2.0 ? 3.0 : f2 == 3.0 ? 1.0 : 0.0;
            return (f1 * 4.0 + f2 + 0.5) / 16.0; }`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          if (vMundo.y > 1.35) {
            vec3 eixo = uCamera - uJogador; vec3 rel = vMundo - uJogador;
            float s = clamp(dot(rel, eixo) / dot(eixo, eixo), 0.0, 1.0);
            float dist = length(rel - eixo * s) / (1.0 - 0.75 * s);
            float some = 1.0 - smoothstep(2.0, 3.7, dist);
            some *= smoothstep(1.35, 1.75, vMundo.y);
            if (some > bayer(gl_FragCoord.xy)) discard;
          }`)
        // tufos: quebra a superfície lisa das copas como espuma de maquete
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 tufo = texture2D(uRuido, vec2(vMundo.x + vMundo.y * 0.8, vMundo.z - vMundo.y * 0.7) * 0.31).rgb;
          diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.6, 0.68, 0.72), vec3(1.3, 1.27, 1.08), smoothstep(0.3, 0.72, tufo.b * 0.65 + tufo.g * 0.35)), vTinta * 0.8);`)
        .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
          #ifdef DOUBLE_SIDED
            normal *= faceDirection; // o verso das folhas recebe a mesma luz
          #endif`)
        // luz atravessando as folhas: um pouco da cor própria, para não ficar chapado na sombra
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.07;');
    };
    m.customProgramCacheKey = () => 'planta' + lados;
    return m;
  };
  const sombra = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  sombra.onBeforeCompile = (s) => {
    s.uniforms.uTempo = U.uTempo;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + cabV).replace('#include <project_vertex>', projeta);
  };

  const chao = new THREE.MeshLambertMaterial({ vertexColors: true });
  chao.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec3 terra; attribute vec3 mescla; attribute vec2 uvr; varying vec3 vTerra; varying vec3 vMescla; varying vec2 vUvr;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vTerra = terra; vMescla = mescla; vUvr = uvr;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D uRuido; varying vec3 vTerra; varying vec3 vMescla; varying vec2 vUvr;`)
      .replace('#include <color_fragment>', `
        vec3 rg = texture2D(uRuido, vUvr * 2.0).rgb;            // manchas grandes (matrizes inteiras: a textura fecha entre blocos)
        vec3 rm = texture2D(uRuido, mat2(5.0, 4.0, -4.0, 5.0) * vUvr + 0.37).rgb;     // médias
        vec3 rf = texture2D(uRuido, mat2(12.0, -5.0, 5.0, 12.0) * vUvr + 0.11).rgb;    // grão
        float d = vMescla.x + (rm.r - 0.5) * 1.5 + (rf.g - 0.5) * 0.5;
        float trilha = 1.0 - smoothstep(-0.12, 0.16, d);
        // grama: feltro com fios claros e escuros
        vec3 grama = vColor.rgb * (0.66 + 0.5 * rg.g) * (0.8 + 0.42 * rm.g);
        grama = mix(grama, grama * vec3(1.35, 1.28, 0.8), smoothstep(0.58, 0.8, rf.b));
        grama = mix(grama, grama * vec3(0.62, 0.72, 0.62), smoothstep(0.6, 0.85, rf.r));
        grama = mix(grama, vec3(0.36, 0.47, 0.06) * (0.7 + 0.6 * rf.g), smoothstep(0.62, 0.74, rg.r + (rm.b - 0.5) * 0.35) * 0.55); // musgo
        grama = mix(grama, vTerra * 0.55, vMescla.z * smoothstep(0.5, 0.68, rm.r) * 0.7);                       // chão de mata
        // terra: areia socada com grãos
        vec3 terraC = vTerra * (0.76 + 0.42 * rm.g) * (0.86 + 0.28 * rg.r);
        terraC = mix(terraC, terraC * 1.22, smoothstep(0.62, 0.8, rf.b));
        terraC = mix(terraC, terraC * 0.74, smoothstep(0.6, 0.95, rf.g + (rg.b - 0.5) * 0.3));
        terraC = mix(terraC, vColor.rgb * 0.9, smoothstep(0.66, 0.74, rm.b) * smoothstep(-2.6, -0.4, d) * 0.75); // tufos na beira
        // no miolo das clareiras a grama rasteira volta em ilhas claras
        float ilha = smoothstep(-1.2, -2.6, d) * smoothstep(0.5, 0.56, rg.r + (rf.g - 0.5) * 0.22 + (rm.r - 0.5) * 0.2);
        terraC = mix(terraC, mix(vColor.rgb, vec3(0.5, 0.62, 0.12), 0.32) * (0.72 + 0.6 * rm.g) * (0.85 + 0.3 * rf.b), ilha * 0.92);
        terraC *= 1.0 - 0.34 * smoothstep(-0.6, 0.0, d);       // degrau escuro onde a grama começa
        grama *= 1.0 + 0.22 * (1.0 - smoothstep(0.12, 0.6, d));
        vec3 corChao = mix(grama, terraC, trilha);
        corChao *= mix(vec3(1.0), vec3(0.55, 0.6, 0.62), vMescla.y);
        diffuseColor.rgb = corChao;`);
  };

  const agua = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0 });
  agua.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vMundo;')
      .replace('#include <color_vertex>', 'vColor = vec4(color, 1.0);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vMundo = (instanceMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vMundo; uniform sampler2D uRuido; uniform float uTempo;')
      .replace('#include <color_fragment>', `
        vec2 q = mod(vMundo.xz, 96.0) / 6.0;
        float o1 = texture2D(uRuido, q + vec2(uTempo * 0.012, uTempo * 0.008)).r;
        float o2 = texture2D(uRuido, q * 1.4 - vec2(uTempo * 0.01, -uTempo * 0.011)).r;
        float teia = 1.0 - smoothstep(0.0, 0.055, abs(o1 - o2));
        diffuseColor.rgb = vColor.rgb * (0.85 + 0.3 * o1) + vec3(0.32, 0.42, 0.36) * teia;`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(o1 - 0.5, 0.0, o2 - 0.5, 0.0)).xyz * 0.5);');
  };
  const contato = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return { solido: planta(0), folha: planta(1), sombra, chao, agua, contato };
}
function geoContato() {
  const g = new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2), n = g.attributes.position.count, c = new Float32Array(n * 4);
  for (let k = 0; k < n; k++) c.set([0.02, 0.06, 0.03, k ? 0 : 0.62], k * 4);
  g.setAttribute('color', new THREE.BufferAttribute(c, 4)); g.deleteAttribute('uv');
  return g;
}
function geoLago() {
  const p = [0, 0, 0], c = [], ix = [], L = 26, A = [0.62, 0.9, 1], f = C('#1f8f95'), r = C('#4fc9b4'), b = C('#c6f0d2');
  const cor = [f, mistura(f, r, 0.55), r, b]; c.push(f.r, f.g, f.b);
  A.forEach((a, j) => { for (let k = 0; k < L; k++) { const t = k / L * Math.PI * 2, m = a * (0.87 + 0.08 * Math.sin(t * 3 + 1) + 0.05 * Math.sin(t * 5)); p.push(Math.cos(t) * m, 0, Math.sin(t) * m); const q = cor[j + 1]; c.push(q.r, q.g, q.b); } });
  for (let k = 0; k < L; k++) { const k2 = (k + 1) % L; ix.push(0, 1 + k2, 1 + k); for (let j = 0; j < 2; j++) { const a = 1 + j * L, d = a + L; ix.push(a + k, a + k2, d + k, a + k2, d + k2, d + k); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals();
  return g;
}

// ================================================================ mundo
export function criarMundo(cena, semente = 1) {
  const S = hash(typeof semente === 'number' ? Math.floor(semente) | 0 : [...String(semente)].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) | 0, 7), 101, 303) | 0;
  const nevoa = C('#a9dccb');
  cena.background = nevoa;
  cena.fog = new THREE.Fog(nevoa, 18, 58);

  const U = { uTempo: { value: 0 }, uJogador: { value: V(0, 0.7, 0) }, uCamera: { value: V(0, CFG.camera.altura, CFG.camera.recuo) }, uRuido: { value: texturaRuido() } };
  const mat = criarMateriais(U);
  const grupo = new THREE.Group(); grupo.name = 'mundo'; cena.add(grupo);

  // -------------------------------------------------------------- campos contínuos
  const pesos = new Float32Array(4);
  function calcPesos(x, z) {
    const perto = Math.exp(-(x * x + z * z) / 500);
    let s = 0;
    for (let b = 0; b < 4; b++) {
      const v = ruido(S + 11 + b * 7, x / 46 + b * 3.7, z / 46 - b * 5.1) + (b === 0 ? 0.04 + perto * 0.6 : 0);
      s += pesos[b] = Math.exp(v * 15);
    }
    for (let b = 0; b < 4; b++) pesos[b] /= s;
  }
  function linha(s, x, z, e) { // distância aproximada à curva de nível zero do ruído: vira uma trilha sinuosa
    const n = ruido(s, x / e, z / e), h = 0.05;
    const gx = (ruido(s, x / e + h, z / e) - n) / h, gz = (ruido(s, x / e, z / e + h) - n) / h;
    return Math.min(12, Math.abs(n) * e / Math.max(0.35, Math.sqrt(gx * gx + gz * gz)));
  }
  // < 0 dentro da trilha/clareira; cresce mata adentro.
  function trilha(x, z) {
    const larg = 1.85 + 1.0 * ruido(S + 90, x / 15, z / 15);
    let d = Math.min(linha(S + 41, x, z, 31), linha(S + 42, x, z, 44)) - larg;
    d = Math.min(d, (0.36 - ruido(S + 43, x / 21, z / 21)) * 17);
    return Math.min(d, Math.sqrt(x * x + z * z) - 6.6 + 1.4 * ruido(S + 44, x / 4, z / 4));
  }
  // Sítios especiais (laguinhos e ruínas): no máximo um por célula de 22.
  const CEL = 22, sitios = new Map();
  function sitio(i, j) {
    const k = (i + 32768) * 65536 + j + 32768;
    let s = sitios.get(k);
    if (s !== undefined) return s;
    const r = sorteador(hash(S + 600, i, j)), x = (i + 0.5 + (r() - 0.5) * 0.5) * CEL, z = (j + 0.5 + (r() - 0.5) * 0.5) * CEL;
    calcPesos(x, z);
    const pr = 0.1 + 0.62 * pesos[2], pl = 0.2 + 0.5 * pesos[3], q = r();
    s = null;
    if (x * x + z * z > 200) {
      if (q < pr) s = { tipo: 'ruina', x, z, r: 5.2, ang: r() * 6.28, s: hash(S + 601, i, j) };
      else if (q < pr + pl) s = { tipo: 'lago', x, z, r: 1.5 + r() * 1.9, ang: r() * 6.28, s: hash(S + 602, i, j) };
    }
    sitios.set(k, s);
    return s;
  }
  function sitiosPerto(x0, z0, x1, z1, sai) {
    sai.length = 0;
    for (let i = Math.floor((x0 - 7) / CEL); i <= Math.floor((x1 + 7) / CEL); i++) for (let j = Math.floor((z0 - 7) / CEL); j <= Math.floor((z1 + 7) / CEL); j++) { const s = sitio(i, j); if (s) sai.push(s); }
    return sai;
  }

  // -------------------------------------------------------------- blocos
  const blocos = new Map(), chave = (cx, cz) => (cx + 32768) * 65536 + cz + 32768;
  const perto = [], corT = new THREE.Color(), corB = new THREE.Color();
  const corPal = (l, w, sai) => { sai.setRGB(0, 0, 0); for (let b = 0; b < 4; b++) { sai.r += l[b].r * w[b]; sai.g += l[b].g * w[b]; sai.b += l[b].b * w[b]; } return sai; };
  const sortearBioma = (r) => { for (let b = 0; b < 3; b++) { r -= pesos[b]; if (r < 0) return b; } return 3; };

  // Etapa 1: só o que colide (barata, feita na hora). coisas = [tipo, x, z, rot, escala, escalaY, r, g, b]
  function criarBloco(cx, cz) {
    const x0 = cx * TAM, z0 = cz * TAM, R = sorteador(hash(S + 200, cx, cz)), obst = [], coisas = [];
    sitiosPerto(x0, z0, x0 + TAM, z0 + TAM, perto);
    const lista = perto.slice(), NC = 4, L = TAM / NC;
    const por = (tipo, x, z, rot, e, ey, c) => coisas.push(ID[tipo], x, z, rot, e, ey, c.r, c.g, c.b);
    for (let i = 0; i < NC; i++) for (let j = 0; j < NC; j++) {
      const x = x0 + (i + 0.5 + (R() - 0.5) * 0.42) * L, z = z0 + (j + 0.5 + (R() - 0.5) * 0.42) * L;
      const q = R(), qb = R(), qt = R(), rot = R() * Math.PI * 2, e = 0.86 + R() * 0.3, qc = R(), v = 0.9 + R() * 0.2;
      calcPesos(x, z);
      let dens = 0; for (let b = 0; b < 4; b++) dens += DENSIDADE[b] * pesos[b];
      if (q > dens) continue;
      const b = sortearBioma(qb), tipo = escolher(GRANDES[b], qt);
      const raio = { arvore: 0.36, gigante: 0.46, palmeira: 0.28, bananeira: 0.32, bambu: 0.45, pedra: 0.74, tora: 0.4, pilar: 0.5 }[tipo] * e;
      const alcance = tipo === 'tora' ? 1.6 : raio;
      if (trilha(x, z) < alcance + 0.35 || x * x + z * z < (7.2 + alcance) ** 2) continue;
      if (lista.some((s) => Math.hypot(x - s.x, z - s.z) < s.r + alcance + 0.9)) continue;
      const paleta = tipo === 'arvore' || tipo === 'gigante' ? PAL.copas[b] : null;
      if (paleta) corT.copy(paleta[Math.floor(qc * paleta.length)]);
      else { corPal(PAL.mata, pesos, corT); if (tipo === 'pedra') corT.setRGB(1, 1, 1); else corT.lerp(PAL.capim[b], qc * 0.7); }
      corT.multiplyScalar(v);
      if (tipo === 'tora') { // vira três círculos ao longo do tronco
        for (let k = -1; k <= 1; k++) obst.push(x + Math.cos(rot) * k * 1.05 * e, z - Math.sin(rot) * k * 1.05 * e, raio);
      } else obst.push(x, z, raio);
      por(tipo, x, z, rot, e, e * (tipo === 'pedra' ? 0.8 + qc * 0.5 : 0.94 + qc * 0.14), corT);
    }
    // Peças das ruínas que caem neste bloco (cada bloco repete o sorteio do sítio inteiro).
    const branco = corB.setRGB(1, 1, 1);
    for (const s of lista) {
      if (s.tipo !== 'ruina') continue;
      const r = sorteador(s.s), meu = (x, z) => x >= x0 && x < x0 + TAM && z >= z0 && z < z0 + TAM;
      const ca = Math.cos(s.ang), sa = Math.sin(s.ang), px = (a, b) => s.x + a * ca + b * sa, pz = (a, b) => s.z - a * sa + b * ca;
      const peca = (tipo, a, b, rot, rs) => {
        const x = px(a, b), z = pz(a, b), v = 0.92 + r() * 0.16, rr = s.ang + rot;
        if (!meu(x, z) || (rs.length && x * x + z * z < 81)) return;
        for (const [k, ra] of rs) obst.push(x + Math.cos(rr) * k, z - Math.sin(rr) * k, ra);
        por(tipo, x, z, rr, v, tipo === 'pilar' ? 0.55 + r() * 0.55 : v, branco);
      };
      for (const [a, b] of [[-1.45, -1.45], [1.45, -1.45], [-1.45, 1.45], [1.45, 1.45]]) if (r() < 0.8) peca('laje', a, b, Math.floor(r() * 4) * Math.PI / 2, []);
      for (const [a, b] of [[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6], [0, 4.2]]) if (r() < 0.75) peca('pilar', a, b, r() * 0.4, [[0, 0.52]]);
      if (r() < 0.7) peca('muro', -4.4, 0, Math.PI / 2, [[-1.15, 0.46], [-0.4, 0.46], [0.4, 0.46], [1.15, 0.46]]);
      if (r() < 0.5) peca('muro', 4.4, 0.4, -Math.PI / 2, [[-1.15, 0.46], [-0.4, 0.46], [0.4, 0.46], [1.15, 0.46]]);
      // o ídolo olha mais ou menos para a câmera
      if (r() < 0.8) { const x = px(0, -4.1), z = pz(0, -4.1); if (meu(x, z)) { obst.push(x, z, 0.92); por('idolo', x, z, Math.sin(s.ang) * 0.7, 1.05, 1.05, branco); } }
    }
    const bl = { cx, cz, obst: new Float32Array(obst), coisas, vis: null, ativo: false, quer: false };
    return bl;
  }

  // Etapa 2: a parte visual (chão e plantas), feita aos poucos.
  const rasc = NOMES.map(() => ({ m: [], c: [] })), grade = { d: new Float32Array(VERT * VERT), w: new Float32Array(VERT * VERT * 4) };
  function instancia(id, x, y, z, rot, sx, sy, sz, c, v = 1) {
    const a = Math.cos(rot), b = Math.sin(rot), r = rasc[id];
    r.m.push(a * sx, 0, -b * sx, 0, 0, sy, 0, 0, b * sz, 0, a * sz, 0, x, y, z, 1);
    r.c.push(c.r * v, c.g * v, c.b * v);
  }
  function vestir(bl) {
    const x0 = bl.cx * TAM, z0 = bl.cz * TAM, R = sorteador(hash(S + 300, bl.cx, bl.cz));
    for (const r of rasc) { r.m.length = 0; r.c.length = 0; }
    sitiosPerto(x0, z0, x0 + TAM, z0 + TAM, perto);
    // chão
    const nv = VERT * VERT, chao = { pos: new Float32Array(nv * 3), cor: new Float32Array(nv * 3), terra: new Float32Array(nv * 3), mescla: new Float32Array(nv * 3), uvr: new Float32Array(nv * 2) };
    const ux = ((bl.cx % 4) + 4) % 4, uz = ((bl.cz % 4) + 4) % 4;
    for (let j = 0; j < VERT; j++) for (let i = 0; i < VERT; i++) {
      const k = j * VERT + i, x = x0 + i * PASSO, z = z0 + j * PASSO;
      calcPesos(x, z);
      let d = trilha(x, z), umido = 0;
      for (const s of perto) {
        const ds = Math.hypot(x - s.x, z - s.z);
        if (s.tipo === 'lago') { d = Math.min(d, ds - s.r * 0.95 - 0.55); umido = Math.max(umido, 1 - suave(s.r * 0.7, s.r + 1.3, ds)); }
        else d = Math.min(d, ds - 3.6);
      }
      grade.d[k] = d; grade.w.set(pesos, k * 4);
      chao.pos.set([x, 0, z], k * 3);
      corPal(PAL.grama, pesos, corT); chao.cor.set([corT.r, corT.g, corT.b], k * 3);
      corPal(PAL.terra, pesos, corT); chao.terra.set([corT.r, corT.g, corT.b], k * 3);
      chao.mescla.set([d, umido * 0.75, suave(1.5, 5, d) * (0.45 + 0.55 * pesos[0])], k * 3);
      chao.uvr.set([(ux + i / (VERT - 1)) / 4, (uz + j / (VERT - 1)) / 4], k * 2);
    }
    // lê a grade já calculada (interpolada) em vez de refazer os ruídos por planta
    const ler = (x, z) => {
      const fx = lim((x - x0) / PASSO, 0, VERT - 1.001), fz = lim((z - z0) / PASSO, 0, VERT - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * VERT + i;
      const a = (1 - u) * (1 - v), b = u * (1 - v), c = (1 - u) * v, d = u * v, w = grade.w, k4 = k * 4, e4 = (k + VERT) * 4;
      for (let q = 0; q < 4; q++) pesos[q] = w[k4 + q] * a + w[k4 + 4 + q] * b + w[e4 + q] * c + w[e4 + 4 + q] * d;
      return grade.d[k] * a + grade.d[k + 1] * b + grade.d[k + VERT] * c + grade.d[k + VERT + 1] * d;
    };
    const noSitio = (x, z, folga) => { for (const s of perto) if (Math.hypot(x - s.x, z - s.z) < (s.tipo === 'lago' ? s.r : 3.2) + folga) return true; return false; };
    const ob = bl.obst;
    const bate = (x, z, folga) => { for (let k = 0; k < ob.length; k += 3) if (Math.hypot(x - ob[k], z - ob[k + 1]) < ob[k + 2] + folga) return true; return false; };

    // grandes
    const co = bl.coisas;
    for (let k = 0; k < co.length; k += 9) {
      const id = co[k], x = co[k + 1], z = co[k + 2], rot = co[k + 3], e = co[k + 4], nome = NOMES[id];
      corT.setRGB(co[k + 6], co[k + 7], co[k + 8]);
      instancia(id, x, 0, z, rot, e, co[k + 5], e, corT);
      if (nome === 'laje') continue;
      const rc = { pedra: 1.35, tora: 1.0, muro: 1.0, idolo: 1.7, bambu: 1.25, pilar: 1.0 }[nome] || 1.3;
      instancia(ID.contato, x, 0.02, z, rot, (nome === 'tora' || nome === 'muro' ? 2.2 : rc) * e, 1, rc * e, corT);
      if (nome !== 'pilar' && nome !== 'muro' && nome !== 'idolo') { // almofadas de musgo e mudinhas ao pé
        ler(x, z); corPal(PAL.capim, pesos, corB);
        for (let q = 0; q < 2; q++) { const a = R() * 6.28, r = 0.55 + R() * 0.5, t = 0.3 + R() * 0.42; instancia(ID.montinho, x + Math.cos(a) * r, 0, z + Math.sin(a) * r, a, t, t * (0.7 + R() * 0.5), t * 0.85, corB, 0.72 + R() * 0.2); }
      }
    }
    // laguinhos
    for (const s of perto) {
      if (s.tipo !== 'lago') continue;
      const r = sorteador(s.s), meu = (x, z) => x >= x0 && x < x0 + TAM && z >= z0 && z < z0 + TAM;
      if (meu(s.x, s.z)) instancia(ID.lago, s.x, 0.025, s.z, s.ang, s.r, 1, s.r * 0.92, corB.setRGB(1, 1, 1));
      const q = Math.round(s.r * 7);
      for (let k = 0; k < q; k++) {
        const a = k / q * 6.283 + r() * 0.3, d = s.r * (0.94 + r() * 0.2), x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d, t = r(), g = r(), h = r();
        if (!meu(x, z)) continue;
        ler(x, z);
        if (t < 0.36) instancia(ID.taboa, x, 0, z, a, 0.8 + g * 0.4, 0.7 + h * 0.4, 0.8 + g * 0.4, corPal(PAL.capim, pesos, corB), 0.85);
        else if (t < 0.88) instancia(ID.seixos, x, 0, z, a, 1.1 + g * 0.9, 1.2 + h, 1.1 + g * 0.9, corB.setRGB(0.55, 0.56, 0.5));
      }
      for (let k = 0; k < Math.floor(s.r); k++) { const a = r() * 6.283, d = s.r * (0.2 + 0.3 * r()), e = 0.75 + r() * 0.4, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d; if (meu(x, z)) instancia(ID.ninfeias, x, 0, z, a, e, 1, e, corB.setRGB(1, 1, 1)); }
    }
    // plantas médias: mais fartas na beira das trilhas, onde a luz bate
    const NM = 9, LM = TAM / NM;
    for (let i = 0; i < NM; i++) for (let j = 0; j < NM; j++) {
      const x = x0 + (i + R()) * LM, z = z0 + (j + R()) * LM, q = R(), qb = R(), qt = R(), rot = R() * 6.283, e = 0.75 + R() * 0.55, qc = R(), v = 0.85 + R() * 0.3;
      const d = ler(x, z);
      const p = d < 0.45 ? (d < -0.6 ? 0.0 : 0.06) : 0.5 + 0.25 * suave(3, 0.6, d);
      if (q > p || noSitio(x, z, 0.5) || bate(x, z, 0.12)) continue;
      const b = sortearBioma(qb); let tipo = escolher(MEDIAS[b], qt);
      if (d < 0.45) tipo = 'flores';
      if (tipo === 'flores') { const l = PAL.flor[b]; corB.copy(l[Math.floor(qc * l.length)]); }
      else if (tipo === 'cogumelos') { const l = PAL.chapeu[b]; corB.copy(l[Math.floor(qc * l.length)]); }
      else { corPal(PAL.mata, pesos, corB); corB.lerp(PAL.capim[b], qc * 0.8).multiplyScalar(v); }
      instancia(ID[tipo], x, 0, z, rot, e, e * (0.85 + qc * 0.3), e, corB);
      if (tipo === 'arbusto' || tipo === 'folhao' || tipo === 'cogumelos') instancia(ID.contato, x, 0.018, z, rot, e * (tipo === 'cogumelos' ? 0.5 : 0.95), 1, e * (tipo === 'cogumelos' ? 0.5 : 0.95), corB);
    }
    // capim
    const NG = 15, LG = TAM / NG;
    for (let i = 0; i < NG; i++) for (let j = 0; j < NG; j++) {
      const x = x0 + (i + R()) * LG, z = z0 + (j + R()) * LG, q = R(), rot = R() * 6.283, e = 0.8 + R() * 0.75, v = 0.72 + R() * 0.42, d = ler(x, z);
      const p = d < 0.1 ? (d < -0.7 ? 0.05 : 0.35) : 0.95 - 0.25 * suave(2, 6, d);
      if (q > p || noSitio(x, z, 0.05)) continue;
      instancia(ID.capim, x, 0, z, rot, e, e * (d < 0 ? 0.6 : 1), e, corPal(PAL.capim, pesos, corB), v);
    }
    // miudezas: folhas caídas, pétalas e seixos
    const NP = 6, LP = TAM / NP;
    for (let i = 0; i < NP; i++) for (let j = 0; j < NP; j++) {
      const x = x0 + (i + R()) * LP, z = z0 + (j + R()) * LP, q = R(), rot = R() * 6.283, e = 0.7 + R() * 0.6, qc = R(), d = ler(x, z);
      if (noSitio(x, z, -0.2) && perto[0].tipo === 'lago') continue;
      if (q < 0.42) { if (qc < pesos[2]) corB.copy(PAL.copas[2][Math.floor(qc * 97) % 3]); else corB.copy(CAIDAS[Math.floor(qc * 97) % 4]); instancia(ID.folhinhas, x, 0, z, rot, e, 1, e, corB); }
      else if (q < (d < 0.3 ? 0.72 : 0.5)) { corPal(PAL.terra, pesos, corB).lerp(corT.setRGB(0.6, 0.62, 0.58), 0.65); instancia(ID.seixos, x, 0, z, rot, e, e, e, corB); }
    }
    bl.vis = { chao, tipos: rasc.map((r) => (r.m.length ? { m: new Float32Array(r.m), c: new Float32Array(r.c) } : null)) };
  }

  // -------------------------------------------------------------- malhas globais
  const malhas = NOMES.map((nome) => {
    const [cap, faz, lados] = TIPOS[nome];
    const geo = nome === 'lago' ? geoLago() : nome === 'contato' ? geoContato() : MODELOS[nome]();
    const m = new THREE.InstancedMesh(geo, nome === 'lago' ? mat.agua : nome === 'contato' ? mat.contato : lados ? mat.folha : mat.solido, cap);
    m.name = nome; m.frustumCulled = false; m.count = 0; m.visible = false; m.matrixAutoUpdate = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (nome !== 'lago' && nome !== 'contato') m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage);
    m.castShadow = !!faz; m.receiveShadow = nome !== 'contato'; m.customDepthMaterial = mat.sombra;
    if (nome === 'contato') m.renderOrder = -1;
    if (faz && geo.userData.nSombra < geo.index.count) {
      m.onBeforeShadow = () => { geo.drawRange.count = geo.userData.nSombra; };
      m.onAfterShadow = () => { geo.drawRange.count = Infinity; };
    }
    grupo.add(m);
    return m;
  });
  const gChao = new THREE.BufferGeometry(), nvb = VERT * VERT, tcb = (VERT - 1) * (VERT - 1) * 6;
  const attrChao = { pos: ['position', 3], cor: ['color', 3], terra: ['terra', 3], mescla: ['mescla', 3], uvr: ['uvr', 2] };
  for (const k in attrChao) gChao.setAttribute(attrChao[k][0], new THREE.BufferAttribute(new Float32Array(MAX_BLOCOS * nvb * attrChao[k][1]), attrChao[k][1]).setUsage(THREE.DynamicDrawUsage));
  {
    const n = new Float32Array(MAX_BLOCOS * nvb * 3); for (let k = 1; k < n.length; k += 3) n[k] = 1;
    gChao.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    const ix = new Uint16Array(MAX_BLOCOS * tcb); let q = 0;
    for (let b = 0; b < MAX_BLOCOS; b++) for (let j = 0; j < VERT - 1; j++) for (let i = 0; i < VERT - 1; i++) { const a = b * nvb + j * VERT + i, c = a + VERT; ix[q++] = a; ix[q++] = c; ix[q++] = a + 1; ix[q++] = a + 1; ix[q++] = c; ix[q++] = c + 1; }
    gChao.setIndex(new THREE.BufferAttribute(ix, 1));
  }
  const chaoM = new THREE.Mesh(gChao, mat.chao); chaoM.name = 'chao'; chaoM.frustumCulled = false; chaoM.receiveShadow = true; grupo.add(chaoM);

  function enviar(at, n) { at.clearUpdateRanges(); at.addUpdateRange(0, n); at.needsUpdate = true; }
  const montado = { x: NaN, z: NaN, h0: 0 };
  function montar() {
    montado.x = vista.x; montado.z = vista.z; montado.h0 = vista.h0;
    let n = 0;
    for (const m of malhas) m.count = 0;
    for (const bl of blocos.values()) {
      if (!bl.ativo || !bl.vis || n >= MAX_BLOCOS) continue;
      for (const k in attrChao) gChao.attributes[attrChao[k][0]].array.set(bl.vis.chao[k], n * nvb * attrChao[k][1]);
      n++;
      for (let t = 0; t < malhas.length; t++) {
        const v = bl.vis.tipos[t], m = malhas[t]; if (!v) continue;
        const M = v.m, K = v.c, dm = m.instanceMatrix.array, dc = m.instanceColor ? m.instanceColor.array : null, cap = m.instanceMatrix.count, g = PASSO_VISTA + 0.8 + ALCANCE[t];
        const z0 = vista.z + vista.z0 - g, z1 = vista.z + vista.z1 + g, inc = (vista.h1 - vista.h0) / (vista.z1 - vista.z0), hMax = Math.max(vista.h0, vista.h1);
        let c = m.count;
        for (let i = 0, j = 0; i < M.length && c < cap; i += 16, j += 3) { // só entra o que cai na tela (com folga)
          const z = M[i + 14]; if (z < z0 || z > z1) continue;
          const h = Math.min(hMax, vista.h0 + inc * (z - g - vista.z - vista.z0)) + g; if (Math.abs(M[i + 12] - vista.x) > h) continue;
          const a = c * 16; for (let q = 0; q < 16; q++) dm[a + q] = M[i + q];
          if (dc) { const b = c * 3; dc[b] = K[j]; dc[b + 1] = K[j + 1]; dc[b + 2] = K[j + 2]; }
          c++;
        }
        m.count = c;
      }
    }
    for (const k in attrChao) enviar(gChao.attributes[attrChao[k][0]], n * nvb * attrChao[k][1]);
    gChao.setDrawRange(0, n * tcb);
    for (const m of malhas) { m.visible = m.count > 0; if (m.visible) { enviar(m.instanceMatrix, m.count * 16); if (m.instanceColor) enviar(m.instanceColor, m.count * 3); } }
  }

  // -------------------------------------------------------------- colisão: grade toroidal com listas encadeadas
  const GN = 64, GC = 2.5, GI = 1 / GC, cabeca = new Int32Array(GN * GN);
  let oX = new Float64Array(2048), oZ = new Float64Array(2048), oR = new Float32Array(2048), prox = new Int32Array(2048), nObst = 0;
  function montarGrade() {
    cabeca.fill(-1); nObst = 0;
    for (const bl of blocos.values()) {
      const o = bl.obst;
      for (let k = 0; k < o.length; k += 3) {
        if (nObst === oX.length) { const a = oX, b = oZ, c = oR, d = prox, N = nObst * 2; oX = new Float64Array(N); oX.set(a); oZ = new Float64Array(N); oZ.set(b); oR = new Float32Array(N); oR.set(c); prox = new Int32Array(N); prox.set(d); }
        const g = (Math.floor(o[k + 1] * GI) & (GN - 1)) * GN + (Math.floor(o[k] * GI) & (GN - 1));
        oX[nObst] = o[k]; oZ[nObst] = o[k + 1]; oR[nObst] = o[k + 2]; prox[nObst] = cabeca[g]; cabeca[g] = nObst++;
      }
    }
  }
  function livre(x, z, raio = 0) {
    const a = raio + RAIO_MAX, i1 = Math.floor((x + a) * GI), j0 = Math.floor((z - a) * GI), j1 = Math.floor((z + a) * GI);
    for (let i = Math.floor((x - a) * GI); i <= i1; i++) for (let j = j0; j <= j1; j++)
      for (let k = cabeca[(j & (GN - 1)) * GN + (i & (GN - 1))]; k >= 0; k = prox[k]) { const dx = x - oX[k], dz = z - oZ[k], r = raio + oR[k]; if (dx * dx + dz * dz < r * r) return false; }
    return true;
  }
  function colidir(pos, raio) {
    let bateu = false;
    const a = raio + RAIO_MAX;
    for (let passo = 0; passo < 6; passo++) {
      const x = pos.x, z = pos.z, i1 = Math.floor((x + a) * GI), j0 = Math.floor((z - a) * GI), j1 = Math.floor((z + a) * GI);
      let mexeu = false;
      for (let i = Math.floor((x - a) * GI); i <= i1; i++) for (let j = j0; j <= j1; j++)
        for (let k = cabeca[(j & (GN - 1)) * GN + (i & (GN - 1))]; k >= 0; k = prox[k]) {
          const dx = pos.x - oX[k], dz = pos.z - oZ[k], r = raio + oR[k], d2 = dx * dx + dz * dz;
          if (d2 >= r * r - 1e-6) continue;
          const d = Math.sqrt(d2); mexeu = bateu = true;
          if (d < 1e-5) pos.x += r; else { const f = (r + 1e-4) / d; pos.x = oX[k] + dx * f; pos.z = oZ[k] + dz * f; }
        }
      if (!mexeu) break;
    }
    return bateu;
  }

  // -------------------------------------------------------------- o que a câmera enxerga no chão
  // trapézio: do lado de cima (longe) z0/h0 ao de baixo (perto) z1/h1, relativo ao centro
  const vista = { x: 0, z: 0, z0: -26, h0: 49, z1: 9, h1: 17 }, raioV = V(), ultimo = { x: NaN, z: NaN, h0: 0, z0: 0, z1: 0 };
  function medirVista(pos, camera) {
    if (camera && camera.isPerspectiveCamera && camera.position.y > 3) {
      const ty = Math.tan(camera.fov * Math.PI / 360) / (camera.zoom || 1), tx = ty * camera.aspect, h = camera.position.y;
      let z0 = Infinity, z1 = -Infinity, h0 = 0, h1 = 0;
      for (let k = 0; k < 4; k++) {
        raioV.set(k & 1 ? tx : -tx, k & 2 ? ty : -ty, -1).applyQuaternion(camera.quaternion);
        const f = h / Math.max(0.3, -raioV.y), x = Math.min(58, Math.abs(raioV.x * f)), z = Math.max(-38, raioV.z * f);
        if (k & 2) { z0 = Math.min(z0, z); h0 = Math.max(h0, x); } else { z1 = Math.max(z1, z); h1 = Math.max(h1, x); }
      }
      vista.x = camera.position.x; vista.z = camera.position.z; vista.z0 = z0; vista.z1 = Math.max(z1, z0 + 4); vista.h0 = h0; vista.h1 = h1;
    } else { vista.x = pos.x; vista.z = pos.z + CFG.camera.recuo; vista.z0 = -31.5; vista.h0 = 49; vista.z1 = 2; vista.h1 = 16; }
  }
  function enxerga(cx, cz, folga) {
    const a = cz * TAM - vista.z, b = a + TAM;
    if (b < vista.z0 - folga || a > vista.z1 + folga) return false;
    const q = lim((Math.max(a, vista.z0) - vista.z0) / (vista.z1 - vista.z0), 0, 1), h = vista.h0 + (vista.h1 - vista.h0) * q + folga;
    const x = cx * TAM - vista.x;
    return x < h && x + TAM > -h;
  }
  const fila = [];
  let sujo = false;
  const distBloco = (b) => Math.abs((b.cx + 0.5) * TAM - vista.x) + Math.abs((b.cz + 0.5) * TAM - vista.z + 6);
  function planejar(pos) {
    // parte lógica
    let novos = false;
    const lx0 = Math.floor((pos.x - LOGICO_X) / TAM), lx1 = Math.floor((pos.x + LOGICO_X) / TAM), lz0 = Math.floor((pos.z - LOGICO_Z) / TAM), lz1 = Math.floor((pos.z + LOGICO_Z) / TAM);
    const vx = Math.max(vista.h0, vista.h1) + FOLGA;
    const x0 = Math.min(lx0, Math.floor((vista.x - vx) / TAM)), x1 = Math.max(lx1, Math.floor((vista.x + vx) / TAM));
    const z0 = Math.min(lz0, Math.floor((vista.z + vista.z0 - FOLGA) / TAM)), z1 = Math.max(lz1, Math.floor((vista.z + vista.z1 + FOLGA) / TAM));
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      const v = enxerga(cx, cz, FOLGA), k = chave(cx, cz); let b = blocos.get(k);
      if (!b) { if (!v && (cx < lx0 || cx > lx1 || cz < lz0 || cz > lz1)) continue; b = criarBloco(cx, cz); blocos.set(k, b); novos = true; }
      if (v && !b.ativo) { b.ativo = true; sujo = true; if (!b.vis) fila.push(b); }
    }
    for (const [k, b] of blocos) {
      if (b.ativo && !enxerga(b.cx, b.cz, FOLGA + HISTERESE)) { b.ativo = false; sujo = true; }
      if (b.cx < x0 - 1 || b.cx > x1 + 1 || b.cz < z0 - 1 || b.cz > z1 + 1) { if (b.ativo) sujo = true; b.ativo = false; blocos.delete(k); novos = true; }
    }
    for (let k = fila.length - 1; k >= 0; k--) if (!fila[k].ativo) fila.splice(k, 1);
    fila.sort((a, b) => distBloco(b) - distBloco(a)); // o mais perto fica no fim
    if (sitios.size > 600) sitios.clear();
    if (novos) montarGrade();
  }

  // -------------------------------------------------------------- luz
  const sol = new THREE.DirectionalLight('#ffe6b4', 3.5), ceu = new THREE.HemisphereLight('#d4f1ff', '#7f9f4a', 1.05);
  grupo.add(sol, sol.target, ceu);
  sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.radius = 3.2; sol.shadow.bias = -0.0012; sol.shadow.normalBias = 0.075; sol.shadow.intensity = 0.95;
  const eL = V(-9, 15, 3.5).normalize(), eR = V(1, 0, 0).addScaledVector(eL, -eL.x).normalize(), eU = V().crossVectors(eL, eR);
  sol.shadow.camera.up.copy(eU); sol.shadow.camera.near = 5; sol.shadow.camera.far = 110;
  const caixa = { r0: 0, r1: 0, u0: 0, u1: 0, h0: -1, z0: 0, z1: 0 };
  function ajustarSombra() {
    // retângulo do chão visível (com teto) visto pela luz; só muda se a proporção da tela mudar
    const h = Math.min(44, Math.max(vista.h0, vista.h1) + 1), z0 = vista.z0 - 1, z1 = vista.z1 + 3;
    if (Math.abs(h - caixa.h0) > 1.5 || Math.abs(z0 - caixa.z0) > 1.5 || Math.abs(z1 - caixa.z1) > 1.5) {
      caixa.h0 = h; caixa.z0 = z0; caixa.z1 = z1; caixa.r0 = caixa.u0 = Infinity; caixa.r1 = caixa.u1 = -Infinity;
      for (let k = 0; k < 8; k++) {
        raioV.set(k & 1 ? h : -h, k & 2 ? 4 : 0, k & 4 ? z1 : z0);
        const r = raioV.dot(eR), u = raioV.dot(eU);
        caixa.r0 = Math.min(caixa.r0, r); caixa.r1 = Math.max(caixa.r1, r); caixa.u0 = Math.min(caixa.u0, u); caixa.u1 = Math.max(caixa.u1, u);
      }
      const c = sol.shadow.camera; c.left = caixa.r0; c.right = caixa.r1; c.bottom = caixa.u0; c.top = caixa.u1; c.updateProjectionMatrix();
    }
    const tr = (caixa.r1 - caixa.r0) / 2048, tu = (caixa.u1 - caixa.u0) / 2048;
    const r = Math.round((vista.x * eR.x + vista.z * eR.z) / tr) * tr, u = Math.round((vista.x * eU.x + vista.z * eU.z) / tu) * tu, l = vista.x * eL.x + vista.z * eL.z;
    sol.target.position.set(0, 0, 0).addScaledVector(eR, r).addScaledVector(eU, u).addScaledVector(eL, l);
    sol.position.copy(sol.target.position).addScaledVector(eL, 60);
  }

  // -------------------------------------------------------------- borboletas
  const NB = 14, gB = new THREE.BufferGeometry();
  gB.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.1, 0.2, 0, 0.17, 0.15, 0, -0.03, 0, 0, -0.08, 0.13, 0, -0.16, 0, 0, 0.1, -0.2, 0, 0.17, -0.15, 0, -0.03, 0, 0, -0.08, -0.13, 0, -0.16], 3));
  gB.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4, 5, 7, 6, 5, 8, 7, 8, 9, 7]);
  const mB = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  mB.onBeforeCompile = (s) => { s.uniforms.uTempo = U.uTempo; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n uniform float uTempo;').replace('#include <begin_vertex>', 'vec3 transformed = position; float bate = 0.55 + 0.75 * sin(uTempo * 17.0 + float(gl_InstanceID) * 1.7); transformed.y += abs(position.x) * bate; transformed.x *= cos(bate * 0.9);'); };
  const borb = new THREE.InstancedMesh(gB, mB, NB); borb.name = 'borboletas'; borb.frustumCulled = false; borb.instanceMatrix.setUsage(THREE.DynamicDrawUsage); grupo.add(borb);
  ['#ff9a3c', '#5ab8ff', '#ffe14a', '#ff7fb5', '#ffffff'].forEach((h, k) => { for (let i = k; i < NB; i += 5) borb.setColorAt(i, C(h)); });
  function voar(t) {
    const m = borb.instanceMatrix.array, LX = 34, LZ = 26, cx = vista.x, cz = vista.z - 9;
    for (let k = 0; k < NB; k++) {
      let x = k * 13.7 + 2.2 * Math.sin(t * 0.7 + k * 2) + t * 0.35 * (k % 2 ? 1 : -1), z = k * 7.3 + 1.8 * Math.sin(t * 0.9 + k) + t * 0.2;
      const vx = 1.54 * Math.cos(t * 0.7 + k * 2) + 0.35 * (k % 2 ? 1 : -1), vz = 1.62 * Math.cos(t * 0.9 + k) + 0.2, a = Math.atan2(vx, vz), e = 1.15 + (k % 3) * 0.2, c = Math.cos(a) * e, s = Math.sin(a) * e, q = k * 16;
      x -= Math.round((x - cx) / LX) * LX; z -= Math.round((z - cz) / LZ) * LZ;
      m[q] = c; m[q + 2] = -s; m[q + 5] = e; m[q + 8] = s; m[q + 10] = c; m[q + 12] = x; m[q + 13] = 1.1 + 0.4 * Math.sin(t * 1.7 + k * 3) + (k % 4) * 0.25; m[q + 14] = z; m[q + 15] = 1;
    }
    borb.instanceMatrix.needsUpdate = true;
  }

  // -------------------------------------------------------------- laço
  function atualizar(pos, dt, t, camera) {
    U.uTempo.value = t % 6283.185;
    U.uJogador.value.set(pos.x, 0.7, pos.z);
    medirVista(pos, camera);
    if (camera) U.uCamera.value.copy(camera.position); else U.uCamera.value.set(vista.x, CFG.camera.altura, vista.z);
    if (!(Math.abs(vista.x - ultimo.x) < 1 && Math.abs(vista.z - ultimo.z) < 1 && Math.abs(vista.h0 - ultimo.h0) < 1.5 && Math.abs(vista.z0 - ultimo.z0) < 1.5 && Math.abs(vista.z1 - ultimo.z1) < 1.5)) {
      ultimo.x = vista.x; ultimo.z = vista.z; ultimo.h0 = vista.h0; ultimo.z0 = vista.z0; ultimo.z1 = vista.z1;
      planejar(pos);
    }
    // um bloco por quadro; o que já estaria na tela (salto, giro do celular) sai na hora
    let urgente = false;
    for (let k = fila.length - 1; k >= 0; k--) { const b = fila[k]; if (enxerga(b.cx, b.cz, 1.5)) { vestir(b); fila.splice(k, 1); urgente = true; } }
    if (fila.length && !urgente) vestir(fila.pop());
    if (Math.abs(vista.x - montado.x) > PASSO_VISTA || Math.abs(vista.z - montado.z) > PASSO_VISTA || Math.abs(vista.h0 - montado.h0) > 1.5) sujo = urgente = true;
    if (sujo && (urgente || !fila.length)) { montar(); sujo = fila.length > 0; }
    ajustarSombra();
    voar(t);
  }
  function bioma(x, z) { calcPesos(x, z); let m = 0; for (let b = 1; b < 4; b++) if (pesos[b] > pesos[m]) m = b; return BIOMAS[m]; }

  atualizar(V(0, 0, 0), 0, 0, null);
  while (fila.length) vestir(fila.pop());
  montar(); sujo = false;

  return { atualizar, colidir, livre, bioma,
    // só para testes e depuração
    estado: () => ({ blocos: blocos.size, ativos: [...blocos.values()].filter((b) => b.ativo).length, obstaculos: nObst, contagem: Object.fromEntries(malhas.map((m) => [m.name, [m.count, m.instanceMatrix.count]])) }), trilha };
}
