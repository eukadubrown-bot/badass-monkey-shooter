// Pelo curto e cheio: a malha é desenhada em várias camadas, cada uma um pouco mais para fora,
// e em cada camada só sobra o miolo de cada fio. Uma única chamada de desenho por macaco.
import * as THREE from '../vendor/three.module.min.js';

export const COMPRIMENTO = 0.044; // do fio mais longo, em unidades do modelo
const PASSO = 0.0046, CEL = 16, LADO = 80; // distância entre fios; fios por ladrilho; texels por ladrilho

// Vento do mundo, compartilhado por todos: direção e força (0 = parado, 1 = brisa, 2 = ventania).
export const VENTO = { dir: new THREE.Vector3(1, 0.08, 0.35).normalize(), forca: { value: 1 }, tempo: { value: 0 } };

let fios3d;
function texturaDeFios() { // ladrilho 3D: r = quão perto do centro do fio, g/b = inclinação, a = tom
  if (fios3d) return fios3d;
  let s = 9241; const ac = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const sem = new Float32Array(CEL ** 3 * 6); for (let i = 0; i < sem.length; i++) sem[i] = ac();
  const d = new Uint8Array(LADO ** 3 * 4), e = CEL / LADO;
  for (let k = 0, o = 0; k < LADO; k++) for (let j = 0; j < LADO; j++) for (let i = 0; i < LADO; i++, o += 4) {
    const x = (i + 0.5) * e, y = (j + 0.5) * e, z = (k + 0.5) * e, cx = x | 0, cy = y | 0, cz = z | 0; let m = 9, q = 0;
    for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) {
      const v = (((cx + a + CEL) % CEL) + CEL * (((cy + b + CEL) % CEL) + CEL * ((cz + c + CEL) % CEL))) * 6;
      const r = (cx + a + sem[v] - x) ** 2 + (cy + b + sem[v + 1] - y) ** 2 + (cz + c + sem[v + 2] - z) ** 2;
      if (r < m) { m = r; q = v; }
    }
    d[o] = Math.max(0, 1 - Math.sqrt(m) / 0.95) * 255; d[o + 1] = sem[q + 3] * 255; d[o + 2] = sem[q + 4] * 255; d[o + 3] = sem[q + 5] * 255;
  }
  const t = fios3d = new THREE.Data3DTexture(d, LADO, LADO, LADO);
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

function geometria(base, camadas) { // só os triângulos com pelo, repetidos por camada, de fora para dentro
  const g = new THREE.InstancedBufferGeometry(), m = base.attributes.materia.array, ix = base.index.array, idx = [];
  const tem = (v) => m[v * 3] > 0.25 && m[v * 3 + 2] > 0.03;
  for (let i = 0; i < ix.length; i += 3) if (tem(ix[i]) || tem(ix[i + 1]) || tem(ix[i + 2])) idx.push(ix[i], ix[i + 1], ix[i + 2]);
  for (const n in base.attributes) if (n !== 'lustro') g.setAttribute(n, base.attributes[n]);
  g.setIndex(idx); g.boundingSphere = base.boundingSphere; g.instanceCount = camadas;
  g.setAttribute('camada', new THREE.InstancedBufferAttribute(Float32Array.from({ length: camadas }, (_, i) => 1 - i / camadas), 1));
  return g;
}

function material(u) {
  // mistura: grava a cor e preserva o alfa do quadro; o alfa do fio só decide quantas amostras ele cobre
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0, alphaToCoverage: true, blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  mat.customProgramCacheKey = () => 'pelagem';
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec3 materia; attribute float camada;
uniform float uTempo, uForca, uAltura, uGiro; uniform vec3 uVento, uArrasto;
varying vec3 vRaiz, vDob; varying float vCam, vComp, vTam;
float onda(vec3 p) { return sin(p.x + 1.7 * sin(p.y * 0.8 + p.z)) * 0.6 + sin(p.y * 1.9 - p.x * 1.3 + p.z * 0.7) * 0.4; }`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
  vRaiz = position; vCam = camada; vComp = materia.z * smoothstep(0.2, 0.85, materia.x);
  vec3 nP = normalize(objectNormal);
  // penteado: para baixo e para trás, com redemoinhos
  vec3 pente = vec3(onda(position * 11.0) * 0.55, -0.62 + onda(position.zxy * 9.0) * 0.35, -0.62 + onda(position.yzx * 10.0) * 0.35);
  pente = (skinMatrix * vec4(pente, 0.0)).xyz;
  // vento: rajadas que atravessam o corpo como em capim, mais um tremor fino nas pontas
  vec3 noMundo = (modelMatrix * vec4(transformed, 1.0)).xyz, vento = transpose(mat3(modelMatrix)) * uVento;
  float corre = dot(noMundo, uVento) * 11.0 - uTempo * 6.5, raj = 0.5 + 0.5 * sin(corre + 1.6 * onda(noMundo * 3.1 + uTempo * 0.35));
  float sopro = 0.62 + 0.38 * sin(uTempo * 0.83) * sin(uTempo * 0.37 + 1.0);
  float forca = uForca * sopro * (1.75 * raj * raj - 0.3);
  vec3 lado = normalize(cross(vento, vec3(0.03, 1.0, 0.02)));
  vec3 empurra = vento * forca + lado * uForca * 0.24 * sin(uTempo * 13.0 + dot(position, vec3(61.0, 47.0, 53.0))) * raj;
  empurra += uArrasto - cross(vec3(0.0, uGiro, 0.0), transformed);
  vec3 dob = pente * 0.75 + empurra; dob -= nP * dot(dob, nP) * 0.85; // o fio deita, não entra na pele
  float dl = length(dob); dob *= min(1.0, 1.5 / max(dl, 0.001));
  vDob = normalMatrix * dob;
  transformed += normalize(nP + dob * camada) * (camada * vComp * ${COMPRIMENTO.toFixed(4)} + 0.0006);`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vTam = -mvPosition.z * 2.0 / (projectionMatrix[1][1] * uAltura);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler3D;
uniform sampler3D uFios; uniform float uClarao;
varying vec3 vRaiz, vDob; varying float vCam, vComp, vTam;`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  // de longe os fios se juntam em mechas maiores, para continuar parecendo pelo em vez de virar um borrão
  if (vComp < 0.02) discard;
  float nivel = max(0.0, log2(vTam / ${(PASSO * 0.5).toFixed(5)})), base = floor(nivel), mescla = smoothstep(0.3, 0.7, nivel - base);
  vec3 pf = vRaiz / ${(PASSO * CEL).toFixed(4)};
  vec4 fio = mix(texture(uFios, pf * exp2(-base)), texture(uFios, pf * exp2(-base - 1.0)), mescla);
  float mecha = texture(uFios, pf * 0.09).r;
  float alt = vCam / (0.66 + 0.34 * smoothstep(0.1, 0.65, mecha)); // mechas de altura desigual
  float corte = mix(0.16, 0.74, pow(min(alt, 1.0), 1.25)), cobre = clamp((fio.r - corte) / max(fwidth(fio.r), 0.04) + 0.5, 0.0, 1.0);
  if (cobre < 0.06 || alt > 1.0) discard;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  diffuseColor.rgb *= mix(0.84, 1.16, fio.a) * mix(0.8, 1.2, smoothstep(0.15, 0.6, mecha));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.45, 1.3, 1.08) + 0.012, alt * alt * 0.65); // pontas queimadas de sol
  diffuseColor.a = cobre;`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize(normal + vec3(fio.g - 0.5, fio.b - 0.5, 0.0) * 0.5 + vDob * 0.42 * alt);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(0.95, 0.6, alt);')
      .replace('#include <opaque_fragment>', `
  float beira = 1.0 - saturate(dot(normalize(vNormal), normalize(vViewPosition)));
  outgoingLight *= mix(0.2, 1.12, pow(alt, 0.8)) * (1.0 + 0.7 * beira * beira * alt); // raiz na sombra, luz passando nas pontas
  outgoingLight = mix(outgoingLight, vec3(1.0), uClarao);
#include <opaque_fragment>`);
  };
  return mat;
}

const cache = new WeakMap(), tam = new THREE.Vector2();
export function criarPelagem(malha, camadas = 30) {
  let porN = cache.get(malha.geometry); if (!porN) cache.set(malha.geometry, porN = {});
  const u = { uFios: { value: texturaDeFios() }, uTempo: VENTO.tempo, uForca: VENTO.forca, uVento: { value: VENTO.dir }, uAltura: { value: 800 }, uArrasto: { value: new THREE.Vector3() }, uGiro: { value: 0 }, uClarao: { value: 0 } };
  const m = new THREE.SkinnedMesh(porN[camadas] ??= geometria(malha.geometry, camadas), material(u));
  m.name = 'pelagem'; m.bind(malha.skeleton, malha.bindMatrix); m.boundingSphere = malha.boundingSphere; m.receiveShadow = true;
  m.onBeforeRender = (r) => { const a = r.getRenderTarget(); u.uAltura.value = a ? a.height : r.getDrawingBufferSize(tam).y; };
  malha.parent.add(m);
  // inércia: o pelo atrasa quando o macaco corre, sobe, cai ou vira, e balança até parar
  const x = new THREE.Vector3(), vx = new THREE.Vector3(), alvo = new THREE.Vector3(); let g = 0, vg = 0, angA, yA;
  return {
    malha: m,
    animar(dt, vel, y, ang, clarao) {
      if (dt <= 0) return;
      const da = angA === undefined ? 0 : Math.atan2(Math.sin(ang - angA), Math.cos(ang - angA)) / dt, dy = yA === undefined ? 0 : (y - yA) / dt; angA = ang; yA = y;
      alvo.set(0, THREE.MathUtils.clamp(-dy * 0.35, -1.3, 1.3), -vel * 1.1);
      const h = Math.min(dt, 0.033);
      vx.addScaledVector(alvo.sub(x), 170 * h).multiplyScalar(Math.exp(-11 * h)); x.addScaledVector(vx, h);
      vg += (THREE.MathUtils.clamp(da * 0.4, -4, 4) - g) * 170 * h; vg *= Math.exp(-11 * h); g += vg * h;
      u.uArrasto.value.copy(x); u.uGiro.value = g; u.uClarao.value = clarao ? 1 : 0;
    },
  };
}
