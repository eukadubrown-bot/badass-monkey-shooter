// Lê os macacos esculpidos por ferramentas/esculpir.mjs e devolve um molde para criarMacaco().
import * as THREE from '../vendor/three.module.min.js';
import { criarPelagem } from './pelagem.js';

let mat;
// Pele com poros, pelo com fios, pano com trama. A rugosidade varia ponto a ponto e os detalhes somem
// quando ficam menores que um pixel, para não cintilar visto de longe.
export function materialEscultura() {
  if (mat) return mat;
  mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float lustro; attribute vec3 materia; varying float vLustro; varying vec3 vMateria, vRep;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLustro = lustro; vMateria = materia; vRep = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying float vLustro; varying vec3 vMateria, vRep;
float acaso(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float ruido(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(acaso(i), acaso(i + vec3(1,0,0)), f.x), mix(acaso(i + vec3(0,1,0)), acaso(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(acaso(i + vec3(0,0,1)), acaso(i + vec3(1,0,1)), f.x), mix(acaso(i + vec3(0,1,1)), acaso(i + vec3(1,1,1)), f.x), f.y), f.z); }
float nuvem(vec3 p) { return ruido(p) * 0.55 + ruido(p * 2.1 + 7.0) * 0.3 + ruido(p * 4.3 + 3.0) * 0.15; }
float poro(vec3 p) { vec3 i = floor(p), f = fract(p); float m = 1.0; // covinhas em posições sorteadas
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++) { vec3 g = vec3(a, b, c), o = vec3(acaso(i + g), acaso(i + g + 19.7), acaso(i + g + 47.3)); vec3 r = g + o - f; m = min(m, dot(r, r)); }
  return smoothstep(0.0, 0.32, m); }
float fios(vec3 p) { vec3 f = vec3(0.0, -0.7413, -0.6712), q = p + (vec3(ruido(p * 17.0), ruido(p * 17.0 + 9.0), ruido(p * 17.0 + 21.0)) - 0.5) * 0.05; q -= f * dot(q, f) * 0.9; return ruido(q * 190.0) * 0.6 + ruido(q * 360.0) * 0.4; }
float mechas(vec3 p) { vec3 f = vec3(0.0, -0.7413, -0.6712); p += (ruido(p * 13.0) - 0.5) * 0.05; p -= f * dot(p, f) * 0.85; return ruido(p * 46.0); }
float tecer(vec3 p) { vec2 u = vec2(p.x + p.z * 0.6, p.y + p.z * 0.35) * 420.0; return sin(u.x) * sin(u.y) * 0.5 + 0.5; }
// relevo da superfície num ponto; m = (pelo, pano, pele)
float altura(vec3 p, vec3 m) { float h = 0.0;
  if (m.z > 0.01) { float r = abs(ruido(p * vec3(24.0, 58.0, 24.0)) - 0.5) * 2.0; h += m.z * ((poro(p * 150.0) - 1.0) * 0.0007 + (smoothstep(0.0, 0.3, r) - 1.0) * 0.0009 + ruido(p * 70.0) * 0.0006); }
  if (m.x > 0.01) h += m.x * (fios(p) * 0.0026 + mechas(p) * 0.0038);
  if (m.y > 0.01) h += m.y * (tecer(p) * 0.0009 + ruido(p * vec3(230.0, 80.0, 230.0)) * 0.0009);
  return h; }
vec3 relevo(vec3 n, vec3 pv, vec2 dh) { vec3 sx = dFdx(pv), sy = dFdy(pv), r1 = cross(sy, n), r2 = cross(n, sx); float d = dot(sx, r1);
  return normalize(abs(d) * n - sign(d) * (dh.x * r1 + dh.y * r2)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float tam = length(fwidth(vRep)); // tamanho do pixel na peça
  float perto = 1.0 - smoothstep(0.0025, 0.007, tam), liso = smoothstep(0.5, 0.6, vLustro);
  float pelo = vMateria.x, pano = vMateria.y, pele = max(0.0, 1.0 - pelo - pano) * (1.0 - liso);
  pelo *= 1.0 - liso; pano *= 1.0 - liso;
  float mancha = nuvem(vRep * 9.0), fina = nuvem(vRep * 34.0);
  float rug = 0.0; vec2 dalt = vec2(0.0);
  if (perto > 0.0) { vec3 m = vec3(pelo, pano, pele); float h0 = altura(vRep, m); dalt = perto * vec2(altura(vRep + dFdx(vRep), m) - h0, altura(vRep + dFdy(vRep), m) - h0); } vec3 tinta = diffuseColor.rgb;
  if (pele > 0.01) {
    float po = perto > 0.0 ? poro(vRep * 150.0) : 1.0;
    tinta = mix(tinta, tinta * mix(vec3(0.80, 0.62, 0.56), vec3(1.08, 1.04, 1.0), mancha), pele * 0.75);
    tinta *= mix(1.0, 0.88 + 0.12 * po, pele * perto);
    rug += pele * (0.62 + 0.22 * (fina - 0.5) + 0.14 * (1.0 - po) * perto);
  }
  if (pelo > 0.01) {
    float fio = perto > 0.0 ? fios(vRep) : 0.5, mecha = mechas(vRep);
    tinta *= mix(1.0, mix(0.5, 1.42, mix(0.5, fio, perto) * 0.6 + mecha * 0.4), pelo);
    tinta = mix(tinta, tinta * vec3(1.16, 1.0, 0.82), pelo * mancha * 0.6);
    tinta *= 1.0 - 0.6 * smoothstep(0.05, 0.4, vMateria.z) * pelo; // raiz escura por baixo da pelagem
    rug += pelo * (0.86 - 0.2 * fio * perto);
  }
  if (pano > 0.01) {
    float trama = tecer(vRep), fibra = ruido(vRep * vec3(230.0, 80.0, 230.0));
    tinta *= mix(1.0, (0.86 + 0.14 * trama) * (0.86 + 0.28 * fibra), pano * perto) * mix(1.0, 0.72 + 0.5 * mancha, pano);
    tinta = mix(tinta, mix(vec3(dot(tinta, vec3(0.33))), vec3(0.62, 0.52, 0.40), 0.55) * 1.25, pano * vMateria.z * smoothstep(0.42, 0.8, fina) * 0.35); // desgaste nas quinas
    rug += pano * (0.94 - 0.08 * fibra);
  }
  // poeira da trilha: sobe pelos pés e pousa no que aponta para cima
  float po2 = (1.0 - smoothstep(0.03, 0.27, vRep.y + (mancha - 0.5) * 0.25)) * (0.35 + 0.65 * fina) * (1.0 - liso);
  tinta = mix(tinta, vec3(0.20, 0.115, 0.06), po2 * 0.8);
  rug = mix(rug, 0.96, po2);
  diffuseColor.rgb = tinta;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  float umido = (1.0 - liso) * vLustro * 2.2 * smoothstep(0.3, 0.62, fina + 0.12);
  roughnessFactor = clamp(mix(mix(rug, 0.24, clamp(umido, 0.0, 1.0)), 0.13 + 0.1 * fina, liso), 0.08, 1.0);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = relevo(normal, -vViewPosition, dalt);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  float beira = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
  totalEmissiveRadiance += diffuseColor.rgb * beira * beira * beira * (0.30 * pelo + 0.16 * pano) + pele * vec3(0.10, 0.022, 0.012) * beira * beira;`);
  };
  return mat;
}

export async function carregarEscultura(id) {
  const r = await fetch(new URL(`../assets/modelos/${id}.bin`, import.meta.url));
  if (!r.ok) throw new Error(`modelo ${id}: ${r.status}`);
  const b = await r.arrayBuffer(), tam = new DataView(b).getUint32(0, true);
  const { n, i, q, ossos } = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, tam)));
  let o = 4 + tam;
  const ler = (T, k) => { const a = new T(b, o, k); o += k * T.BYTES_PER_ELEMENT; return a; };
  const p = ler(Int16Array, n * 4), nor = ler(Int8Array, n * 4), cor = ler(Uint8Array, n * 4), si = ler(Uint8Array, n * 4), sw = ler(Uint8Array, n * 4), idx = ler(Uint32Array, i);
  const pos = new Float32Array(n * 3), c = new Float32Array(n * 3), l = new Float32Array(n), mt = new Float32Array(n * 3), k = new THREE.Color();
  for (let v = 0; v < n; v++) {
    for (let e = 0; e < 3; e++) pos[v * 3 + e] = p[v * 4 + e] * q;
    k.setRGB(cor[v * 4] / 255, cor[v * 4 + 1] / 255, cor[v * 4 + 2] / 255, THREE.SRGBColorSpace); c[v * 3] = k.r; c[v * 3 + 1] = k.g; c[v * 3 + 2] = k.b;
    l[v] = cor[v * 4 + 3] / 255;
    mt[v * 3] = (p[v * 4 + 3] >> 7) / 255; mt[v * 3 + 1] = (p[v * 4 + 3] & 127) / 127; mt[v * 3 + 2] = nor[v * 4 + 3] / 127;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('lustro', new THREE.BufferAttribute(l, 1));
  g.setAttribute('materia', new THREE.BufferAttribute(mt, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(idx) : idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.7, 0), 2);
  const nomes = Object.keys(ossos);
  return { pelagem: (malha) => criarPelagem(malha), material: materialEscultura(), geo: g, ossos, nomes, inversas: nomes.map((m) => new THREE.Matrix4().makeTranslation(-ossos[m][1], -ossos[m][2], -ossos[m][3])) };
}
