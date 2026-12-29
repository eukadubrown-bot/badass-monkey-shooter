// Câmera ultrawide vista de cima e o acabamento de miniatura:
// desfoque tilt-shift, leve distorção de lente, cor de brinquedo e vinheta.
import * as THREE from '../vendor/three.module.min.js';
import { CFG } from './config.js';

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// O raio do desfoque cresce com a distância vertical até a faixa em foco.
const MASCARA = `
uniform float uFoco, uFaixa, uTransicao;
float mascara(float y){ float d = abs(y - uFoco); return smoothstep(uFaixa, uFaixa + uTransicao, d); }`;

const FRAG_DESFOQUE = `
varying vec2 vUv; uniform sampler2D tCena; uniform vec2 uDirecao; ${MASCARA}
void main(){
  vec2 passo = uDirecao * max(mascara(vUv.y), 0.02);
  vec3 soma = vec3(0.0); float peso = 0.0;
  for (int i = -7; i <= 7; i++) {
    float f = float(i) / 7.0;
    float w = exp(-f * f * 2.2);
    vec3 c = min(texture2D(tCena, vUv + passo * f).rgb, vec3(4.0));
    w *= 1.0 + dot(c, vec3(0.33)) * 0.6; // luzes viram bolinhas, como em lente de verdade
    soma += c * w; peso += w;
  }
  gl_FragColor = vec4(soma / peso, 1.0);
}`;

const FRAG_FINAL = `
varying vec2 vUv; uniform sampler2D tCena, tBorrada;
uniform float uBarril, uSaturacao, uContraste, uVinheta, uDano; ${MASCARA}
void main(){
  vec2 p = vUv - 0.5; float r2 = dot(p, p);
  vec2 uv = 0.5 + p * (1.0 + uBarril * r2) / (1.0 + uBarril * 0.5);
  float m = smoothstep(0.0, 0.35, mascara(uv.y));
  vec3 cor = mix(texture2D(tCena, uv).rgb, texture2D(tBorrada, uv).rgb, m);
  cor *= 1.0 - uVinheta * smoothstep(0.12, 0.55, r2);
  gl_FragColor = vec4(cor, 1.0);
  #include <tonemapping_fragment>
  float l = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  gl_FragColor.rgb = max(mix(vec3(l), gl_FragColor.rgb, uSaturacao), 0.0);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(l * 0.9, 0.0, 0.0), uDano * smoothstep(0.08, 0.5, r2));
  #include <colorspace_fragment>
  gl_FragColor.rgb = clamp((gl_FragColor.rgb - 0.5) * uContraste + 0.5, 0.0, 1.0);
}`;

export function criarCamera(tela) {
  const renderer = new THREE.WebGLRenderer({ canvas: tela, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.88;
  renderer.info.autoReset = false;

  const camera = new THREE.PerspectiveCamera(CFG.camera.fov, 1, 0.5, 90);
  const alvo = new THREE.Vector3(), foco = new THREE.Vector3(), aux = new THREE.Vector3();
  const M = CFG.miniatura;

  // Aparelho sem alvo de meia precisão desenha em 8 bits, em vez de tela preta.
  const tipo = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const opcoes = { type: tipo, depthBuffer: false };
  const rtCena = new THREE.WebGLRenderTarget(4, 4, { type: tipo, samples: 4 });
  const rtA = new THREE.WebGLRenderTarget(4, 4, opcoes), rtB = new THREE.WebGLRenderTarget(4, 4, opcoes);

  const comuns = { uFoco: { value: 0.5 }, uFaixa: { value: M.faixa }, uTransicao: { value: M.transicao } };
  const material = (frag, uniforms, tom) => new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: frag, uniforms: { ...comuns, ...uniforms }, depthTest: false, depthWrite: false, toneMapped: tom });
  const mDesfoque = material(FRAG_DESFOQUE, { tCena: { value: null }, uDirecao: { value: new THREE.Vector2() } }, false);
  const mFinal = material(FRAG_FINAL, {
    tCena: { value: rtCena.texture }, tBorrada: { value: rtB.texture }, uBarril: { value: M.barril }, uDano: { value: 0 },
    uSaturacao: { value: M.saturacao }, uContraste: { value: M.contraste }, uVinheta: { value: M.vinheta } }, true);
  const quadro = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mFinal);
  quadro.frustumCulled = false;
  const cenaQuadro = new THREE.Scene(); cenaQuadro.add(quadro);
  const camQuadro = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let tremor = 0, dano = 0, razao = Math.min(devicePixelRatio || 1, 2), afasta = 1, larg = 0, alt = 0;
  let media = 16, espera = 0;

  function redimensionar() {
    larg = innerWidth; alt = innerHeight;
    renderer.setPixelRatio(razao); renderer.setSize(larg, alt, false);
    const w = Math.max(2, Math.floor(larg * razao)), h = Math.max(2, Math.floor(alt * razao));
    rtCena.setSize(w, h); rtA.setSize(w >> 1, h >> 1); rtB.setSize(w >> 1, h >> 1);
    camera.aspect = larg / alt;
    afasta = camera.aspect < 1 ? 1.18 : 1; // em pé, sobe um pouco para caber mais selva dos lados
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', redimensionar);
  redimensionar();

  let abertura = 0;
  function posicionar(pos, dirX, dirZ, dt, seco, corrida = 0) {
    const C = CFG.camera;
    const quer = corrida * CFG.corrida.abre; // a lente abre um pouco na corrida
    if (Math.abs(quer - abertura) > 0.01) {
      abertura += (quer - abertura) * Math.min(1, dt * 5);
      camera.fov = C.fov + abertura; camera.updateProjectionMatrix();
    }
    aux.set(pos.x + dirX * C.adianta, 0, pos.z + dirZ * C.adianta);
    if (seco) alvo.copy(aux); else alvo.lerp(aux, 1 - Math.exp(-C.suavidade * dt));
    tremor = Math.max(0, tremor - dt * 2.2); dano = Math.max(0, dano - dt * 2.5);
    const s = tremor * tremor * 0.55;
    const ox = (Math.random() - 0.5) * s, oz = (Math.random() - 0.5) * s;
    camera.position.set(alvo.x + ox, C.altura * afasta, alvo.z + C.recuo * afasta + oz);
    camera.lookAt(alvo.x + ox, 0.4, alvo.z + oz);
    camera.updateMatrixWorld();
    foco.set(pos.x, 0.6, pos.z).project(camera);
    comuns.uFoco.value += (THREE.MathUtils.clamp(foco.y * 0.5 + 0.5, 0.3, 0.7) - comuns.uFoco.value) * (seco ? 1 : Math.min(1, dt * 6));
  }

  function passe(mat, destino) { quadro.material = mat; renderer.setRenderTarget(destino); renderer.render(cenaQuadro, camQuadro); }

  function desenhar(cena) {
    renderer.info.reset();
    renderer.setRenderTarget(rtCena); renderer.render(cena, camera);
    const u = mDesfoque.uniforms;
    u.tCena.value = rtCena.texture; u.uDirecao.value.set(M.desfoque * alt / larg, 0); passe(mDesfoque, rtA);
    u.tCena.value = rtA.texture; u.uDirecao.value.set(0, M.desfoque); passe(mDesfoque, rtB);
    mFinal.uniforms.uDano.value = dano;
    passe(mFinal, null);
  }

  // Aparelho lento: baixa a resolução aos poucos em vez de engasgar.
  function medir(ms) {
    if (ms > 1000) return;
    media += (ms - media) * 0.03; espera -= ms;
    if (media > 24 && espera <= 0 && razao > 0.5) { razao = Math.max(0.5, razao - 0.25); espera = 2500; media = 18; redimensionar(); }
  }

  return {
    renderer, camera, posicionar, desenhar, medir,
    preparar(cena) { renderer.setRenderTarget(rtCena); renderer.compile(cena, camera); renderer.setRenderTarget(null); },
    tremer(f) { tremor = Math.min(1, Math.max(tremor, f)); },
    dano() { dano = 0.8; },
  };
}
