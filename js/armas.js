// Armas de brinquedo da selva: definições, modelos, tiros, itens no chão e partículas.
// Tudo que se repete é InstancedMesh com capacidade fixa; nada é alocado por quadro.
import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/addons/BufferGeometryUtils.js';

// ------------------------------------------------------------------ definições
// `abertura` é o ângulo total: com 1 projétil vira dispersão aleatória, com vários vira leque.
// `dano` e `empurrao` valem por projétil. `rajada` (extra) = segundos entre os projéteis do mesmo disparo.
export const ARMAS = {
  // o id não é 'banana' porque esse é o tipo do item de vida
  banana_pistola: {
    id: 'banana_pistola', nome: 'Pistola de Banana', cor: '#ffd21f',
    dano: 1, cadencia: 4.5, velocidade: 19, alcance: 13, projeteis: 1, abertura: 0.03, raio: 0.2,
    municao: Infinity, atravessa: false, explode: 0, empurrao: 2, som: 'pistola',
  },
  coquinhos: {
    id: 'coquinhos', nome: 'Metralhadora de Coquinhos', cor: '#ff7a2a',
    dano: 0.8, cadencia: 11, velocidade: 24, alcance: 14, projeteis: 1, abertura: 0.17, raio: 0.14,
    municao: 90, atravessa: false, explode: 0, empurrao: 1.2, som: 'metralhadora',
  },
  abacaxi: {
    id: 'abacaxi', nome: 'Escopeta de Abacaxi', cor: '#ffab1a',
    dano: 1, cadencia: 1.4, velocidade: 23, alcance: 6.5, projeteis: 7, abertura: 0.56, raio: 0.17,
    municao: 18, atravessa: false, explode: 0, empurrao: 4, som: 'escopeta',
  },
  coco: {
    id: 'coco', nome: 'Bazuca de Coco', cor: '#ff4b3a',
    dano: 7, cadencia: 0.95, velocidade: 14, alcance: 13, projeteis: 1, abertura: 0, raio: 0.3,
    municao: 8, atravessa: false, explode: 2.9, empurrao: 9, som: 'bazuca',
  },
  zarabatana: {
    id: 'zarabatana', nome: 'Zarabatana de Bambu', cor: '#8fe23c',
    dano: 3, cadencia: 2.4, velocidade: 36, alcance: 21, projeteis: 1, abertura: 0, raio: 0.16,
    municao: 26, atravessa: true, explode: 0, empurrao: 1.5, som: 'zarabatana',
  },
  tucano: {
    id: 'tucano', nome: 'Raio Tucano', cor: '#35d6ff',
    dano: 1.5, cadencia: 2.3, velocidade: 27, alcance: 16, projeteis: 3, abertura: 0.13, raio: 0.24,
    municao: 32, atravessa: false, explode: 0, empurrao: 2.5, som: 'raio', rajada: 0.06,
  },
};
export const ORDEM = ['banana_pistola', 'coquinhos', 'abacaxi', 'coco', 'zarabatana', 'tucano'];

const ALTURA_TIRO = 0.7;
const RECUO = 0.75; // a varredura começa atrás da boca do cano: pega quem está colado no macaco
const AMPLIA = 1.35; // projéteis desenhados maiores que a colisão: a câmera está longe
const PI = Math.PI;

// ------------------------------------------------------------------ oficina de geometria
const _cor = new THREE.Color();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

// Prepara uma peça: cor por vértice, posição, rotação e escala. `brilho` > 1 deixa a cor "acesa".
function peca(geo, cor, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], brilho = 1 } = {}) {
  geo.deleteAttribute('uv');
  const n = geo.attributes.position.count;
  if (!geo.index) {
    const idx = new Uint16Array(n);
    for (let i = 0; i < n; i++) idx[i] = i;
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  if (cor !== null) {
    _cor.set(cor).multiplyScalar(brilho);
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) _cor.toArray(a, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  }
  if (typeof s === 'number') s = [s, s, s];
  _m.compose(_p.set(...p), _q.setFromEuler(new THREE.Euler(...r)), _s.set(...s));
  return geo.applyMatrix4(_m);
}
function fundir(lista) {
  const g = mergeGeometries(lista, false);
  lista.forEach((l) => l.dispose());
  return g;
}
const esfera = (r, a = 12, b = 9) => new THREE.SphereGeometry(r, a, b);
// Cilindro ao longo de Z, de z0 (raio r0) a z1 (raio r1).
function cano(r0, r1, z0, z1, lados = 14, aberto = false) {
  const g = new THREE.CylinderGeometry(r1, r0, z1 - z0, lados, 1, aberto);
  g.rotateX(PI / 2);
  return g.translate(0, 0, (z0 + z1) / 2);
}
// Rosca com o furo voltado para Z.
const argola = (r, tubo, z, lados = 16) => new THREE.TorusGeometry(r, tubo, 7, lados).translate(0, 0, z);
// Caixa de cantos arredondados (esfera "quadrada"): cara de massinha.
function bloco(x, y, z, quina = 0.35) {
  const g = new THREE.BoxGeometry(1, 1, 1, 4, 4, 4);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    _p.fromBufferAttribute(pos, i);
    const d = _s.copy(_p).normalize().multiplyScalar(0.62);
    _p.lerp(d, quina);
    pos.setXYZ(i, _p.x * x, _p.y * y, _p.z * z);
  }
  g.computeVertexNormals();
  return g;
}
// Banana ao longo de Z, pontas curvadas para +Y, com cabinho e pontinha escuros.
function banana(comp, raio, curva, cor, corPonta, brilho = 1) {
  const g = new THREE.CylinderGeometry(1, 1, 1, 10, 14);
  const pos = g.attributes.position;
  const cores = new Float32Array(pos.count * 3);
  const a = new THREE.Color(cor).multiplyScalar(brilho);
  const b = new THREE.Color(corPonta);
  const R = comp / curva;
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) + 0.5;
    const x = pos.getX(i), z = pos.getZ(i);
    const fi = Math.atan2(z, x), d = Math.min(1, Math.hypot(x, z));
    let r = raio * (0.3 + 0.7 * Math.pow(Math.sin(PI * Math.min(1, Math.max(0, t * 0.94 + 0.03))), 0.55));
    if (t > 0.93) r = raio * 0.3;
    r *= 1 + 0.06 * Math.cos(fi * 5);
    const o = (t - 0.5) * curva;
    const nr = R + Math.sin(fi) * r * d; // sinal mantém as faces para fora
    pos.setXYZ(i, Math.cos(fi) * r * d, R - nr * Math.cos(o), nr * Math.sin(o));
    _cor.copy(a).lerp(b, t > 0.9 || t < 0.05 ? 1 : 0).toArray(cores, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cores, 3));
  g.computeVertexNormals();
  return peca(g, null);
}
// Folha/pena chata e pontuda ao longo de +Z, começando na origem.
function folha(larg, comp, grossura, cor, op) {
  const g = new THREE.SphereGeometry(1, 8, 6);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = (pos.getZ(i) + 1) / 2;
    pos.setXYZ(i, pos.getX(i) * larg * 0.5 * (1.25 - z * 0.75), pos.getY(i) * grossura, z * comp);
  }
  g.computeVertexNormals();
  return peca(g, cor, op);
}

// ------------------------------------------------------------------ modelos das armas
// Origem = punho. Cano para +Z. `ponta` = boca do cano.
const MOLDES = {
  banana_pistola() {
    const l = [];
    // corpo: banana gorda com a casca aberta na frente e a fruta saindo
    const corpo = banana(0.76, 0.15, 0.8, '#ffc400', '#6b4218');
    corpo.rotateY(PI); // cabinho para trás
    l.push(peca(corpo, null, { p: [0, 0.07, 0.12] }));
    l.push(peca(cano(0.105, 0.085, 0.3, 0.62, 12), '#fff0bd', { p: [0, 0.1, 0] }));
    l.push(peca(esfera(0.085, 12, 8), '#fff0bd', { p: [0, 0.1, 0.62], s: [1, 1, 0.6] }));
    l.push(peca(cano(0.05, 0.05, 0.6, 0.678, 10), '#5b3413', { p: [0, 0.1, 0] }));
    for (let i = 0; i < 4; i++) {
      const a = i * PI / 2 + PI / 4;
      const f = folha(0.2, 0.34, 0.022, i % 2 ? '#ffc400' : '#ffe04a', { r: [-0.95, 0, 0] });
      l.push(peca(f, null, { p: [Math.sin(a) * 0.08, 0.1 + Math.cos(a) * 0.08, 0.3], r: [0, 0, -a] }));
    }
    // punho e gatilho
    l.push(peca(bloco(0.13, 0.27, 0.15, 0.5), '#8a4b1f', { p: [0, -0.15, 0], r: [0.25, 0, 0] }));
    l.push(peca(new THREE.TorusGeometry(0.06, 0.016, 6, 12), '#ff5a3c', { p: [0, -0.06, 0.14], r: [0, PI / 2, 0] }));
    // adesivo de fruta
    l.push(peca(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 14), '#2f7dff', { p: [0, 0.222, 0.1] }));
    l.push(peca(new THREE.CylinderGeometry(0.03, 0.03, 0.025, 10), '#ffffff', { p: [0, 0.225, 0.1] }));
    return { l, ponta: [0, 0.1, 0.7] };
  },

  coquinhos() {
    const l = [];
    l.push(peca(bloco(0.27, 0.22, 0.52), '#ff6a1f', { p: [0, 0.06, 0.05] }));
    l.push(peca(bloco(0.29, 0.07, 0.3), '#ffd23f', { p: [0, 0.05, 0.03] }));
    // três canos de bambu amarrados
    for (let i = 0; i < 3; i++) {
      const a = i * PI * 2 / 3 + PI / 2, x = Math.cos(a) * 0.075, y = 0.09 + Math.sin(a) * 0.075;
      l.push(peca(cano(0.062, 0.062, 0.25, 0.86, 10), '#e9d06a', { p: [x, y, 0] }));
      l.push(peca(cano(0.074, 0.074, 0.81, 0.87, 10), '#b98a2e', { p: [x, y, 0] }));
      l.push(peca(cano(0.042, 0.042, 0.86, 0.876, 8), '#2b1a0c', { p: [x, y, 0] }));
    }
    l.push(peca(argola(0.15, 0.034, 0.42), '#e63329', { p: [0, 0.09, 0] }));
    l.push(peca(argola(0.15, 0.034, 0.68), '#e63329', { p: [0, 0.09, 0] }));
    // tigela cheia de coquinhos
    l.push(peca(new THREE.CylinderGeometry(0.235, 0.15, 0.15, 18), '#2fae4e', { p: [0, 0.24, 0.02] }));
    l.push(peca(new THREE.TorusGeometry(0.23, 0.032, 7, 20), '#7be04a', { p: [0, 0.315, 0.02], r: [PI / 2, 0, 0] }));
    const tons = ['#8b4a1e', '#a65c26', '#74380f'];
    for (let i = 0; i < 6; i++) {
      const a = i * PI / 3;
      l.push(peca(esfera(0.085, 9, 7), tons[i % 3], { p: [Math.cos(a) * 0.13, 0.34, 0.02 + Math.sin(a) * 0.13] }));
    }
    l.push(peca(esfera(0.09, 9, 7), '#c2712f', { p: [0, 0.4, 0.02] }));
    // coronha e punho
    l.push(peca(bloco(0.15, 0.18, 0.26, 0.45), '#8a4b1f', { p: [0, 0.03, -0.29] }));
    l.push(peca(bloco(0.12, 0.26, 0.13, 0.5), '#8a4b1f', { p: [0, -0.14, 0], r: [0.2, 0, 0] }));
    return { l, ponta: [0, 0.1, 0.9] };
  },

  abacaxi() {
    const l = [];
    // corpo de abacaxi com gomos em espiral
    l.push(peca(esfera(0.2, 14, 12), '#f59a12', { p: [0, 0.08, 0.08], s: [1, 0.95, 1.5] }));
    for (let i = 0; i < 46; i++) {
      const u = 1 - 2 * (i + 0.5) / 46, a = i * 2.39996, rr = Math.sqrt(1 - u * u);
      const g = new THREE.ConeGeometry(0.052, 0.05, 4);
      const n = _s.set(Math.cos(a) * rr, Math.sin(a) * rr, u);
      const dir = new THREE.Vector3(n.x, n.y, n.z / 1.5).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      const pos = [n.x * 0.202, 0.08 + n.y * 0.192, 0.08 + n.z * 0.303];
      g.applyQuaternion(q);
      l.push(peca(g, i % 2 ? '#ffc62e' : '#ffdd55', { p: pos }));
    }
    // coroa de folhas como coronha
    for (let i = 0; i < 13; i++) {
      const dentro = i >= 8, a = i * PI * 2 / (dentro ? 5 : 8);
      const ab = dentro ? 0.25 : 0.72;
      const f = folha(0.12, dentro ? 0.36 : 0.32, 0.02, dentro ? '#8fe23c' : i % 2 ? '#2fae4e' : '#49c94f', { r: [ab, 0, 0] });
      l.push(peca(f.rotateY(PI), null, { p: [0, 0.08, -0.17], r: [0, 0, a] }));
    }
    // cano duplo com boca de sino
    for (const x of [-0.082, 0.082]) {
      l.push(peca(cano(0.075, 0.075, 0.3, 0.7, 12), '#b5562a', { p: [x, 0.1, 0] }));
      l.push(peca(cano(0.075, 0.105, 0.66, 0.8, 14), '#ff4f7b', { p: [x, 0.1, 0] }));
      l.push(peca(cano(0.076, 0.076, 0.79, 0.806, 12), '#2b1420', { p: [x, 0.1, 0] }));
    }
    l.push(peca(bloco(0.36, 0.1, 0.1, 0.3), '#fff3cf', { p: [0, 0.1, 0.48] }));
    l.push(peca(bloco(0.12, 0.26, 0.14, 0.5), '#7a3f1a', { p: [0, -0.16, 0], r: [0.25, 0, 0] }));
    return { l, ponta: [0, 0.1, 0.82] };
  },

  coco() {
    const l = [], y = 0.1;
    l.push(peca(cano(0.155, 0.155, -0.36, 0.56, 18), '#e8372c', { p: [0, y, 0] }));
    for (const z of [-0.2, 0.06, 0.32]) l.push(peca(cano(0.163, 0.163, z - 0.05, z + 0.05, 18), '#fff3da', { p: [0, y, 0] }));
    // traseira em sino, com furo escuro
    l.push(peca(cano(0.21, 0.15, -0.5, -0.32, 18), '#ffb71f', { p: [0, y, 0] }));
    l.push(peca(cano(0.15, 0.15, -0.51, -0.49, 14), '#3a1410', { p: [0, y, 0] }));
    // boca: metade de coco, casca marrom por fora e polpa branca por dentro
    l.push(peca(cano(0.16, 0.265, 0.44, 0.62, 20), '#7a431d', { p: [0, y, 0] }));
    l.push(peca(argola(0.235, 0.036, 0.62, 22), '#6a3715', { p: [0, y, 0] }));
    l.push(peca(argola(0.195, 0.034, 0.63, 22), '#ffffff', { p: [0, y, 0], brilho: 1.15 }));
    // coco carregado, saindo da boca
    l.push(peca(esfera(0.17, 14, 11), '#9a5a2a', { p: [0, y, 0.64] }));
    for (const a of [0.5, 2.6, 4.7]) l.push(peca(esfera(0.03, 7, 5), '#3a1e0c', { p: [Math.cos(a) * 0.055, y + Math.sin(a) * 0.055, 0.795], s: [1, 1, 0.5] }));
    // mira de folha e estrela no topo
    l.push(folha(0.17, 0.3, 0.02, '#49c94f', { p: [0.14, y + 0.12, 0.1], r: [-0.25, 0.5, -0.6] }));
    l.push(folha(0.17, 0.3, 0.02, '#8fe23c', { p: [-0.14, y + 0.12, 0.1], r: [-0.25, -0.5, 0.6] }));
    l.push(peca(bloco(0.08, 0.1, 0.12, 0.3), '#ffb71f', { p: [0, y + 0.18, 0.06] }));
    l.push(peca(bloco(0.12, 0.26, 0.13, 0.5), '#7a3f1a', { p: [0, -0.16, 0] }));
    return { l, ponta: [0, y, 0.82] };
  },

  zarabatana() {
    const l = [], y = 0.08;
    l.push(peca(cano(0.068, 0.058, -0.32, 0.84, 12), '#a5e04a', { p: [0, y, 0] }));
    for (const z of [-0.18, 0.12, 0.42, 0.7]) {
      l.push(peca(argola(0.066, 0.02, z, 12), '#5fa82a', { p: [0, y, 0] }));
    }
    // bocal e ponta
    l.push(peca(cano(0.11, 0.062, -0.4, -0.3, 14), '#ff5fa2', { p: [0, y, 0] }));
    l.push(peca(cano(0.06, 0.095, 0.8, 0.88, 14), '#ff5fa2', { p: [0, y, 0] }));
    l.push(peca(cano(0.045, 0.045, 0.87, 0.886, 10), '#1f3310', { p: [0, y, 0] }));
    // amarração colorida
    [['#8b4dff', 0.2], ['#ffd23f', 0.255], ['#8b4dff', 0.31]].forEach(([c, z]) => l.push(peca(argola(0.074, 0.03, z, 12), c, { p: [0, y, 0] })));
    // leque de penas: é o que se lê de cima
    const penas = [['#ff3d3d', 1.0], ['#ffd23f', 0.55], ['#2f9dff', -0.55], ['#ff3d3d', -1.0]];
    for (const [c, a] of penas) {
      const f = folha(0.15, 0.36, 0.018, c, {}).rotateY(PI + a);
      l.push(peca(f, null, { p: [Math.sin(a) * -0.04, y + 0.04, 0.2] }));
    }
    l.push(peca(bloco(0.09, 0.2, 0.1, 0.5), '#8a4b1f', { p: [0, -0.08, 0] }));
    return { l, ponta: [0, y, 0.9] };
  },

  tucano() {
    const l = [], y = 0.1;
    // cabeça preta e peito branco
    l.push(peca(esfera(0.2, 16, 12), '#23232e', { p: [0, y, 0], s: [1, 0.95, 1.15] }));
    l.push(peca(esfera(0.17, 14, 10), '#ffffff', { p: [0, y - 0.05, 0.08], s: [1.02, 0.85, 1] }));
    // olhos arregalados com anel azul, visíveis de cima
    for (const x of [-1, 1]) {
      l.push(peca(esfera(0.085, 12, 9), '#23b6ff', { p: [x * 0.125, y + 0.1, 0.07], s: [0.9, 0.9, 0.9] }));
      l.push(peca(esfera(0.06, 10, 8), '#ffffff', { p: [x * 0.145, y + 0.135, 0.085] }));
      l.push(peca(esfera(0.034, 8, 6), '#111118', { p: [x * 0.158, y + 0.175, 0.105] }));
    }
    // bicão: laranja, listra amarela no topo, ponta escura
    const bico = new THREE.CylinderGeometry(0.07, 0.15, 0.52, 14, 8).rotateX(PI / 2);
    const pos = bico.attributes.position, cores = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const t = pos.getZ(i) / 0.52 + 0.5, topo = pos.getY(i) > 0.045;
      _cor.set(t > 0.86 ? '#2a1c22' : topo ? '#ffd829' : t < 0.1 ? '#e5331f' : '#ff7a14').toArray(cores, i * 3);
      pos.setY(i, pos.getY(i) * 1.1 - t * t * 0.07);
    }
    bico.setAttribute('color', new THREE.BufferAttribute(cores, 3));
    bico.computeVertexNormals();
    l.push(peca(bico, null, { p: [0, y, 0.42] }));
    // aros de energia retrô e bolinha acesa na ponta
    [[0.18, 0.3], [0.155, 0.43], [0.13, 0.56]].forEach(([r, z]) => l.push(peca(argola(r, 0.024, z, 20), '#00c4ff', { p: [0, y - 0.012, 0], brilho: 1.5 })));
    l.push(peca(esfera(0.068, 12, 9), '#ff1fb0', { p: [0, y - 0.07, 0.7], brilho: 1.6 }));
    // asinhas-aletas e topete
    for (const x of [-1, 1]) {
      const f = folha(0.17, 0.36, 0.03, '#ff3d5a', {}).rotateY(PI - x * 0.75);
      l.push(peca(f, null, { p: [x * 0.12, y + 0.02, -0.06] }));
    }
    l.push(peca(folha(0.1, 0.34, 0.05, '#35e8ff', {}).rotateY(PI), null, { p: [0, y + 0.1, -0.08], r: [0.25, 0, 0] }));
    l.push(peca(bloco(0.12, 0.26, 0.13, 0.5), '#ff3d5a', { p: [0, -0.16, -0.02], r: [0.25, 0, 0] }));
    return { l, ponta: [0, y - 0.07, 0.78] };
  },
};

// Materiais compartilhados.
const MASSINHA = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
const ACESO = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
// Translúcido com alfa por vértice (cor RGBA) e por instância (atributo `alfa`).
const VEU = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
VEU.forceSinglePass = true;
VEU.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float alfa;\nvarying float vAlfa;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlfa = alfa;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vAlfa;')
    .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vAlfa;');
};
VEU.customProgramCacheKey = () => 'armas-veu';

const prontas = {};
function moldar(id) {
  if (!prontas[id]) {
    const { l, ponta } = MOLDES[id]();
    prontas[id] = { geo: fundir(l), ponta: new THREE.Vector3(...ponta) };
  }
  return prontas[id];
}

export function criarModeloArma(id) {
  const { geo, ponta } = moldar(id);
  const malha = new THREE.Mesh(geo, MASSINHA);
  malha.castShadow = true;
  malha.name = 'arma-' + id;
  malha.userData.ponta = ponta.clone();
  return malha;
}

// ------------------------------------------------------------------ base instanciada
function malhaInstanciada(cena, geo, mat, cap, { cor = true, alfa = false, ordem = 0 } = {}) {
  const m = new THREE.InstancedMesh(geo, mat, cap);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  if (cor) {
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
    m.instanceColor.setUsage(THREE.DynamicDrawUsage);
  }
  if (alfa) {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(cap).fill(1), 1);
    a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('alfa', a);
    m.userData.alfa = a;
  }
  m.frustumCulled = false;
  m.renderOrder = ordem;
  m.count = 0;
  m.visible = false;
  cena.add(m);
  return m;
}
function por(m, i, x, y, z, rx, ry, rz, sx, sy, sz) {
  _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
  _m.toArray(m.instanceMatrix.array, i * 16);
}
// Envia à placa só o trecho em uso.
function enviarAtributo(a, n) {
  a.clearUpdateRanges();
  a.addUpdateRange(0, n * a.itemSize);
  a.needsUpdate = true;
}
function mostrar(m, n) {
  m.count = n;
  m.visible = n > 0;
  if (!n) return;
  enviarAtributo(m.instanceMatrix, n);
  if (m.instanceColor) enviarAtributo(m.instanceColor, n);
  if (m.userData.alfa) enviarAtributo(m.userData.alfa, n);
}
// Geometria translúcida montada por pontos [x, y, z, alfa] e triângulos.
function geoVeu(pontos, tri) {
  const g = new THREE.BufferGeometry();
  const p = [], c = [];
  for (const [x, y, z, a] of pontos) { p.push(x, y, z); c.push(1, 1, 1, a); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4));
  g.setIndex(tri);
  return g;
}
// Faixas de revolução em volta de Y: perfil = [raio, altura, alfa][].
function revolver(perfil, lados = 32, soma = null) {
  const pts = soma ? soma.pts : [], tri = soma ? soma.tri : [];
  const base = pts.length, k = perfil.length;
  for (let i = 0; i <= lados; i++) {
    const a = i / lados * PI * 2;
    for (const [r, y, al] of perfil) pts.push([Math.sin(a) * r, y, Math.cos(a) * r, al]);
  }
  for (let i = 0; i < lados; i++) for (let j = 0; j < k - 1; j++) {
    const o = base + i * k + j;
    tri.push(o, o + 1, o + k, o + 1, o + k + 1, o + k);
  }
  return { pts, tri };
}

// ------------------------------------------------------------------ tiros
// Aparência e comportamento visual de cada projétil. giro: 'y' bumerangue, 'x' rolando, 'z' parafuso, '' reto.
const PROJETEIS = {
  banana_pistola: { cap: 24, giro: 'y', vel: 17, rastro: [0.2, 1.1, 0.75], corRastro: '#fff09a', geo: () => {
    const g = banana(0.5, 0.095, 1.7, '#ffd21f', '#5b3413', 1.15);
    return peca(g, null, { r: [0, 0, PI / 2], p: [-0.06, 0, 0] });
  } },
  coquinhos: { cap: 40, giro: 'x', vel: 20, rastro: [0.17, 1.5, 0.85], corRastro: '#ffb35c', geo: () => fundir([
    peca(esfera(0.125, 10, 8), '#a8581f', { brilho: 1.15 }),
    peca(esfera(0.07, 8, 6), '#ffe2ae', { p: [0, 0.075, 0] }),
  ]) },
  abacaxi: { cap: 70, giro: 'x', vel: 15, rastro: [0.2, 0.9, 0.6], corRastro: '#ffe25a', geo: () => fundir([
    // rodela com furo no meio
    peca(new THREE.TorusGeometry(0.115, 0.06, 6, 10), '#ffc31f', { brilho: 1.2 }),
    ...[0, 1, 2, 3, 4].map((i) => peca(new THREE.ConeGeometry(0.035, 0.07, 4), '#e8860f', { p: [Math.cos(i * 1.257) * 0.18, Math.sin(i * 1.257) * 0.18, 0], r: [0, 0, i * 1.257 - PI / 2] })),
  ]) },
  coco: { cap: 12, giro: 'x', vel: 9, rastro: [0.36, 1.2, 0.6], corRastro: '#ffb15c', geo: () => fundir([
    peca(esfera(0.25, 16, 12), '#8f4f22'),
    peca(new THREE.TorusGeometry(0.245, 0.035, 6, 20), '#c98945', { r: [0, PI / 2, 0] }),
    ...[0, 2.09, 4.19].map((a) => peca(esfera(0.05, 8, 6), '#33190a', { p: [Math.cos(a) * 0.085, 0.22, Math.sin(a) * 0.085], s: [1, 0.6, 1] })),
    peca(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 6), '#ffe9a8', { p: [0, -0.28, 0] }),
    peca(esfera(0.06, 8, 6), '#ff8a1f', { p: [0, -0.37, 0], brilho: 3 }),
  ]) },
  zarabatana: { cap: 20, giro: 'z', vel: 12, rastro: [0.13, 2.8, 0.9], corRastro: '#d4ff8a', geo: () => fundir([
    peca(cano(0.028, 0.028, -0.28, 0.22, 6), '#ffe9b0'),
    peca(cano(0.062, 0.002, 0.2, 0.42, 8), '#8b4dff', { brilho: 1.3 }),
    ...[0, 1, 2, 3].map((i) => {
      const f = folha(0.12, 0.26, 0.012, i % 2 ? '#ff3d8a' : '#ffd23f', {}).rotateY(PI + 0.42);
      return peca(f, null, { p: [0, 0, -0.14], r: [0, 0, i * PI / 2] });
    }),
  ]) },
  tucano: { cap: 48, giro: '', vel: 0, aceso: true, rastro: [0.3, 1.5, 0.7], corRastro: null, geo: () => fundir([
    peca(new THREE.CapsuleGeometry(0.1, 0.42, 5, 10).rotateX(PI / 2), '#ffffff', { brilho: 1.1 }),
    peca(argola(0.19, 0.035, 0.12, 16), '#ffffff'),
    peca(argola(0.14, 0.03, -0.14, 14), '#ffffff', { brilho: 0.85 }),
  ]) },
};
const CORES_RAIO = ['#ff1fae', '#00c2ff', '#ffc400'].map((c) => new THREE.Color(c).multiplyScalar(1.25));
const BRANCO = new THREE.Color(1, 1, 1);

export function criarTiros(cena) {
  const tipos = ORDEM.map((id) => {
    const def = PROJETEIS[id];
    const malha = malhaInstanciada(cena, def.geo(), def.aceso ? ACESO : MASSINHA, def.cap);
    const tiros = [];
    for (let i = 0; i < def.cap; i++) {
      tiros.push({ x: 0, y: 0, z: 0, dx: 0, dz: 0, ang: 0, andou: 0, espera: 0, idade: 0, fumaca: 0, novo: true, cor: BRANCO, feridos: [] });
    }
    return { id, arma: ARMAS[id], def, malha, tiros, n: 0, corRastro: new THREE.Color(def.corRastro || '#ffffff') };
  });
  const porId = Object.fromEntries(tipos.map((t) => [t.id, t]));
  const capTotal = tipos.reduce((s, t) => s + t.def.cap, 0);
  // Rastro único para todos: fita deitada que afina para trás.
  const rastros = malhaInstanciada(cena, geoVeu([
    [-0.08, 0, -1, 0], [0.08, 0, -1, 0], [-0.4, 0, -0.35, 0.5], [0.4, 0, -0.35, 0.5], [-0.5, 0, 0, 1], [0.5, 0, 0, 1],
  ], [0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5]), VEU, capTotal, { alfa: true, ordem: 3 });

  const ponto = new THREE.Vector3(); // passado aos efeitos
  let geracao = 0; // muda em limpar(): protege o laço se aoAcertar limpar tudo

  function soltar(tipo, i) {
    const s = tipo.tiros[i];
    s.feridos.length = 0;
    tipo.n--;
    tipo.tiros[i] = tipo.tiros[tipo.n];
    tipo.tiros[tipo.n] = s;
  }

  // Distância livre até o primeiro obstáculo em `passo`, ou Infinity.
  function varrerMundo(mundo, x, z, dx, dz, passo, raio) {
    if (!mundo) return Infinity;
    const n = Math.max(1, Math.ceil(passo / 0.25));
    let antes = 0;
    for (let i = 1; i <= n; i++) {
      const d = passo * i / n;
      if (!mundo.livre(x + dx * d, z + dz * d, raio)) {
        let a = antes, b = d;
        for (let k = 0; k < 3; k++) {
          const c = (a + b) / 2;
          if (mundo.livre(x + dx * c, z + dz * c, raio)) a = c; else b = c;
        }
        return a;
      }
      antes = d;
    }
    return Infinity;
  }

  // Distância de entrada do segmento no círculo do alvo, ou -1.
  function cruzar(s, passo, alvo, raio) {
    const ax = alvo.pos.x - s.x, az = alvo.pos.z - s.z;
    const proj = ax * s.dx + az * s.dz;
    if (proj < 0) return -1; // já ficou para trás
    const R = alvo.raio + raio, lado2 = ax * ax + az * az - proj * proj;
    if (lado2 > R * R) return -1;
    const entra = proj - Math.sqrt(R * R - lado2);
    return entra > passo ? -1 : Math.max(0, entra);
  }

  const api = {
    efeitos: null,

    disparar(id, origem, ang) {
      const tipo = porId[id];
      if (!tipo) return;
      const a = tipo.arma, n = a.projeteis;
      for (let i = 0; i < n && tipo.n < tipo.def.cap; i++) {
        const s = tipo.tiros[tipo.n++];
        let desvio;
        if (n > 1) desvio = a.abertura * (i / (n - 1) - 0.5) + (Math.random() - 0.5) * a.abertura / n * 0.7;
        else desvio = (Math.random() - 0.5) * a.abertura;
        s.ang = ang + desvio;
        s.dx = Math.sin(s.ang); s.dz = Math.cos(s.ang);
        // recua um pouco para a primeira varredura cobrir o espaço entre o macaco e a boca do cano
        s.x = origem.x - Math.sin(ang) * RECUO; s.z = origem.z - Math.cos(ang) * RECUO;
        s.y = origem.y || ALTURA_TIRO;
        s.andou = -RECUO;
        s.novo = true;
        s.espera = a.rajada ? i * a.rajada : 0;
        s.idade = n > 1 ? i * 0.13 : 0;
        s.fumaca = 0;
        s.cor = a.rajada ? CORES_RAIO[i % 3] : BRANCO;
        s.feridos.length = 0;
      }
      if (api.efeitos && api.efeitos.ejetar) api.efeitos.ejetar(id, origem, ang);
    },

    atualizar(dt, mundo, alvos, aoAcertar) {
      const inicio = geracao, ef = api.efeitos;
      for (let k = 0; k < tipos.length; k++) {
        const tipo = tipos[k], a = tipo.arma;
        for (let i = tipo.n - 1; i >= 0; i--) {
          const s = tipo.tiros[i];
          let tempo = dt;
          if (s.espera > 0) {
            s.espera -= dt;
            if (s.espera > 0) continue;
            tempo = -s.espera;
          }
          s.idade += tempo;
          s.y += (ALTURA_TIRO - s.y) * Math.min(1, tempo * 10);
          let passo = a.velocidade * tempo;
          if (s.novo) {
            s.novo = false; passo += RECUO;
            // o trecho recuado pode cair numa árvore atrás do macaco: começa do primeiro ponto livre
            const pula = RECUO / 5;
            for (let j = 0; mundo && j < 5 && !mundo.livre(s.x, s.z, a.raio * 0.6); j++) {
              s.x += s.dx * pula; s.z += s.dz * pula; s.andou += pula; passo = Math.max(0, passo - pula);
            }
          }
          let acaba = false;
          if (s.andou + passo >= a.alcance) { passo = Math.max(0, a.alcance - s.andou); acaba = true; }

          const parede = varrerMundo(mundo, s.x, s.z, s.dx, s.dz, passo, a.raio * 0.6);
          const limite = Math.min(passo, parede);
          let fim = 0; // 1 = parede, 2 = alvo, 3 = alcance
          let ate = limite;
          if (parede !== Infinity) fim = 1; else if (acaba) fim = 3;

          if (a.atravessa) {
            for (let j = alvos.length - 1; j >= 0; j--) {
              const alvo = alvos[j];
              if (!alvo || !alvo.vivo || s.feridos.includes(alvo)) continue;
              const d = cruzar(s, limite, alvo, a.raio);
              if (d < 0) continue;
              s.feridos.push(alvo);
              if (ef) ef.impacto(ponto.set(s.x + s.dx * d, s.y, s.z + s.dz * d), a.cor);
              aoAcertar(alvo, a.dano, s.dx, s.dz, a.empurrao, tipo.id);
              if (geracao !== inicio) return;
            }
          } else {
            let perto = null;
            for (let j = 0; j < alvos.length; j++) {
              const alvo = alvos[j];
              if (!alvo.vivo) continue;
              const d = cruzar(s, ate, alvo, a.raio);
              if (d >= 0) { ate = d; perto = alvo; }
            }
            if (perto) {
              fim = 2;
              if (!a.explode) {
                if (ef) ef.impacto(ponto.set(s.x + s.dx * ate, s.y, s.z + s.dz * ate), a.cor);
                aoAcertar(perto, a.dano, s.dx, s.dz, a.empurrao, tipo.id);
                if (geracao !== inicio) return;
              }
            }
          }
          s.x += s.dx * ate; s.z += s.dz * ate; s.andou += ate;

          if (!fim) {
            if (a.explode && ef && ef.fumaca) {
              s.fumaca -= tempo;
              if (s.fumaca <= 0) { s.fumaca = 0.035; ef.fumaca(ponto.set(s.x - s.dx * 0.3, s.y, s.z - s.dz * 0.3)); }
            }
            continue;
          }
          if (a.explode) {
            const x = s.x, z = s.z, dx = s.dx, dz = s.dz;
            soltar(tipo, i);
            if (ef) ef.explosao(ponto.set(x, 0.5, z), a.explode);
            for (let j = alvos.length - 1; j >= 0; j--) {
              const alvo = alvos[j];
              if (!alvo || !alvo.vivo) continue;
              const vx = alvo.pos.x - x, vz = alvo.pos.z - z, d = Math.hypot(vx, vz);
              const borda = Math.max(0, d - alvo.raio - a.raio);
              if (borda > a.explode) continue;
              const queda = 1 - 0.65 * borda / a.explode;
              const longe = d > 0.05;
              aoAcertar(alvo, a.dano * queda, longe ? vx / d : dx, longe ? vz / d : dz, a.empurrao * queda, tipo.id);
              if (geracao !== inicio) return;
            }
          } else {
            if (fim !== 2 && ef) ef.impacto(ponto.set(s.x, s.y, s.z), a.cor);
            soltar(tipo, i);
          }
        }
      }
      desenhar();
    },

    limpar() {
      geracao++;
      for (const t of tipos) {
        for (let i = 0; i < t.n; i++) t.tiros[i].feridos.length = 0;
        t.n = 0;
      }
      desenhar();
    },

    get ativos() { let n = 0; for (const t of tipos) n += t.n; return n; },
  };

  function desenhar() {
    let r = 0;
    const alfas = rastros.userData.alfa.array;
    for (let k = 0; k < tipos.length; k++) {
      const { def, malha, tiros, n, corRastro } = tipos[k];
      let v = 0;
      for (let i = 0; i < n; i++) {
        const s = tiros[i];
        if (s.espera > 0 || s.novo) continue;
        const g = s.idade * def.vel;
        const rx = def.giro === 'x' ? g : 0, rz = def.giro === 'z' ? g : 0;
        const ry = def.giro === 'y' ? s.ang + g : s.ang;
        const nasce = Math.min(1, 0.55 + s.idade * 6);
        const pulsa = AMPLIA * (def.aceso ? 1 + Math.sin(s.idade * 45) * 0.14 : 1);
        por(malha, v, s.x, s.y, s.z, rx, ry, rz, nasce * pulsa, nasce * pulsa, nasce * AMPLIA);
        s.cor.toArray(malha.instanceColor.array, v * 3);
        v++;
        const comp = Math.min(def.rastro[1], Math.max(0.01, s.andou));
        por(rastros, r, s.x, s.y - 0.02, s.z, 0, s.ang, 0, def.rastro[0] * AMPLIA, 1, comp);
        (def.aceso ? s.cor : corRastro).toArray(rastros.instanceColor.array, r * 3);
        alfas[r] = def.rastro[2];
        r++;
      }
      mostrar(malha, v);
    }
    mostrar(rastros, r);
  }
  return api;
}

// ------------------------------------------------------------------ itens no chão
const CAP_ITEM = 10;
const SUMIR = 0.4;
function cachoDourado() {
  const l = [];
  for (const [a, x] of [[-0.42, -0.1], [0, 0], [0.42, 0.1]]) {
    const b = banana(0.74, 0.13, 1.5, '#ffb000', '#7a4a12', 1.25).rotateY(PI).rotateZ(PI / 2);
    // leque: as três saem do mesmo cabinho
    l.push(peca(b.translate(0, 0, 0.36), null, { p: [x * 0.5, -Math.abs(a) * 0.08, -0.36], r: [0, a, 0] }));
  }
  l.push(peca(esfera(0.1, 10, 8), '#7a4a12', { p: [0.16, 0, -0.33], s: [1, 0.9, 1.1] }));
  return fundir(l);
}
export function criarItens(cena) {
  const tipos = {};
  const nomes = [...ORDEM, 'banana'];
  for (const id of nomes) {
    const geo = id === 'banana' ? cachoDourado() : moldar(id).geo;
    const malha = malhaInstanciada(cena, geo, MASSINHA, CAP_ITEM, { cor: false });
    malha.castShadow = true;
    tipos[id] = { malha, n: 0, cor: new THREE.Color(id === 'banana' ? '#ffd84a' : ARMAS[id].cor), centro: id === 'banana' ? 0 : -0.2 };
  }
  // Disco, aro nítido e feixe numa geometria só.
  const luz = revolver([[0, 0.05, 0.75], [0.45, 0.05, 0.5], [0.72, 0.05, 0.28]]);
  revolver([[0.7, 0.055, 0.95], [0.84, 0.055, 0.95]], 32, luz);
  revolver([[0.84, 0.05, 0.3], [1.15, 0.05, 0]], 32, luz);
  revolver([[0.7, 0.06, 0.5], [0.74, 0.6, 0.2], [0.8, 1.5, 0]], 32, luz);
  const luzes = malhaInstanciada(cena, geoVeu(luz.pts, luz.tri), VEU, CAP_ITEM * nomes.length, { alfa: true, ordem: 1 });

  const lista = [];
  const saindo = [];
  const api = {
    lista,
    efeitos: null, // opcional: com ele a coleta também solta estrelinhas

    criar(tipo, x, z) {
      if (!tipos[tipo]) return;
      let iguais = 0, velho = -1;
      for (let i = lista.length - 1; i >= 0; i--) if (lista[i].tipo === tipo) { iguais++; velho = i; }
      if (iguais >= CAP_ITEM - 2) lista.splice(velho, 1); // sobra vaga para os que estão sumindo
      lista.push({ tipo, x, z, idade: 0, saida: 0, fase: Math.random() * 6 });
    },

    atualizar(dt, t, pos, aoPegar) {
      for (let i = lista.length - 1; i >= 0; i--) {
        const it = lista[i];
        if (!it) continue; // aoPegar pode ter limpado a lista
        it.idade = (it.idade || 0) + dt;
        const dx = it.x - pos.x, dz = it.z - pos.z, d2 = dx * dx + dz * dz;
        if (d2 > 3600) { lista.splice(i, 1); continue; } // ficou para trás na selva
        if (d2 < 1.21 && it.idade > 0.25) {
          lista.splice(i, 1);
          if (saindo.length < 12) saindo.push(it);
          if (api.efeitos && api.efeitos.brilho) api.efeitos.brilho(it.x, it.z, tipos[it.tipo].cor);
          aoPegar(it.tipo);
        }
      }
      for (const id of nomes) tipos[id].n = 0;
      let n = 0;
      const alfas = luzes.userData.alfa.array;
      for (let k = 0; k < 2; k++) {
        const grupo = k ? saindo : lista;
        for (let i = grupo.length - 1; i >= 0; i--) {
          const it = grupo[i], tp = tipos[it.tipo];
          let esc, y, giro = t * 1.7 + (it.fase || 0), largo, alto, alfa;
          if (k) {
            it.saida += dt;
            const u = it.saida / SUMIR;
            if (u >= 1) { saindo.splice(i, 1); continue; }
            esc = 1.35 * (1 + 0.5 * Math.sin(u * PI)) * (1 - u * u * u);
            y = 0.85 + u * 1.6; giro += u * 9;
            largo = 1 + u * 1.1; alto = 1 + u * 1.2; alfa = (1 - u) * 1.3;
          } else {
            // nasce com pulinho elástico
            const u = Math.min(1, it.idade / 0.7);
            const mola = u >= 1 ? 1 : 1 + Math.pow(2, -9 * u) * Math.sin((u * 9 - 0.75) * PI * 0.667);
            esc = 1.35 * mola;
            y = 0.8 + Math.sin(t * 2.6 + (it.fase || 0)) * 0.1 + Math.sin(u * PI) * 1.1;
            largo = Math.max(0.01, mola) * (1 + Math.sin(t * 4 + (it.fase || 0)) * 0.05); alto = u; alfa = u;
          }
          if (tp.n < CAP_ITEM) {
            // inclinado de lado: mostra o perfil para a câmera de cima
            por(tp.malha, tp.n++, it.x, y, it.z, 0.12, giro, 0.4, esc, esc, esc);
            const mat = tp.malha.instanceMatrix.array, o = (tp.n - 1) * 16;
            // gira em torno do meio da arma, não do punho
            mat[o + 12] += mat[o + 8] * tp.centro; mat[o + 14] += mat[o + 10] * tp.centro;
          }
          if (n < luzes.instanceMatrix.count) {
            por(luzes, n, it.x, 0, it.z, 0, 0, 0, largo, alto, largo);
            tp.cor.toArray(luzes.instanceColor.array, n * 3);
            alfas[n++] = alfa;
          }
        }
      }
      for (const id of nomes) mostrar(tipos[id].malha, tipos[id].n);
      mostrar(luzes, n);
    },

    limpar() {
      lista.length = 0; saindo.length = 0;
      for (const id of nomes) mostrar(tipos[id].malha, 0);
      mostrar(luzes, 0);
    },
  };
  return api;
}

// ------------------------------------------------------------------ partículas
// Curvas de tamanho ao longo da vida.
const CAI = 0, FOFO = 1, CRESCE = 2, FLASH = 3;
class Enxame {
  constructor(cena, geo, mat, cap, op = {}) {
    this.malha = malhaInstanciada(cena, geo, mat, cap, op);
    this.cap = cap; this.n = 0; this.roda = 0; this.quica = op.quica || 0; this.chao = op.chao || 0.03;
    this.deita = !!op.deita;
    this.p = [];
    for (let i = 0; i < cap; i++) {
      this.p.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0,
        tam: 1, t: 0, dur: 1, grav: 0, freio: 0, curva: CAI, alfa: 1, r: 1, g: 1, b: 1, r2: 1, g2: 1, b2: 1 });
    }
  }
  // Devolve uma partícula zerada; cheio, recicla em rodízio.
  nova(x, y, z, tam, dur, curva = CAI) {
    let o;
    if (this.n < this.cap) o = this.p[this.n++];
    else { this.roda = (this.roda + 1) % this.cap; o = this.p[this.roda]; }
    o.x = x; o.y = y; o.z = z; o.tam = tam; o.dur = dur; o.curva = curva; o.t = 0;
    o.vx = o.vy = o.vz = o.rx = o.ry = o.rz = o.wx = o.wy = o.wz = o.grav = o.freio = 0;
    o.alfa = o.r = o.g = o.b = o.r2 = o.g2 = o.b2 = 1;
    return o;
  }
  atualizar(dt) {
    const { malha, p } = this, cores = malha.instanceColor.array, alfas = malha.userData.alfa && malha.userData.alfa.array;
    for (let i = this.n - 1; i >= 0; i--) {
      const o = p[i];
      o.t += dt;
      if (o.t >= o.dur) { this.n--; p[i] = p[this.n]; p[this.n] = o; }
    }
    for (let i = 0; i < this.n; i++) {
      const o = p[i], u = o.t / o.dur;
      const f = Math.exp(-o.freio * dt);
      o.vy -= o.grav * dt;
      o.vx *= f; o.vz *= f; o.vy *= f;
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      o.rx += o.wx * dt; o.ry += o.wy * dt; o.rz += o.wz * dt;
      const chao = this.chao * o.tam;
      if (o.grav && o.y < chao) {
        o.y = chao;
        if (o.vy < -2.2 && this.quica) {
          o.vy *= -this.quica; o.vx *= 0.65; o.vz *= 0.65; o.wx *= 0.6; o.wz *= 0.6; o.wy *= 0.6;
        } else {
          o.vy = 0; o.vx *= 0.8; o.vz *= 0.8; o.wy *= 0.8; o.wx = o.wz = 0;
          if (this.deita) { const k = Math.min(1, dt * 14); o.rx += (Math.round(o.rx / PI) * PI - o.rx) * k; o.rz += (Math.round(o.rz / PI) * PI - o.rz) * k; }
        }
      }
      let e = o.tam, a = o.alfa;
      if (o.curva === CAI) e *= Math.min(1, u * 14 + 0.3) * Math.min(1, (1 - u) * 5);
      else if (o.curva === FOFO) e *= Math.min(1, 0.35 + u * 5) * Math.sqrt(1 - u * u * u);
      else if (o.curva === CRESCE) { e *= 0.12 + 0.88 * (1 - (1 - u) * (1 - u) * (1 - u)); a *= (1 - u) * (1 - u * 0.4); }
      else { e *= 0.6 + 0.4 * Math.sin(Math.min(1, u * 1.5) * PI * 0.5); a *= u < 0.5 ? 1 : 2 - 2 * u; }
      por(malha, i, o.x, o.y, o.z, o.rx, o.ry, o.rz, e, e, e);
      const c = Math.min(1, Math.max(0, u * 1.9 - 0.45)); // segura a cor inicial e depois mistura
      cores[i * 3] = o.r + (o.r2 - o.r) * c; cores[i * 3 + 1] = o.g + (o.g2 - o.g) * c; cores[i * 3 + 2] = o.b + (o.b2 - o.b) * c;
      if (alfas) alfas[i] = a;
    }
    mostrar(malha, this.n);
  }
  limpar() { this.n = 0; mostrar(this.malha, 0); }
}
const ale = (a, b) => a + Math.random() * (b - a);
function tinta(o, a, b = a) { o.r = a.r; o.g = a.g; o.b = a.b; o.r2 = b.r; o.g2 = b.g; o.b2 = b.b; }

function geoEstrela() {
  // estrela cheia deitada no chão, miolo opaco e pontas transparentes
  const pts = [[0, 0, 0, 1]], tri = [], n = 16;
  for (let i = 0; i < n; i++) {
    const a = i / n * PI * 2, r = i % 2 ? 0.42 : i % 4 ? 0.8 : 1;
    pts.push([Math.sin(a) * r, 0, Math.cos(a) * r, i % 2 ? 1 : 0.8]);
    tri.push(0, 1 + i, 1 + (i + 1) % n);
  }
  return geoVeu(pts, tri);
}
function geoPapel() {
  const l = [peca(new THREE.BoxGeometry(0.26, 0.012, 0.34), '#ffffff', { brilho: 1.15 })];
  for (const lado of [-1, 1]) for (let i = 0; i < 3; i++) {
    l.push(peca(new THREE.BoxGeometry(i === 2 ? 0.1 : 0.18, 0.004, 0.025), '#7c8aa8', { p: [i === 2 ? -0.04 : 0, lado * 0.008, -0.09 + i * 0.08] }));
  }
  return fundir(l);
}
function geoGravata() {
  const forma = new THREE.Shape([[-0.045, 0.2], [0.045, 0.2], [0.03, 0.13], [0.085, -0.17], [0, -0.27], [-0.085, -0.17], [-0.03, 0.13]].map((p) => new THREE.Vector2(...p)));
  const g = new THREE.ExtrudeGeometry(forma, { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 1 });
  return fundir([
    peca(g, '#15151c', { r: [-PI / 2, 0, 0] }),
    peca(bloco(0.13, 0.075, 0.1, 0.35), '#2c2c3a', { p: [0, 0.02, -0.2] }),
  ]);
}
function geoOculos() {
  const l = [];
  for (const x of [-1, 1]) {
    l.push(peca(new THREE.CylinderGeometry(0.115, 0.105, 0.05, 14), '#0d0d14', { p: [x * 0.135, 0.02, 0], s: [1.08, 1, 0.88] }));
    l.push(peca(new THREE.BoxGeometry(0.09, 0.006, 0.026), '#cfe6ff', { p: [x * 0.135 - 0.02, 0.048, -0.03], r: [0, 0.6, 0], brilho: 2 }));
    l.push(peca(new THREE.BoxGeometry(0.028, 0.028, 0.22), '#0d0d14', { p: [x * 0.25, 0.02, 0.12] }));
  }
  l.push(peca(new THREE.BoxGeometry(0.1, 0.035, 0.035), '#0d0d14', { p: [0, 0.02, -0.03] }));
  return fundir(l);
}
function geoCasca() {
  const l = [];
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2 + 0.3;
    l.push(peca(folha(0.13, 0.26, 0.018, i % 2 ? '#ffc400' : '#ffe04a', { r: [0.35, 0, 0] }), null, { p: [0, 0.09, 0], r: [0, a, 0] }));
  }
  l.push(peca(new THREE.CylinderGeometry(0.02, 0.035, 0.09, 6), '#7a4a12', { p: [0, 0.13, 0] }));
  return fundir(l);
}

export function criarEfeitos(cena) {
  const bolas = new Enxame(cena, peca(new THREE.SphereGeometry(0.5, 14, 10), '#ffffff'), MASSINHA, 160);
  const cacos = new Enxame(cena, peca(new THREE.DodecahedronGeometry(0.5, 0), '#ffffff'), MASSINHA, 160, { quica: 0.45, chao: 0.4 });
  const estrelas = new Enxame(cena, geoEstrela(), VEU, 48, { alfa: true, ordem: 5 });
  const aro = revolver([[0.62, 0, 0], [0.86, 0, 0.75], [0.97, 0, 1], [1, 0, 0.9]], 40);
  const aneis = new Enxame(cena, geoVeu(aro.pts, aro.tri), VEU, 16, { alfa: true, ordem: 2 });
  const papeis = new Enxame(cena, geoPapel(), MASSINHA, 140, { deita: true, chao: 0.04 });
  const gravatas = new Enxame(cena, geoGravata(), MASSINHA, 40, { quica: 0.3, deita: true, chao: 0.04 });
  const oculos = new Enxame(cena, geoOculos(), MASSINHA, 24, { quica: 0.45, deita: true, chao: 0.03 });
  const cascas = new Enxame(cena, geoCasca(), MASSINHA, 24, { quica: 0.35, deita: true, chao: 0.02 });
  const todos = [bolas, cacos, estrelas, aneis, papeis, gravatas, oculos, cascas];

  const C = (c, b = 1) => new THREE.Color(c).multiplyScalar(b);
  const cBranco = C('#ffffff'), cFogo = C('#ff8400', 1), cFogo2 = C('#ff5a00', 1), cCreme = C('#ffc21a', 1.15), cLuz = C('#ffffff', 2.6);
  const cFumaca = C('#f3ece2'), cFumacaEsc = C('#cbb9ab'), cPoeira = C('#e2c68f'), cPoeira2 = C('#cdb07a');
  const cCasca = C('#8f4f22'), cPolpa = C('#fffaf0', 1.1), cCapsula = C('#ffcf5a', 1.2), cCapsula2 = C('#ff4f7b');
  const cor = new THREE.Color();
  const claro = new THREE.Color();

  function puf(x, y, z, tam, dur, a, b) {
    const o = bolas.nova(x, y, z, tam, dur, FOFO);
    tinta(o, a, b);
    return o;
  }

  return {
    // Clarão na boca do cano: estrela dupla, faíscas para a frente e um pufe.
    clarao(pos, ang, c) {
      cor.set(c); claro.copy(cor).lerp(cLuz, 0.6); cor.multiplyScalar(1.3);
      const dx = Math.sin(ang), dz = Math.cos(ang);
      let o = estrelas.nova(pos.x + dx * 0.2, pos.y + 0.05, pos.z + dz * 0.2, ale(0.75, 0.95), 0.09, FLASH);
      o.ry = ang; tinta(o, cor);
      o = estrelas.nova(pos.x + dx * 0.16, pos.y + 0.09, pos.z + dz * 0.16, ale(0.42, 0.54), 0.08, FLASH);
      o.ry = ang + 0.39; tinta(o, claro);
      for (let i = 0; i < 2; i++) {
        const a = ang + ale(-0.5, 0.5), v = ale(3, 7);
        o = cacos.nova(pos.x, pos.y, pos.z, ale(0.07, 0.11), 0.22);
        o.vx = Math.sin(a) * v; o.vz = Math.cos(a) * v; o.vy = ale(0, 2); o.freio = 4; tinta(o, claro, cor);
      }
      o = puf(pos.x + dx * 0.1, pos.y, pos.z + dz * 0.1, ale(0.16, 0.24), 0.3, cBranco, cFumaca);
      o.vx = dx * 1.6; o.vz = dz * 1.6; o.vy = 0.9; o.freio = 3;
    },

    impacto(pos, c) {
      cor.set(c); claro.copy(cor).lerp(cLuz, 0.45); cor.multiplyScalar(1.15);
      let o = estrelas.nova(pos.x, pos.y + 0.1, pos.z, ale(0.5, 0.65), 0.12, FLASH);
      o.ry = Math.random() * 6; tinta(o, claro);
      for (let i = 0; i < 6; i++) {
        const a = i * 1.047 + ale(-0.4, 0.4), v = ale(2, 4.5);
        o = cacos.nova(pos.x, pos.y, pos.z, ale(0.11, 0.2), ale(0.3, 0.5));
        o.vx = Math.sin(a) * v; o.vz = Math.cos(a) * v; o.vy = ale(1, 4); o.grav = 14; o.wx = ale(-12, 12); o.wz = ale(-12, 12);
        tinta(o, i % 3 ? cor : claro);
      }
    },

    // Morte de engravatado: a papelada do escritório voa. `tam` (opcional) aumenta para o chefe.
    confete(pos, dirX, dirZ, tam = 1) {
      const x = pos.x, z = pos.z, y = 0.9 * tam;
      const o0 = aneis.nova(x, 0.12, z, 1.15 * tam, 0.35, CRESCE); tinta(o0, cLuz); o0.alfa = 0.8;
      for (let i = 0; i < 5; i++) {
        const a = i * 1.257 + ale(-0.3, 0.3);
        const o = puf(x + Math.sin(a) * 0.2, y * 0.7, z + Math.cos(a) * 0.2, ale(0.3, 0.5) * tam, ale(0.3, 0.5), cBranco, cFumaca);
        o.vx = Math.sin(a) * 2.4 + dirX; o.vz = Math.cos(a) * 2.4 + dirZ; o.vy = 1; o.freio = 4;
      }
      const np = Math.round(9 * Math.min(2.5, tam));
      for (let i = 0; i < np; i++) {
        const a = Math.random() * PI * 2, v = ale(1, 3.6);
        const o = papeis.nova(x, y + ale(-0.2, 0.3), z, ale(0.9, 1.25), ale(1.5, 2.6));
        o.vx = Math.sin(a) * v + dirX * 2.6; o.vz = Math.cos(a) * v + dirZ * 2.6; o.vy = ale(3.2, 7);
        o.grav = 9; o.freio = 1.7; o.ry = a; o.rx = ale(0, 6); o.wx = ale(-9, 9); o.wy = ale(-5, 5); o.wz = ale(-6, 6);
      }
      for (let i = 0; i < 2; i++) {
        const o = gravatas.nova(x, y, z, 1.25 * tam, ale(1.8, 2.4));
        o.vx = dirX * 2.5 + ale(-2, 2); o.vz = dirZ * 2.5 + ale(-2, 2); o.vy = ale(4.5, 6.5);
        o.grav = 13; o.freio = 0.5; o.ry = ale(0, 6); o.wy = ale(-9, 9); o.wx = ale(-10, 10);
      }
      const o = oculos.nova(x, y + 0.5, z, 1.2 * tam, 2.4);
      o.vx = dirX * 3 + ale(-0.8, 0.8); o.vz = dirZ * 3 + ale(-0.8, 0.8); o.vy = 6;
      o.grav = 15; o.freio = 0.2; o.ry = ale(-0.6, 0.6); o.wx = ale(7, 11); o.wy = ale(-4, 4);
    },

    explosao(pos, raio) {
      const x = pos.x, z = pos.z;
      let o = estrelas.nova(x, 1.5, z, raio * 1.1, 0.12, FLASH); o.ry = Math.random() * 6; tinta(o, cCreme);
      o = estrelas.nova(x, 1.9, z, raio * 0.6, 0.1, FLASH); o.ry = Math.random() * 6; tinta(o, cLuz);
      o = aneis.nova(x, 0.14, z, raio * 1.12, 0.5, CRESCE); tinta(o, cLuz, cFogo);
      o = aneis.nova(x, 0.1, z, raio * 0.75, 0.62, CRESCE); tinta(o, cFogo, cFogo2);
      // miolo de fogo que vira fumaça
      for (let i = 0; i < 7; i++) {
        const a = i * 0.898 + ale(-0.2, 0.2), d = i ? raio * 0.2 : 0;
        o = puf(x + Math.sin(a) * d, 0.55 + (i ? 0 : 0.4), z + Math.cos(a) * d, raio * ale(0.36, 0.48), ale(0.5, 0.75), cFogo, cFumacaEsc);
        o.vx = Math.sin(a) * raio * 0.9; o.vz = Math.cos(a) * raio * 0.9; o.vy = ale(1, 2.6); o.freio = 3;
      }
      // coroa de bolas claras
      for (let i = 0; i < 13; i++) {
        const a = i * PI * 2 / 13 + ale(-0.15, 0.15), v = raio * ale(2.2, 3.2);
        o = puf(x, 0.35, z, raio * ale(0.16, 0.27), ale(0.55, 0.85), i % 3 ? cCreme : cFogo2, cFumaca);
        o.vx = Math.sin(a) * v; o.vz = Math.cos(a) * v; o.vy = ale(0.3, 1.6); o.freio = 3.6;
      }
      // cacos de coco
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * PI * 2, v = ale(3, 8);
        o = cacos.nova(x, 0.6, z, ale(0.14, 0.28), ale(0.7, 1.2));
        o.vx = Math.sin(a) * v; o.vz = Math.cos(a) * v; o.vy = ale(4, 9); o.grav = 17; o.wx = ale(-14, 14); o.wz = ale(-14, 14);
        tinta(o, i % 3 ? cCasca : cPolpa);
      }
    },

    poeira(pos) {
      for (let i = 0; i < 2; i++) {
        const o = puf(pos.x + ale(-0.14, 0.14), 0.1, pos.z + ale(-0.14, 0.14), ale(0.13, 0.23), ale(0.3, 0.45), cPoeira, cPoeira2);
        o.vx = ale(-0.7, 0.7); o.vz = ale(-0.7, 0.7); o.vy = ale(0.5, 1.1); o.freio = 2;
      }
    },

    atualizar(dt) { for (let i = 0; i < todos.length; i++) todos[i].atualizar(dt); },
    limpar() { for (let i = 0; i < todos.length; i++) todos[i].limpar(); },

    // ---- extras usados por criarTiros e criarItens
    fumaca(pos) {
      const o = puf(pos.x, pos.y, pos.z, ale(0.22, 0.34), ale(0.35, 0.55), cFogo, cFumaca);
      o.vy = 0.7; o.vx = ale(-0.4, 0.4); o.vz = ale(-0.4, 0.4);
    },
    brilho(x, z, c) {
      claro.copy(c).lerp(cLuz, 0.4);
      let o = aneis.nova(x, 0.15, z, 1.9, 0.45, CRESCE); tinta(o, claro, c);
      for (let i = 0; i < 9; i++) {
        const a = i * 0.698, v = ale(2, 3.6);
        o = estrelas.nova(x, 0.8, z, ale(0.18, 0.32), ale(0.4, 0.65), FLASH);
        o.vx = Math.sin(a) * v; o.vz = Math.cos(a) * v; o.vy = ale(1.5, 4); o.freio = 3; o.wy = ale(-8, 8);
        tinta(o, i % 2 ? claro : cLuz);
      }
    },
    // Casca de banana ou cápsulas pulando para a direita da arma.
    ejetar(id, pos, ang) {
      const dx = Math.sin(ang), dz = Math.cos(ang), lado = ale(1.6, 2.8);
      const x = pos.x - dx * 0.6, z = pos.z - dz * 0.6;
      const n = id === 'abacaxi' ? 2 : id === 'coquinhos' ? 1 : 0;
      for (let i = 0; i < n; i++) {
        const o = cacos.nova(x, 0.85, z, 0.13, 0.8);
        o.vx = -dz * lado + ale(-0.6, 0.6); o.vz = dx * lado + ale(-0.6, 0.6); o.vy = ale(3, 4.5);
        o.grav = 15; o.wx = ale(-15, 15); o.wz = ale(-15, 15); tinta(o, n > 1 ? cCapsula2 : cCapsula);
      }
      if (id === 'banana_pistola' && Math.random() < 0.4) {
        const o = cascas.nova(x, 0.85, z, 1.1, 1.8);
        o.vx = -dz * lado; o.vz = dx * lado; o.vy = 4; o.grav = 14; o.wy = 6; o.wx = ale(-5, 5);
      }
    },
  };
}
