// Estudos de macaco xaolin, com os mesmos nomes de ossos do macaco do jogo: qualquer um deles
// pode ser usado com criarMacaco(moldeDe(id)).
import * as THREE from '../vendor/three.module.min.js';
import { Oficina, almofada, tubo, mistura } from './personagens.js';

const PI = Math.PI;
const VERM = '#e3202c', VERM_ESC = '#ad1220', OURO = '#ffbf2a', ATADURA = '#f1e6cf', PRETO = '#14100f';

// largo: ombros; cab: cabeça; orelha: 0 esconde; cabelo e juba em mechas; calca: 'larga' | 'curta' | 'saiote'
export const MODELOS = [
  { id: 'aprendiz', nome: 'O Aprendiz', frase: 'jovem, atrevido, cabelo espetado',
    pelo: '#8a4b22', pele: '#ffc490', olho: '#5a2d10', cabelo: '#4a2411', cabelo2: '#6b3818', mecha: 0.2, tipoCabelo: 'espetado', orelha: 1.15, largo: 0.92, cab: 1.12,
    calca: 'curta', pano: '#ff8a14', panoEsc: '#c95a08', cinto: VERM, faixaOmbro: '#ff8a14', cachecol: VERM, boca: 'sorriso', contas: false },
  { id: 'sombra', nome: 'Sombra', frase: 'ninja do mosteiro, ágil e silencioso',
    pelo: '#2c2422', pele: '#eeb487', olho: '#3a1c0c', cabelo: '#17120f', cabelo2: '#33291f', mecha: 0.25, tipoCabelo: 'varrido', orelha: 0.85, largo: 0.95, cab: 1.04,
    calca: 'larga', pano: '#1f7f7a', panoEsc: '#14524f', cinto: OURO, cachecol: VERM, boca: 'sorriso', costeleta: true, contas: false },
  { id: 'fogo', nome: 'Punho de Fogo', frase: 'juba em chamas, puro temperamento',
    pelo: '#f0870f', pele: '#6e5148', olho: '#ffb300', cabelo: '#ff9a12', cabelo2: '#ffd04a', mecha: 0.24, tipoCabelo: 'juba', orelha: 0, largo: 1, cab: 1.06, maos: '#6e5148',
    calca: 'larga', pano: '#33323f', panoEsc: '#1f1e28', cinto: VERM, cachecol: VERM, boca: 'grito', contas: false },
  { id: 'rei', nome: 'Rei Macaco', frase: 'inspirado na lenda de Sun Wukong',
    pelo: '#b8752a', pele: '#ffcf9c', olho: '#ff8c00', cabelo: '#d9962f', cabelo2: '#f3bd55', mecha: 0.2, tipoCabelo: 'juba', orelha: 0.8, largo: 1.03, cab: 1.06,
    calca: 'larga', pano: '#c81e28', panoEsc: '#8c1019', cinto: OURO, cachecol: '#ffb21a', cachecolEsc: '#d9820c', boca: 'sorriso', coroa: true, armadura: true, contas: false },
  { id: 'mestre', nome: 'Velho Mestre', frase: 'forte, cara fechada, já viu de tudo',
    pelo: '#d8cabb', pele: '#e8765c', olho: '#3a1c0c', cabelo: '#efe6da', cabelo2: '#c9b9a8', mecha: 0.24, tipoCabelo: 'varrido', orelha: 0.6, largo: 1.22, cab: 1.04, barba: 0.17,
    calca: 'larga', pano: '#4b3f63', panoEsc: '#31293f', cinto: OURO, cachecol: VERM, boca: 'serio', contas: true, cicatriz: true },
  { id: 'monge', nome: 'Monge do Vento', frase: 'sereno, barba longa, letal',
    pelo: '#8f8288', pele: '#3f373d', olho: '#ffc02e', cabelo: '#fbf6ec', cabelo2: '#ddd2c4', mecha: 0.32, tipoCabelo: 'longo', orelha: 0, largo: 0.9, cab: 1.02, barba: 0.3,
    calca: 'saiote', pano: '#3f58b8', panoEsc: '#c9b48c', cinto: '#2d3f8c', cachecol: VERM, boca: 'serio', contas: true, maos: '#4a4046' },
];

const moldes = {};
export function moldeDe(id) { return moldes[id] ??= esculpir(MODELOS.find((m) => m.id === id)); }

const RABO = ['rabo1', 'rabo2', 'rabo3', 'rabo4', 'rabo5'], FITA_E = ['fitaE1', 'fitaE2', 'fitaE3'], FITA_D = ['fitaD1', 'fitaD2', 'fitaD3'];

function esculpir(M) {
  const L = M.largo, k = 0.265 * M.cab, HY = 0.93 + k * 0.95; // k: raio da cabeça; HY: altura do centro dela
  const oy = HY + 0.03 * M.cab, oz = k * 0.86;
  const of = new Oficina({
    raiz: [null, 0, 0, 0],
    pernaE: ['raiz', 0.105 * L, 0.46, 0], pernaD: ['raiz', -0.105 * L, 0.46, 0],
    corpo: ['raiz', 0, 0.48, 0],
    bracoE: ['corpo', 0.225 * L, 0.84, 0], bracoD: ['corpo', -0.225 * L, 0.84, 0.02],
    cabeca: ['corpo', 0, 0.93, 0],
    olhos: ['cabeca', 0, oy, oz], xis: ['cabeca', 0, oy, oz], sobr: ['cabeca', 0, oy + 0.075 * M.cab, oz],
    saia: ['corpo', 0, 0.52, 0],
    rabo1: ['corpo', 0, 0.5, -0.13], rabo2: ['rabo1', 0.02, 0.4, -0.36], rabo3: ['rabo2', 0.05, 0.46, -0.62], rabo4: ['rabo3', 0.08, 0.72, -0.76], rabo5: ['rabo4', 0.1, 0.95, -0.64],
    fitaE1: ['corpo', 0.07, 0.93, -0.15], fitaE2: ['fitaE1', 0.17, 0.97, -0.36], fitaE3: ['fitaE2', 0.24, 0.93, -0.58],
    fitaD1: ['corpo', -0.05, 0.92, -0.16], fitaD2: ['fitaD1', -0.1, 0.89, -0.34], fitaD3: ['fitaD2', -0.17, 0.8, -0.5],
  }, true);
  const rel = (osso, x, y, z) => { const o = of.ossos[osso]; return [x - o[1], y - o[2], z - o[3]]; };
  const abs = (n) => { const o = of.ossos[n]; return [o[1], o[2], o[3]]; };
  const maos = M.maos || M.pele;
  // Mecha: cone macio que nasce em p, sai na direção d e se curva para c
  const mecha = (osso, p, d, c, comp, gros, cor) => {
    const m = [0, 1, 2].map((i) => p[i] + d[i] * comp * 0.55), f = [0, 1, 2].map((i) => p[i] + d[i] * comp * 0.8 + c[i] * comp * 0.45);
    of.poe(osso, tubo([[p[0] - d[0] * 0.03, p[1] - d[1] * 0.03, p[2] - d[2] * 0.03], m, f], (t) => gros * (1 - t * 0.93) * (1 + 0.5 * Math.sin(t * PI)), (t) => gros * 0.62 * (1 - t * 0.93) * (1 + 0.5 * Math.sin(t * PI)), 5, 6, Math.abs(d[0]) > 0.8 ? [0, 0, 1] : [1, 0, 0], 0.08), cor, rel(osso, 0, 0, 0));
  };

  // ---------------- tronco atlético
  of.poe('corpo', almofada(0.205 * L, 0.165, 0.145, 2.4, 28, 0.08), M.pelo, rel('corpo', 0, 0.79, 0));
  of.poe('corpo', almofada(0.15 * L, 0.17, 0.12, 2.2, 24), M.pelo, rel('corpo', 0, 0.62, 0));
  if (!M.armadura) {
    for (const s of [1, -1]) {
      of.poe('corpo', almofada(0.092 * L, 0.07, 0.045, 2.3, 18), M.pele, rel('corpo', s * 0.078 * L, 0.812, 0.12), { r: [-0.12, s * 0.2, s * -0.1] });
      for (let i = 0; i < 2; i++) of.poe('corpo', almofada(0.05 * L, 0.036, 0.03, 2.3, 12), M.pele, rel('corpo', s * 0.044 * L, 0.7 - i * 0.068, 0.108));
    }
    of.poe('corpo', almofada(0.105 * L, 0.14, 0.03, 2.2, 18), M.pele, rel('corpo', 0, 0.68, 0.098), { baixo: 0.35 });
  } else { // peitoral dourado com placas
    of.poe('corpo', almofada(0.222 * L, 0.155, 0.165, 2.6, 28, 0.06), OURO, rel('corpo', 0, 0.785, 0), { lustro: 0.55 });
    of.poe('corpo', almofada(0.166 * L, 0.12, 0.136, 2.4, 22), '#8c1019', rel('corpo', 0, 0.63, 0));
    for (const s of [1, -1]) {
      of.poe('corpo', new THREE.TorusGeometry(0.062, 0.014, 8, 24), '#c97a10', rel('corpo', s * 0.09, 0.79, 0.16), { r: [0, s * 0.3, 0], lustro: 0.6 });
      of.poe('corpo', almofada(0.036, 0.036, 0.02, 2, 12), VERM, rel('corpo', s * 0.09, 0.79, 0.158), { lustro: 0.9 });
      of.poe('corpo', almofada(0.115, 0.055, 0.12, 2.5, 18), OURO, rel('corpo', s * 0.255, 0.885, 0.01), { r: [0, 0, s * -0.45], lustro: 0.55 });
      of.poe('corpo', almofada(0.1, 0.04, 0.105, 2.5, 16), VERM_ESC, rel('corpo', s * 0.29, 0.835, 0.01), { r: [0, 0, s * -0.75] });
    }
  }
  if (M.faixaOmbro) { // manto de monge jogado num ombro só
    const n = 40, pos = [], idx = [], uv = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j < 4; j++) {
      const w = (i / n) * 2 * PI, l = (j / 3 - 0.5) * 0.17, U = [Math.cos(0.8), Math.sin(0.8)];
      const cx = U[0] * Math.cos(w) * 0.235 * L - U[1] * l, cy = 0.745 + U[1] * Math.cos(w) * 0.225 + U[0] * l, inch = j === 0 || j === 3 ? 0.0 : 0.018;
      pos.push(cx, cy, Math.sin(w) * (0.158 + inch)); uv.push(0, 0);
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j, b = a + 4; idx.push(a, a + 1, b, b, a + 1, b + 1, a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx.filter((_, i) => i % 12 < 6)); g.computeVertexNormals();
    of.poe('corpo', g, M.faixaOmbro, rel('corpo', 0, 0, 0));
    of.poe('corpo', almofada(0.1, 0.055, 0.125, 2.2, 16), M.faixaOmbro, rel('corpo', 0.165 * L, 0.905, 0), { r: [0, 0, -0.35] });
  }
  if (M.contas) for (let i = 0; i < 22; i++) { // colar de monge
    const w = (i / 22) * 2 * PI, fr = Math.sin(w), x = Math.cos(w) * 0.135 * L, y = 0.85 - Math.max(0, fr) * 0.12, z = fr > 0 ? 0.13 + fr * 0.05 : fr * 0.13;
    const r = i % 11 === 5 ? 0.036 : 0.026;
    of.poe('corpo', almofada(r, r, r, 2, 10), r > 0.03 ? OURO : '#6e2416', rel('corpo', x, y, z), { lustro: 0.75 });
  }

  // ---------------- calças, cinto, pernas e pés
  of.poe('saia', almofada(0.172 * L, 0.1, 0.142, 2.4, 22), M.pano, rel('saia', 0, 0.49, 0));
  for (const [n, s] of [['pernaE', 1], ['pernaD', -1]]) {
    const x = s * 0.018;
    if (M.calca === 'larga') {
      of.poe(n, tubo([[0, 0.05, 0], [x, -0.1, 0.02], [x, -0.24, 0.0], [x, -0.3, 0]], (t) => 0.095 + 0.052 * Math.sin(Math.min(1, t * 1.15) * PI) ** 0.8, undefined, 12, 16, [1, 0, 0], 0.1), M.pano, [0, 0, 0], { cor2: M.panoEsc, quando: (t) => t > 0.9, baixo: 0.35 });
      of.poe(n, tubo([[x, -0.25, 0], [x, -0.42, 0]], 0.058, 0.058, 6, 12, [1, 0, 0], 0.15), ATADURA);
      for (const y of [-0.31, -0.345, -0.38]) of.poe(n, new THREE.TorusGeometry(0.057, 0.009, 6, 16).rotateX(PI / 2 + 0.15 * s), '#c9b795', [x, y, 0]);
    } else {
      const curta = M.calca === 'curta';
      of.poe(n, tubo([[0, 0.03, 0], [x, -0.18, 0.02], [x, -0.42, 0]], (t) => 0.082 - 0.028 * t, undefined, 8, 12, [1, 0, 0], 0.12), M.pelo);
      if (curta) {
        of.poe(n, tubo([[0, 0.05, 0], [x, -0.07, 0.01], [x * 1.3, -0.17, 0.012]], (t) => 0.1 + 0.024 * t, undefined, 6, 16, [1, 0, 0], 0.07), M.pano, [0, 0, 0], { baixo: 0.35 });
        of.poe(n, new THREE.TorusGeometry(0.112, 0.019, 8, 22).rotateX(PI / 2), M.panoEsc, [x * 1.3, -0.165, 0.012]);
        of.poe(n, tubo([[x, -0.33, 0], [x, -0.42, 0]], 0.062, 0.062, 3, 12, [1, 0, 0], 0.2), ATADURA);
      }
    }
    of.poe(n, almofada(0.078, 0.046, 0.135, 2.3, 16), maos, [x * 1.4, -0.418, 0.055], { r: [0, s * 0.2, 0] });
    for (let d = -1; d <= 1; d++) of.poe(n, almofada(0.029, 0.029, 0.045, 2, 8), maos, [x * 1.4 + s * 0.034 + d * 0.046, -0.424, 0.178 - Math.abs(d) * 0.016]);
    of.poe(n, almofada(0.027, 0.027, 0.045, 2, 8), maos, [x * 1.4 - s * 0.062, -0.422, 0.1], { r: [0, -s * 0.8, 0] });
  }
  if (M.calca === 'saiote') { // saiote longo com barra clara
    const pf = [[0.135, 0.06], [0.175, 0.02], [0.22, -0.1], [0.275, -0.235], [0.285, -0.27], [0.255, -0.262], [0.19, -0.1]].map((p) => new THREE.Vector2(...p)).reverse();
    const g = new THREE.LatheGeometry(pf, 44), ps = g.attributes.position;
    for (let v = 0; v < ps.count; v++) { const x = ps.getX(v), z = ps.getZ(v), q = Math.max(0, -ps.getY(v) / 0.27), f = 1 + 0.085 * q * Math.cos(Math.atan2(x, z) * 8); ps.setX(v, x * f * L); ps.setZ(v, z * f * 0.95); ps.setY(v, ps.getY(v) - 0.02 * q * Math.cos(Math.atan2(x, z) * 8)); }
    g.computeVertexNormals();
    of.poe('saia', g, M.pano, [0, 0, 0], { cor2: M.panoEsc, quando: (_, p, v) => p.getY(v) < 0.29, baixo: 0.3 });
  }
  for (const [y, r] of [[0.565, 0.027], [0.527, 0.027]]) of.poe('saia', new THREE.TorusGeometry(0.158, r, 10, 30).rotateX(PI / 2).scale(L, 1, 0.83), M.cinto, rel('saia', 0, y, 0.004), { lustro: M.cinto === OURO ? 0.4 : 0 });
  of.poe('saia', almofada(0.05, 0.045, 0.035, 2.2, 12), M.cinto, rel('saia', 0.05, 0.545, 0.142));
  for (const [x, c] of [[0.04, 0.18], [0.085, 0.14]]) of.poe('saia', tubo([[x, 0.54, 0.145], [x + 0.015, 0.54 - c * 0.5, 0.185], [x + 0.03, 0.54 - c, 0.19]], (t) => 0.024 + 0.01 * t, 0.012, 5, 8, [1, 0, 0], 0.08), M.cinto, rel('saia', 0, 0, 0));

  // ---------------- braços: o direito (arma) à frente, o esquerdo de punho fechado
  const punho = (osso, p) => {
    of.poe(osso, almofada(0.062, 0.058, 0.062, 2.4, 14), maos, p);
    for (let d = 0; d < 4; d++) of.poe(osso, almofada(0.019, 0.026, 0.026, 2.3, 8), maos, [p[0] - 0.045 + d * 0.03, p[1] - 0.012, p[2] + 0.05]);
    of.poe(osso, almofada(0.02, 0.034, 0.024, 2, 8), maos, [p[0] - 0.056, p[1] + 0.012, p[2] + 0.028], { r: [0.5, 0, -0.3] });
  };
  for (const s of [1, -1]) if (!M.armadura) of.poe(s > 0 ? 'bracoE' : 'bracoD', almofada(0.084, 0.088, 0.084, 2.1, 16), M.faixaOmbro && s > 0 ? M.faixaOmbro : M.pelo, [s * 0.012, -0.012, 0]);
  const musculo = (t) => 0.056 + 0.02 * Math.sin(Math.min(1, t / 0.5) * PI) * (t < 0.5 ? 1 : 0) + 0.017 * Math.sin(Math.max(0, (t - 0.45) / 0.55) * PI);
  of.poe('bracoE', tubo([[0, 0, 0], [0.085, -0.13, -0.03], [0.125, -0.24, 0.02], [0.115, -0.34, 0.1]], (t) => musculo(t) * (0.9 + 0.12 * L), undefined, 14, 12, [0, 0, 1], 0.08), M.pelo);
  of.poe('bracoE', tubo([[0.125, -0.25, 0.028], [0.117, -0.33, 0.09]], 0.085, 0.085, 4, 14, [0, 0, 1], 0.2), M.armadura ? OURO : ATADURA, [0, 0, 0], { lustro: M.armadura ? 0.55 : 0 });
  punho('bracoE', [0.112, -0.38, 0.13]);
  of.poe('bracoD', tubo([[0.03, 0, -0.02], [-0.07, -0.05, 0.12], [-0.12, -0.01, 0.3], [-0.12, 0.02, 0.46]], (t) => musculo(t) * (0.92 + 0.12 * L), undefined, 14, 12, [1, 0, 0], 0.08), M.pelo);
  of.poe('bracoD', tubo([[-0.12, 0.003, 0.34], [-0.12, 0.018, 0.45]], 0.084, 0.084, 4, 14, [1, 0, 0], 0.2), M.armadura ? OURO : ATADURA, [0, 0, 0], { lustro: M.armadura ? 0.55 : 0 });
  punho('bracoD', [-0.12, 0.02, 0.51]);

  // ---------------- cachecol: volta grossa no pescoço e duas pontas ao vento
  const c1 = M.cachecol, c2 = M.cachecolEsc || VERM_ESC;
  of.poe('corpo', new THREE.TorusGeometry(0.128, 0.052, 12, 32).rotateX(PI / 2).scale(1.08, 0.95, 1), c1, rel('corpo', 0, 0.94, 0.005), { r: [0.16, 0, 0] });
  of.poe('corpo', new THREE.TorusGeometry(0.143, 0.042, 12, 32).rotateX(PI / 2).scale(1.06, 0.95, 1), c2, rel('corpo', 0, 0.895, 0.012), { r: [0.28, 0, 0.08] });
  const larg = (t) => 0.056 + 0.062 * t;
  of.poe('raiz', tubo([[0.05, 0.93, -0.12], abs('fitaE2'), abs('fitaE3'), [0.27, 0.96, -0.8], [0.34, 0.88, -0.95]], larg, 0.014, 14, 8, [0.45, 0.9, 0], 0.03), c1, [0, 0, 0], { cadeia: FITA_E });
  of.poe('raiz', tubo([[-0.04, 0.92, -0.12], abs('fitaD2'), abs('fitaD3'), [-0.23, 0.8, -0.68]], larg, 0.014, 12, 8, [-0.45, 0.9, 0], 0.03), c2, [0, 0, 0], { cadeia: FITA_D });

  // ---------------- cabeça
  const c = (x, y, z) => rel('cabeca', x * k, HY + y * k, z * k); // coordenadas em raios da cabeça
  of.poe('cabeca', almofada(k * 0.94, k * 0.97, k * 0.92, 2.1, 30), M.pelo, c(0, 0.04, -0.03));
  const juba = M.tipoCabelo === 'juba';
  for (const s of [1, -1]) {
    if (M.orelha) {
      const e = M.orelha;
      of.poe('cabeca', almofada(k * 0.36 * e, k * 0.42 * e, k * 0.12, 2.1, 18), M.pele, c(s * (0.98 + 0.18 * e), 0.02, -0.08), { r: [0, s * 0.55, s * -0.18] });
      of.poe('cabeca', almofada(k * 0.24 * e, k * 0.29 * e, k * 0.08, 2.1, 14), new THREE.Color(M.pele).multiplyScalar(0.72), c(s * (0.99 + 0.17 * e), 0.01, 0.0), { r: [0, s * 0.55, s * -0.18] });
    }
    of.poe('cabeca', almofada(k * 0.44, k * 0.43, k * 0.3, 2.2, 20), M.pele, c(s * 0.33, 0.1, 0.62), { r: [0, s * 0.34, 0] }); // contorno do olho
    of.poe('cabeca', almofada(k * 0.2, k * 0.13, k * 0.1, 2, 12), M.pele, c(s * 0.52, -0.22, 0.72), { r: [0, s * 0.6, 0] }); // maçã do rosto
  }
  // Focinho, nariz e boca
  const escuro = new THREE.Color(M.pele).multiplyScalar(M.pele === '#3f373d' ? 0.55 : 0.62);
  of.poe('cabeca', almofada(k * 0.52, k * 0.37, k * 0.44, 2.3, 24), M.pele, c(0, -0.4, 0.66));
  of.poe('cabeca', almofada(k * 0.17, k * 0.2, k * 0.2, 2.1, 14), M.pele, c(0, -0.09, 0.94), { r: [0.35, 0, 0] });
  for (const s of [1, -1]) of.poe('cabeca', almofada(k * 0.05, k * 0.035, k * 0.03, 2, 8), PRETO, c(s * 0.075, -0.17, 1.125), { r: [0, s * 0.3, s * 0.4] });
  const zb = (x) => 0.66 + 0.445 * Math.sqrt(Math.max(0, 1 - (x / 0.56) ** 2)); // frente do focinho
  if (M.boca === 'serio') {
    of.poe('cabeca', tubo([-0.3, -0.12, 0.08, 0.3].map((x, i) => [x, [-0.56, -0.47, -0.46, -0.57][i], zb(x) - 0.02]).map(([x, y, z]) => [x * k, y * k, z * k]), k * 0.032, undefined, 8, 6, [0, 0, 1], 0.1), escuro, c(0, 0, 0));
  } else {
    const grito = M.boca === 'grito', pts = [-0.34, -0.14, 0.12, 0.38];
    const ys = grito ? [-0.46, -0.5, -0.5, -0.44] : [-0.46, -0.52, -0.48, -0.32];
    of.poe('cabeca', tubo(pts.map((x, i) => [x * k, ys[i] * k, (zb(x) - 0.035) * k]), (t) => k * (grito ? 0.15 : 0.1) * Math.sin(PI * (0.12 + t * 0.8)), k * 0.055, 12, 10, [0, 1, 0], 0.08), '#4a1010', c(0, 0, 0));
    of.poe('cabeca', tubo(pts.map((x, i) => [x * 0.86 * k, (ys[i] + (grito ? 0.07 : 0.022)) * k, (zb(x * 0.86) - 0.012) * k]), (t) => k * (grito ? 0.045 : 0.062) * Math.sin(PI * (0.15 + t * 0.75)), k * 0.045, 12, 8, [0, 1, 0], 0.08), '#fffaf0', c(0, 0, 0), { baixo: 0.05 });
    for (const x of grito ? [-0.2, 0.22] : [0.24]) of.poe('cabeca', tubo([[x * k, -0.43 * k, (zb(x) + 0.015) * k], [x * k, (grito ? -0.6 : -0.56) * k, (zb(x) + 0.03) * k]], (t) => k * 0.055 * (1 - 0.8 * t), undefined, 3, 7, [1, 0, 0], 0.1), '#fffaf0', c(0, 0, 0), { baixo: 0.05 });
  }
  // Olhos semicerrados: a pálpebra inclinada dá o olhar de mau
  for (const s of [1, -1]) {
    const x = s * 0.3 * k;
    of.poe('olhos', almofada(k * 0.225, k * 0.215, k * 0.12, 2.1, 20), '#fffdf6', [x, 0, k * 0.0], { r: [0, s * 0.24, 0], lustro: 0.8, baixo: 0.05 });
    of.poe('olhos', almofada(k * 0.135, k * 0.15, k * 0.07, 2, 16), M.olho, [x - s * 0.035 * k, -0.01 * k, k * 0.075], { r: [0, s * 0.22, 0], lustro: 1 });
    of.poe('olhos', almofada(k * 0.078, k * 0.09, k * 0.05, 2, 12), PRETO, [x - s * 0.04 * k, -0.01 * k, k * 0.108], { r: [0, s * 0.22, 0], lustro: 1 });
    of.poe('olhos', almofada(k * 0.036, k * 0.04, k * 0.022, 2, 8), '#ffffff', [x - s * 0.04 * k + 0.045 * k, 0.05 * k, k * 0.15], { baixo: 0 });
    of.poe('olhos', almofada(k * 0.27, k * 0.13, k * 0.17, 2.2, 16), escuro, [x, k * 0.165, k * 0.02], { r: [0.1, s * 0.24, s * 0.3] });
    // Sobrancelha em cunha
    of.poe('sobr', tubo([[s * 0.07 * k, -0.13 * k, 0.2 * k], [s * 0.32 * k, 0.03 * k, 0.17 * k], [s * 0.66 * k, 0.16 * k, -0.06 * k]], (t) => k * 0.095 * (1 - 0.7 * t), k * 0.075, 7, 10, [0, 1, 0], 0.12), M.barba ? M.cabelo : M.cabelo, [0, 0, 0]);
    for (const r of [0.8, -0.8]) of.poe('xis', almofada(k * 0.06, k * 0.25, k * 0.05, 2.5, 8), PRETO, [x, 0, k * 0.14], { r: [0, 0, r] });
  }
  if (M.cicatriz) of.poe('cabeca', tubo([[0.44, 0.52, 0.8], [0.4, 0.1, 1.0], [0.46, -0.24, 0.9]].map((p) => p.map((v) => v * k)), k * 0.028, undefined, 6, 6, [1, 0, 0], 0.1), '#ffd2c0', c(0, 0, 0));

  // ---------------- cabelo e juba em mechas
  const sorte = (i) => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5; return v - Math.floor(v); };
  const norm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
  const N = juba ? 130 : 116;
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 1.75, r = Math.sqrt(Math.max(0, 1 - y * y)), w = i * 2.39996, d = [Math.cos(w) * r, y, Math.sin(w) * r];
    if (d[2] > 0.3 && d[1] < (juba ? 0.52 : 0.46) && !(Math.abs(d[0]) > 0.72)) continue; // rosto livre
    if (d[2] > 0.12 && d[1] < 0.35 && !juba && !M.costeleta) continue;
    if (M.orelha && !juba && Math.abs(d[0]) > 0.72 && d[1] < 0.42) continue;
    if (!juba && M.tipoCabelo !== 'longo' && d[1] < -0.25) continue;
    const p = [d[0] * k * 0.88, HY + (0.04 + d[1] * 0.9) * k, d[2] * k * 0.84];
    let dir, curva, comp = M.mecha * (0.8 + 0.45 * sorte(i));
    if (M.tipoCabelo === 'espetado') { dir = norm([d[0] * 0.8, d[1] + 0.55, d[2] - 0.25]); curva = [d[0] * 0.2, 0.25, 0.35]; }
    else if (M.tipoCabelo === 'varrido') { dir = norm([d[0] * 0.8, d[1] * 0.6 + 0.3, d[2] - 0.85]); curva = [d[0] * 0.3, 0.35, -0.7]; }
    else if (juba) { dir = norm([d[0] * 1.1, d[1] * 0.85 + 0.12, d[2] * 0.7 - 0.3]); curva = [d[0] * 0.3, 0.6, -0.35]; if (d[2] > 0.1) comp *= 0.85; }
    else { dir = norm([d[0] * 0.9, d[1] * 0.45 + 0.12, d[2] - 0.7]); curva = [d[0] * 0.25, -0.75, -0.6]; }
    mecha('cabeca', p, dir, curva, comp, k * 0.2, sorte(i + 50) > 0.62 ? M.cabelo2 : M.cabelo);
  }
  if (M.tipoCabelo === 'espetado') for (const x of [-0.35, -0.05, 0.28]) mecha('cabeca', [x * k, HY + 0.82 * k, 0.45 * k], norm([x * 0.6, 0.9, 0.35]), [x, 0.1, 0.7], M.mecha * 1.05, k * 0.2, M.cabelo); // franja
  if (M.costeleta) for (const s of [1, -1]) for (let i = 0; i < 4; i++) mecha('cabeca', [s * 0.8 * k, HY + (0.1 - i * 0.22) * k, 0.38 * k], norm([s * 0.7, -0.35, 0.05]), [0, -0.8, -0.2], 0.11, k * 0.15, M.cabelo);
  if (M.barba) for (let i = 0; i < 17; i++) { // barba no contorno do queixo
    const a = (i / 16 - 0.5) * 2, x = a * 0.78, z = 0.86 - a * a * 0.55, y = -0.62 + a * a * 0.42;
    mecha('cabeca', [x * k, HY + y * k, z * k], norm([a * 0.6, -0.9, 0.22]), [a * 0.2, -0.7, -0.1], M.barba * (1.05 - 0.45 * Math.abs(a)) * (0.85 + 0.3 * sorte(i)), k * 0.17, i % 3 ? M.cabelo : M.cabelo2);
  }
  if (M.coroa) { // tiara dourada com joia e as duas penas longas da ópera
    of.poe('cabeca', new THREE.TorusGeometry(k * 0.97, k * 0.075, 10, 36).rotateX(PI / 2), OURO, c(0, 0.44, 0), { r: [-0.2, 0, 0], lustro: 0.7 });
    of.poe('cabeca', almofada(k * 0.17, k * 0.22, k * 0.08, 2.2, 14), OURO, c(0, 0.72, 0.95), { r: [-0.25, 0, 0], lustro: 0.7 });
    of.poe('cabeca', almofada(k * 0.09, k * 0.12, k * 0.07, 2, 12), VERM, c(0, 0.72, 1.01), { r: [-0.25, 0, 0], lustro: 1 });
    for (const s of [1, -1]) of.poe('cabeca', tubo([[s * 0.35, 0.8, 0.35], [s * 0.7, 2.0, 0.1], [s * 1.25, 2.5, -1.1], [s * 1.6, 1.9, -2.3]].map((p) => p.map((v) => v * k)), (t) => k * (0.05 + 0.1 * Math.sin(t * PI) ** 0.7), k * 0.03, 22, 7, [1, 0, 0], 0.05), VERM, c(0, 0, 0), { cor2: OURO, quando: (t) => Math.floor(t * 9) % 2 === 0 });
  }
  // Tufos de pelo nos cotovelos
  for (const [o, p, d] of [['bracoE', [0.13, -0.17, -0.05], [0.4, -0.1, -0.9]], ['bracoD', [-0.13, -0.05, 0.1], [-0.75, -0.2, -0.6]]]) if (!M.armadura) for (let i = -1; i <= 1; i++) {
    const a = of.ossos[o]; mecha(o, [a[1] + p[0], a[2] + p[1] + i * 0.03, a[3] + p[2]], norm([d[0], d[1] + i * 0.35, d[2]]), [0, -0.3, -0.3], 0.085, 0.03, M.pelo);
  }
  of.poe('raiz', tubo([[0, 0.52, -0.1], abs('rabo2'), abs('rabo3'), abs('rabo4'), abs('rabo5'), [0.1, 0.99, -0.48], [0.09, 0.89, -0.42]], (t) => 0.036 + 0.014 * t, undefined, 26, 10, [1, 0, 0], 0.06), M.pelo, [0, 0, 0], { cadeia: RABO });
  return { ...of.fechar(2.2, 0.75), vento: 0.6 };
}
