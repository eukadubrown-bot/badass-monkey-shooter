// Lê os macacos esculpidos por ferramentas/esculpir.mjs e devolve um molde para criarMacaco().
import * as THREE from '../vendor/three.module.min.js';

export async function carregarEscultura(id) {
  const r = await fetch(new URL(`../assets/modelos/${id}.bin`, import.meta.url));
  if (!r.ok) throw new Error(`modelo ${id}: ${r.status}`);
  const b = await r.arrayBuffer(), tam = new DataView(b).getUint32(0, true);
  const { n, i, q, ossos } = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, tam)));
  let o = 4 + tam;
  const ler = (T, k) => { const a = new T(b, o, k); o += k * T.BYTES_PER_ELEMENT; return a; };
  const p = ler(Int16Array, n * 4), nor = ler(Int8Array, n * 4), cor = ler(Uint8Array, n * 4), si = ler(Uint8Array, n * 4), sw = ler(Uint8Array, n * 4), idx = ler(Uint32Array, i);
  const pos = new Float32Array(n * 3), c = new Float32Array(n * 3), l = new Float32Array(n), k = new THREE.Color();
  for (let v = 0; v < n; v++) {
    for (let e = 0; e < 3; e++) pos[v * 3 + e] = p[v * 4 + e] * q;
    k.setRGB(cor[v * 4] / 255, cor[v * 4 + 1] / 255, cor[v * 4 + 2] / 255, THREE.SRGBColorSpace); c[v * 3] = k.r; c[v * 3 + 1] = k.g; c[v * 3 + 2] = k.b;
    l[v] = cor[v * 4 + 3] / 255;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('lustro', new THREE.BufferAttribute(l, 1));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(idx) : idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.7, 0), 2);
  const nomes = Object.keys(ossos);
  return { geo: g, ossos, nomes, inversas: nomes.map((m) => new THREE.Matrix4().makeTranslation(-ossos[m][1], -ossos[m][2], -ossos[m][3])) };
}
