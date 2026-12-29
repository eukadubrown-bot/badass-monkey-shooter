// Laço principal: junta o macaco, a selva, os engravatados, as armas e a tela.
import * as THREE from '../vendor/three.module.min.js';
import { CFG } from './config.js';
import { criarCamera } from './camera.js';
import { criarEntrada } from './entrada.js';
import { criarInimigos } from './inimigos.js';
import { criarMacaco } from './personagens.js';
import { criarMundo } from './mundo.js';
import { ARMAS, ORDEM, criarModeloArma, criarTiros, criarItens, criarEfeitos } from './armas.js';
import { criarPainel } from './painel.js';
import { som } from './som.js';

const J = CFG.jogador, S = CFG.salto, R = CFG.corrida;
const CHAVE = 'badass-monkey:recorde';
const parametros = new URLSearchParams(location.search);
const semente = Number(parametros.get('semente')) || 1 + Math.floor(Math.random() * 1e6);
const volta = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const lerRecorde = () => { try { return Number(localStorage.getItem(CHAVE)) || 0; } catch { return 0; } };
const gravarRecorde = (n) => { try { localStorage.setItem(CHAVE, n); } catch { /* sem armazenamento, segue o jogo */ } };

const cena = new THREE.Scene();
const visao = criarCamera(document.getElementById('tela'));
const { camera } = visao;
const mundo = criarMundo(cena, semente);
const efeitos = criarEfeitos(cena);
const tiros = criarTiros(cena); tiros.efeitos = efeitos;
const itens = criarItens(cena); itens.efeitos = efeitos;
const inimigos = criarInimigos(cena, efeitos);
const painel = criarPainel();

const macaco = criarMacaco();
cena.add(macaco.grupo); macaco.grupo.scale.setScalar(J.escala);
const modelos = {};
for (const id of ORDEM) { modelos[id] = criarModeloArma(id); modelos[id].visible = false; macaco.mao.add(modelos[id]); }

const pos = macaco.grupo.position;
const vel = new THREE.Vector3(), boca = new THREE.Vector3();
const estado = { vel: 0, corrida: 0, salto: -1, atirou: false, dano: false, morto: false, tempoMorto: 0 };
const jogo = {
  fase: 'inicio', t: 0, ang: 0, vida: J.vida, pontos: 0, abates: 0, distancia: 0, longe: 0,
  onda: 0, fila: [], proximo: 0, pausaOnda: 0, espera: 0, invencivel: 0, proximoItem: 0, passo: 0, congela: 0,
  folego: 1, correndo: false, cansado: false, salto: -1, saltoX: 0, saltoZ: 1, saltoVel: 0, esperaSalto: 0, miraAr: false,
  armas: [], indice: 0,
};

function vestirArma() {
  const atual = jogo.armas[jogo.indice].id;
  for (const id of ORDEM) modelos[id].visible = id === atual;
}
function trocarArma(passo) {
  if (jogo.fase !== 'jogando' || jogo.armas.length < 2) return;
  jogo.indice = (jogo.indice + passo + jogo.armas.length) % jogo.armas.length;
  vestirArma(); som.tocar('trocar');
}
function pegar(tipo) {
  if (tipo === 'banana') { jogo.vida = Math.min(J.vida, jogo.vida + 1); som.tocar('banana'); return; }
  const def = ARMAS[tipo], tenho = jogo.armas.find((a) => a.id === tipo);
  if (tenho) tenho.municao += def.municao;
  else {
    const atual = jogo.armas[jogo.indice];
    jogo.armas.push({ id: tipo, nome: def.nome, cor: def.cor, municao: def.municao });
    jogo.armas.sort((a, b) => ORDEM.indexOf(a.id) - ORDEM.indexOf(b.id));
    // Arma nova vai direto para a mão se ele estava com a inicial.
    jogo.indice = jogo.armas.findIndex((a) => a.id === (atual.id === ORDEM[0] ? tipo : atual.id));
    painel.aviso(def.nome.toUpperCase(), 'arma nova'); vestirArma();
  }
  som.tocar('pegar');
}

// As armas aparecem à frente de quem anda, primeiro as que ainda faltam.
function sortearArma() {
  const faltam = ORDEM.slice(1).filter((id) => !jogo.armas.some((a) => a.id === id) && !itens.lista.some((i) => i.tipo === id));
  if (faltam.length) return faltam[Math.random() < 0.6 ? 0 : Math.floor(Math.random() * faltam.length)];
  return ORDEM[1 + Math.floor(Math.random() * (ORDEM.length - 1))];
}
function semearItem(tipo, ang, dist) {
  for (let i = 0; i < 24; i++) {
    const a = ang + (Math.random() - 0.5) * (0.6 + i * 0.12), d = dist + Math.random() * 3;
    const x = pos.x + Math.sin(a) * d, z = pos.z + Math.cos(a) * d;
    if (mundo.livre(x, z, 0.8)) { itens.criar(tipo, x, z); return; }
  }
}

function comecarOnda() {
  jogo.onda++;
  const O = CFG.ondas, n = O.base + (jogo.onda - 1) * O.porOnda;
  jogo.fila = Array.from({ length: n }, () => (jogo.onda > 1 && Math.random() < Math.min(0.45, 0.12 + jogo.onda * 0.04) ? 'corredor' : 'comum'));
  const temChefe = jogo.onda % O.chefeCada === 0;
  if (temChefe) jogo.fila.splice(Math.floor(n / 3), 0, 'chefe');
  jogo.proximo = 0.6;
  painel.aviso(`ONDA ${jogo.onda}`, temChefe ? 'o chefe veio pessoalmente' : `${n} engravatados`);
  som.tocar('onda');
}

function comecar() {
  inimigos.limpar(); tiros.limpar(); itens.limpar(); efeitos.limpar(); macaco.reiniciar(); entrada.soltarTudo();
  pos.set(0, 0, 0); vel.set(0, 0, 0);
  Object.assign(jogo, { fase: 'jogando', ang: 0, vida: J.vida, pontos: 0, abates: 0, distancia: 0, longe: 0, onda: 0, fila: [], proximo: 0,
    pausaOnda: 1.2, espera: 0, invencivel: 0, proximoItem: CFG.itens.cadaMetros, passo: 0, congela: 0, indice: 0,
    folego: 1, correndo: false, cansado: false, salto: -1, esperaSalto: 0, miraAr: false,
    armas: [{ id: ORDEM[0], nome: ARMAS[ORDEM[0]].nome, cor: ARMAS[ORDEM[0]].cor, municao: ARMAS[ORDEM[0]].municao }] });
  estado.morto = false; estado.tempoMorto = 0;
  vestirArma(); visao.posicionar(pos, 0, 0, 0, true);
  semearItem(ORDEM[1], Math.PI, 6);
  painel.esconderTelas(); som.iniciar(); som.musica(true); som.tocar('inicio');
}

function acabar() {
  const antes = lerRecorde(), novoRecorde = jogo.pontos > antes;
  if (novoRecorde) gravarRecorde(jogo.pontos);
  jogo.fase = 'fim'; som.musica(false);
  painel.telaFim({ pontos: jogo.pontos, recorde: Math.max(antes, jogo.pontos), distancia: Math.floor(jogo.longe), abates: jogo.abates, novoRecorde }, comecar);
}

function pausar(ligar = jogo.fase === 'jogando') {
  if (jogo.fase !== 'jogando' && jogo.fase !== 'pausa') return;
  jogo.fase = ligar ? 'pausa' : 'jogando';
  entrada.soltarTudo(); painel.pausa(ligar, () => pausar(false)); som.musica(!ligar);
}

function alternarSom() { som.mudo(!som.estaMudo()); painel.somBotao(alternarSom, som.estaMudo()); }

const entrada = criarEntrada({ aoTrocar: trocarArma, aoPausar: () => pausar(), aoMudo: alternarSom, aoTocarTela: () => painel.toque(true), aoSaltar: saltar });

// Salto xaolin: segue reto para onde ia, e no ar as setas só viram o corpo. Dá para fugir atirando para trás.
function saltar() {
  if (jogo.fase !== 'jogando' || estado.morto || jogo.salto >= 0 || jogo.esperaSalto > 0) return;
  const d = entrada.direcao(), m = Math.hypot(d.x, d.z);
  jogo.saltoX = m > 0.05 ? d.x / m : Math.sin(jogo.ang); jogo.saltoZ = m > 0.05 ? d.z / m : Math.cos(jogo.ang);
  jogo.saltoVel = S.distancia / S.tempo * (jogo.correndo ? 1.3 : 1);
  jogo.salto = 0; jogo.miraAr = false; jogo.ang = Math.atan2(jogo.saltoX, jogo.saltoZ);
  som.tocar('salto'); for (let i = 0; i < 3; i++) efeitos.poeira(pos);
}

function atirar() {
  const arma = jogo.armas[jogo.indice], def = ARMAS[arma.id];
  // Ímã leve: ajeita a mira para o engravatado mais alinhado com o olhar.
  // No ar, sem outra direção nas setas, o macaco se vira sozinho para o perseguidor mais próximo.
  const noAr = jogo.salto >= 0;
  const livre = noAr && !virouNoAr();
  let melhor = livre ? Infinity : noAr ? S.ima : J.ima, giro = 0;
  for (const i of inimigos.ativos) {
    if (!i.vivo) continue;
    const dx = i.pos.x - pos.x, dz = i.pos.z - pos.z, d = Math.hypot(dx, dz);
    if (d > def.alcance) continue;
    const dif = volta(Math.atan2(dx, dz) - jogo.ang);
    const nota = livre ? d : Math.abs(dif);
    if (nota < melhor) { melhor = nota; giro = dif; if (livre) jogo.miraAr = true; }
  }
  jogo.ang += giro; macaco.grupo.rotation.y = jogo.ang;
  macaco.grupo.updateMatrixWorld(true);
  boca.copy(modelos[arma.id].userData.ponta); modelos[arma.id].localToWorld(boca); boca.y = Math.min(boca.y, 1.2);
  // Cano dentro de uma árvore: o tiro sai do corpo, para não atravessar o tronco.
  if (!mundo.livre(boca.x, boca.z, 0.05)) { boca.x = pos.x; boca.z = pos.z; }
  tiros.disparar(arma.id, boca, jogo.ang);
  efeitos.clarao(boca, jogo.ang, def.cor); som.tocar(def.som);
  estado.atirou = true; jogo.espera = 1 / def.cadencia;
  const coice = Math.min(2.5, def.empurrao * 0.22);
  if (!noAr) { vel.x -= Math.sin(jogo.ang) * coice; vel.z -= Math.cos(jogo.ang) * coice; }
  visao.tremer(def.explode ? 0.42 : def.projeteis > 1 ? 0.34 : 0.14);
  if (--arma.municao <= 0) { // acabou: larga a arma e volta para a inicial
    jogo.armas.splice(jogo.indice, 1); jogo.indice = 0; vestirArma(); som.tocar('vazio');
  }
}

function aoAcertar(alvo, dano, dx, dz, empurrao, armaId) {
  if (!alvo.vivo) return;
  if (!inimigos.ferir(alvo, dano, dx, dz, empurrao)) { som.tocar('acerto', { volume: 0.6 }); return; }
  jogo.abates++; jogo.pontos += CFG.inimigos.tipos[alvo.tipo].pontos;
  som.tocar('morte');
  if (ARMAS[armaId]?.explode) visao.tremer(0.6);
  if (alvo.tipo === 'chefe') {
    visao.tremer(1); jogo.congela = 0.12;
    itens.criar(sortearArma(), alvo.pos.x, alvo.pos.z); semearItem('banana', Math.random() * 6.28, 3);
  } else {
    const s = Math.random(), { chanceBanana: b, chanceArma: a } = CFG.itens;
    if (s < b) itens.criar('banana', alvo.pos.x, alvo.pos.z);
    else if (s < b + a) itens.criar(sortearArma(), alvo.pos.x, alvo.pos.z);
  }
}

function aoBater(dano, dx, dz) {
  if (jogo.invencivel > 0 || jogo.vida <= 0 || jogo.salto >= 0) return; // no ar, ninguém alcança
  jogo.vida = Math.max(0, jogo.vida - dano); jogo.invencivel = J.invencivel;
  vel.x += dx * 7; vel.z += dz * 7;
  estado.dano = true; painel.dano(); visao.dano(); visao.tremer(0.7); som.tocar('dano');
  if (jogo.vida <= 0) { estado.morto = true; estado.tempoMorto = 0; som.tocar('fim'); }
}

// As setas apontam para um lado diferente do salto?
function virouNoAr() {
  const d = entrada.direcao(), m = Math.hypot(d.x, d.z);
  return m > 0.05 && (d.x * jogo.saltoX + d.z * jogo.saltoZ) / m < 0.8;
}

function passoDaCorrida(dt, andando) {
  const quer = entrada.correndo && andando && !estado.morto;
  const antes = jogo.correndo;
  jogo.correndo = quer && !jogo.cansado && jogo.folego > 0 && (antes || jogo.folego >= R.minimo);
  if (jogo.correndo) {
    jogo.folego -= dt / R.duracao;
    if (jogo.folego <= 0) { jogo.folego = 0; jogo.cansado = true; jogo.correndo = false; entrada.pararCorrida(); }
    else if (!antes) som.tocar('corrida');
  } else {
    jogo.folego = Math.min(1, jogo.folego + dt / R.recarga);
    if (jogo.folego >= R.minimo * 1.6) jogo.cansado = false; // esgotou: espera um pouco antes de correr de novo
  }
  estado.corrida += ((jogo.correndo ? 1 : 0) - estado.corrida) * Math.min(1, dt * 8);
}

function passoDoJogador(dt) {
  const d = entrada.direcao(), forca = estado.morto ? 0 : Math.hypot(d.x, d.z);
  passoDaCorrida(dt, forca > 0.05);
  jogo.esperaSalto -= dt;
  if (jogo.salto >= 0) {
    vel.x = jogo.saltoX * jogo.saltoVel; vel.z = jogo.saltoZ * jogo.saltoVel;
    if (virouNoAr()) { jogo.miraAr = false; jogo.ang += volta(Math.atan2(d.x, d.z) - jogo.ang) * (1 - Math.exp(-S.giro * dt)); }
    jogo.salto += dt / S.tempo;
    if (jogo.salto >= 1 || estado.morto) {
      jogo.salto = -1; jogo.esperaSalto = S.espera; vel.multiplyScalar(0.45); jogo.passo = 0;
      som.tocar('pouso'); visao.tremer(0.2); for (let i = 0; i < 3; i++) efeitos.poeira(pos);
    }
  } else {
    const k = 1 - Math.exp(-J.aceleracao * dt), veloc = estado.morto ? 0 : J.velocidade * (jogo.correndo ? R.multiplicador : 1);
    vel.x += (d.x * veloc - vel.x) * k;
    vel.z += (d.z * veloc - vel.z) * k;
  }
  estado.salto = jogo.salto;
  if (jogo.salto < 0 && forca > 0.05) jogo.ang += volta(Math.atan2(d.x, d.z) - jogo.ang) * (1 - Math.exp(-J.giro * dt));
  const x = pos.x, z = pos.z;
  pos.x += vel.x * dt; pos.z += vel.z * dt;
  mundo.colidir(pos, J.raio);
  const andou = Math.hypot(pos.x - x, pos.z - z);
  jogo.distancia += andou; jogo.longe = Math.max(jogo.longe, Math.hypot(pos.x, pos.z));
  estado.vel = Math.min(1, andou / dt / J.velocidade);
  jogo.passo += andou;
  if (jogo.salto < 0 && jogo.passo > (jogo.correndo ? 1.1 : 1.5)) { jogo.passo = 0; som.tocar('passo', { volume: 0.35 }); efeitos.poeira(pos); }
  if (jogo.distancia > jogo.proximoItem) {
    jogo.proximoItem += CFG.itens.cadaMetros;
    semearItem(jogo.vida <= 2 && Math.random() < 0.6 ? 'banana' : sortearArma(), Math.atan2(vel.x, vel.z), 9);
  }
  // Pisca enquanto está invencível.
  macaco.grupo.visible = estado.morto || jogo.invencivel <= 0 || Math.sin(jogo.t * 38) > -0.35;
}

function passoDasOndas(dt) {
  if (jogo.pausaOnda > 0) { jogo.pausaOnda -= dt; if (jogo.pausaOnda <= 0) comecarOnda(); return; }
  if (jogo.fila.length) {
    jogo.proximo -= dt;
    if (jogo.proximo <= 0 && inimigos.vivos < CFG.inimigos.maximo) {
      if (inimigos.nascer(jogo.fila[0], pos, mundo, camera, jogo.onda)) jogo.fila.shift();
      jogo.proximo = Math.max(CFG.ondas.intervaloMin, CFG.ondas.intervalo - jogo.onda * 0.09) * (0.6 + Math.random() * 0.8);
    }
  } else if (inimigos.vivos === 0) { jogo.pausaOnda = CFG.ondas.pausa; jogo.pontos += jogo.onda * 25; painel.aviso('SELVA LIMPA', `bônus ${jogo.onda * 25}`); }
}

function atualizar(dt) {
  if (jogo.congela > 0) { jogo.congela -= dt; dt *= 0.08; }
  jogo.t += dt;
  jogo.espera -= dt; jogo.invencivel -= dt;
  passoDoJogador(dt);
  if (!estado.morto && entrada.atirando && jogo.espera <= 0) atirar();
  macaco.grupo.rotation.y = jogo.ang;
  if (estado.morto) { estado.tempoMorto += dt; if (estado.tempoMorto > 2) acabar(); } else passoDasOndas(dt);
  inimigos.atualizar(dt, pos, !estado.morto, mundo, camera, aoBater);
  tiros.atualizar(dt, mundo, inimigos.ativos, aoAcertar);
  itens.atualizar(dt, jogo.t, pos, pegar);
  efeitos.atualizar(dt);
  macaco.animar(dt, estado);
  estado.atirou = estado.dano = false;
  som.intensidade(Math.min(1, inimigos.vivos / 12));
}

function mostrar() {
  painel.vida(jogo.vida, J.vida); painel.pontos(jogo.pontos);
  painel.folego(jogo.folego, jogo.correndo, jogo.cansado);
  painel.distancia(Math.floor(jogo.longe)); painel.armas(jogo.armas, jogo.indice);
}

let antes = performance.now();
function quadro(agora) {
  requestAnimationFrame(quadro);
  const bruto = agora - antes; antes = agora;
  const dt = Math.min(0.05, Math.max(0.001, bruto / 1000));
  if (jogo.fase === 'jogando') { atualizar(dt); mostrar(); }
  else if (jogo.fase !== 'pausa') { // inicio e fim: a selva segue viva atrás da tela
    jogo.t += dt; estado.vel = estado.corrida = 0; estado.salto = -1; macaco.grupo.visible = true;
    if (estado.morto) estado.tempoMorto += dt;
    macaco.animar(dt, estado); efeitos.atualizar(dt);
    inimigos.atualizar(dt, pos, false, mundo, camera, aoBater);
  }
  const noAr = jogo.salto >= 0; // no ar a câmera segue o salto, não a mira
  visao.posicionar(pos, estado.morto ? 0 : noAr ? jogo.saltoX : Math.sin(jogo.ang), estado.morto ? 0 : noAr ? jogo.saltoZ : Math.cos(jogo.ang), dt, false, estado.corrida);
  mundo.atualizar(pos, dt, jogo.t, camera);
  visao.desenhar(cena); visao.medir(bruto);
}

jogo.armas = [{ id: ORDEM[0], nome: ARMAS[ORDEM[0]].nome, cor: ARMAS[ORDEM[0]].cor, municao: Infinity }];
vestirArma(); mostrar();
visao.posicionar(pos, 0, 0, 0, true); mundo.atualizar(pos, 0.016, 0, camera); visao.preparar(cena);
painel.somBotao(alternarSom, som.estaMudo());
if (matchMedia('(pointer: coarse)').matches) painel.toque(true);
painel.telaInicio(lerRecorde(), comecar);
document.addEventListener('visibilitychange', () => { if (document.hidden && jogo.fase === 'jogando') pausar(true); });
requestAnimationFrame(quadro);
requestAnimationFrame(() => window.jogoAbriu?.()); // tira a tela de carregamento do index.html

if (parametros.has('teste')) window.__jogo = { jogo, pos, inimigos, itens, tiros, mundo, visao, estado, entrada, saltar, pegar, atualizar, vestirArma, idsArmas: ORDEM, CFG };
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
