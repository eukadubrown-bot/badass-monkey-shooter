// Interface por cima do jogo: marcadores, barra de armas, avisos, telas e botões de toque.
const O = '#0b1a0f'; // contorno de tudo

const svg = (caixa, miolo, classe = '') =>
  `<svg class="${classe}" viewBox="${caixa}" aria-hidden="true" focusable="false">${miolo}</svg>`;
const traco = (miolo, larg = 3.4) => `<g stroke="${O}" stroke-width="${larg}" stroke-linejoin="round" stroke-linecap="round">${miolo}</g>`;

// ---- Ícones das armas (64x64, cano para a direita, inclinado para cima) ----
const inclinar = (miolo, g = -24) => svg('0 0 64 64', `<g transform="rotate(${g} 32 32)">${traco(miolo)}</g>`);
const ICONES = {
  pistola: inclinar(`
    <path d="M17 31 L13 50 Q13 54 17 54 L23 54 Q26 54 27 50 L30 37Z" fill="#8a4b22"/>
    <path d="M30 40 Q38 46 38 36" fill="none"/>
    <path d="M7 24 Q5 17 11 17 Q30 27 55 18 Q61 17 60 23 Q59 28 54 30 Q32 42 12 34 Q7 31 7 24Z" fill="#ffd23f"/>
    <path d="M13 24 Q34 34 54 24" fill="none" stroke="#c98a12" stroke-width="2.6"/>
    <path d="M55 18 Q61 17 60 23 Q59 27 56 29Z" fill="#5b3716"/>`),
  metralhadora: inclinar(`
    <path d="M4 25 L18 27 L18 37 L7 43 Q3 43 3 39Z" fill="#8a4b22"/>
    <path d="M24 37 L21 52 L29 52 L32 37Z" fill="#8a4b22"/>
    <rect x="42" y="25" width="19" height="7" rx="2" fill="#c7d0c4"/>
    <rect x="15" y="21" width="30" height="17" rx="5" fill="#4d9a4a"/>
    <circle cx="39" cy="44" r="11" fill="#a8642f"/>
    <circle cx="35.5" cy="41" r="1.4" fill="${O}" stroke="none"/><circle cx="41.5" cy="40" r="1.4" fill="${O}" stroke="none"/><circle cx="39" cy="45.5" r="1.4" fill="${O}" stroke="none"/>
    <path d="M20 26 H38" stroke="#a5e08a" stroke-width="3"/>`),
  escopeta: inclinar(`
    <path d="M2 30 L18 27 L20 37 L6 45 Q2 45 2 41Z" fill="#8a4b22"/>
    <rect x="42" y="24" width="20" height="6" rx="2" fill="#c7d0c4"/><rect x="42" y="31" width="20" height="6" rx="2" fill="#9fb09b"/>
    <path d="M20 25 L8 15 L19 18 L17 8 L25 18Z" fill="#4fae45"/>
    <rect x="15" y="18" width="31" height="25" rx="12" fill="#f5a623"/>
    <path d="M22 21 L38 41 M30 19 L43 34 M18 29 L28 42 M38 21 L22 41 M30 19 L17 33 M43 28 L32 42" stroke="#b3621a" stroke-width="2"/>`),
  bazuca: inclinar(`
    <path d="M26 36 L23 52 L31 52 L35 36Z" fill="#8a4b22"/>
    <path d="M3 21 L11 24 L11 38 L3 41Z" fill="#3b7d3c"/>
    <rect x="9" y="22" width="34" height="18" rx="3" fill="#59a84f"/>
    <path d="M14 27 H36" stroke="#a5e08a" stroke-width="3"/>
    <rect x="22" y="13" width="10" height="9" rx="2" fill="#e5322d"/>
    <circle cx="49" cy="31" r="13" fill="#8f5428"/>
    <circle cx="49" cy="26" r="1.7" fill="${O}" stroke="none"/><circle cx="55" cy="31" r="1.7" fill="${O}" stroke="none"/><circle cx="50" cy="35" r="1.7" fill="${O}" stroke="none"/>
    <path d="M42 25 Q44 22 47 21" stroke="#d99a62" stroke-width="2.6" fill="none"/>`),
  zarabatana: inclinar(`
    <rect x="1" y="28" width="46" height="10" rx="4" fill="#d9c24a"/>
    <path d="M14 28 V38 M29 28 V38" stroke-width="3"/>
    <path d="M5 31.5 H11 M18 31.5 H26" stroke="#fff3a8" stroke-width="2"/>
    <path d="M37 38 Q34 48 40 54 Q44 46 41 38Z" fill="#e5322d"/><path d="M31 38 Q26 45 29 51 Q35 46 35 38Z" fill="#33b5c9"/>
    <path d="M50 33 L63 33" stroke-width="3.6"/>
    <path d="M47 27 L56 33 L47 39Z" fill="#ff5ea8"/>`),
  raio: svg('0 0 64 64', traco(`
    <path d="M10 60 Q6 44 11 36 Q17 25 30 27 Q36 40 32 60Z" fill="#26313a"/>
    <path d="M17 60 Q16 48 24 45 Q33 45 32 60Z" fill="#fff4d6"/>
    <path d="M25 25 Q40 14 55 25 Q61 31 58 41 Q53 34 44 37 Q34 41 27 42Z" fill="#ff9d1f"/>
    <path d="M27 35 Q43 28 58 33" fill="none" stroke="#a8480e" stroke-width="2.6"/>
    <path d="M50 22 Q61 27 58 41 Q55 36 51 35Z" fill="#e5322d"/>
    <circle cx="21" cy="34" r="6" fill="#4fd8ee"/><circle cx="22" cy="34" r="2" fill="${O}" stroke="none"/>
    <path d="M42 2 L30 13 L38 13 L34 21 L48 10 L40 10Z" fill="#ffe14a" stroke-width="2.8"/>`)),
  generica: svg('0 0 64 64', traco(`
    <rect x="9" y="14" width="46" height="40" rx="6" fill="#b06a30"/><path d="M9 25 H55 M9 43 H55" stroke-width="2.6"/>
    <circle cx="32" cy="34" r="13" fill="#ffd23f"/><circle cx="32" cy="34" r="5" fill="#e5322d"/><path d="M32 17 V26 M32 42 V51 M15 34 H24 M40 34 H49"/>`)),
};
const PALAVRAS = [
  [/raio|tucano|laser/, 'raio'], [/zaraba|dardo/, 'zarabatana'], [/bazuca|foguete|granada/, 'bazuca'],
  [/escopeta|abacaxi/, 'escopeta'], [/metralh|coquinho/, 'metralhadora'], [/pistola|banana/, 'pistola'],
];
function iconeArma({ id = '', nome = '' }) {
  for (const texto of [id, nome]) {
    const limpo = String(texto).toLowerCase();
    for (const [re, k] of PALAVRAS) if (re.test(limpo)) return ICONES[k];
  }
  return ICONES.generica;
}

// ---- Outros desenhos ----
const BANANA = svg('0 0 48 48', `<g class="cheia">${traco(`
  <path d="M10 6 Q15 4 16 10 Q19 27 41 31 Q46 32 45 37 Q43 42 36 42 Q11 41 8 13 Q7 7 10 6Z" fill="#ffd23f"/>
  <path d="M13 15 Q18 32 38 36" fill="none" stroke="#d8960f" stroke-width="2.8"/>
  <path d="M10 6 Q15 4 15.5 9 L9 11 Q8 7 10 6Z" fill="#6b431b"/><path d="M42 31.5 Q46 33 45 37 L40.5 39Z" fill="#6b431b"/>`, 3.6)}</g>
  <path class="vazia" d="M10 6 Q15 4 16 10 Q19 27 41 31 Q46 32 45 37 Q43 42 36 42 Q11 41 8 13 Q7 7 10 6Z"/>`, 'banana');
const SETA = (g) => svg('0 0 24 24', `<path transform="rotate(${g} 12 12)" d="M12 3.5 L21 14 H15.5 V20.5 H8.5 V14 H3Z" fill="currentColor"/>`, 'seta');
const INFINITO = svg('0 0 34 18', '<path d="M17 9 C13 3 10 2.5 8 2.5 a6.5 6.5 0 0 0 0 13 C10 15.5 13 15 17 9 C21 3 24 2.5 26 2.5 a6.5 6.5 0 0 1 0 13 C24 15.5 21 15 17 9Z" fill="none" stroke="currentColor" stroke-width="4"/>', 'infinito');
const MIRA = svg('0 0 64 64', `<g fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"><circle cx="32" cy="32" r="17"/><path d="M32 6 V20 M32 44 V58 M6 32 H20 M44 32 H58"/></g><circle cx="32" cy="32" r="4.5" fill="currentColor"/>`);
const VIRAR = (lado) => svg('0 0 24 24', `<path d="${lado < 0 ? 'M15.5 4.5 L8 12 L15.5 19.5' : 'M8.5 4.5 L16 12 L8.5 19.5'}" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>`);
const ALTO_FALANTE = svg('0 0 32 32', `<path d="M4 12 H9 L17 5.5 V26.5 L9 20 H4Z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
  <g class="ondas" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M21.5 12 Q24 16 21.5 20"/><path d="M25.5 8.5 Q30 16 25.5 23.5"/></g>
  <g class="cortado" fill="none" stroke="#ff7a6b" stroke-width="3.4" stroke-linecap="round"><path d="M22 12 L29 20 M29 12 L22 20"/></g>`);
const PAUSA = svg('0 0 32 32', '<path d="M11 7 V25 M21 7 V25" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>');

const PULO = svg('0 0 64 64', '<g fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path d="M8 48 Q30 4 52 40"/><path d="M53 22 V42 H33"/></g>');
const RAIO = svg('0 0 64 64', '<path d="M37 5 L13 36 H29 L25 59 L51 26 H34Z" fill="currentColor" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>');

/** Rosto do macaco (512x512), usado no cartaz e nos ícones do aplicativo. */
export const ROSTO = `<g stroke="${O}" stroke-width="13" stroke-linejoin="round" stroke-linecap="round">
  <path d="M404 158 Q470 120 492 146 Q486 176 420 186Z" fill="#c4211f"/><path d="M404 172 Q474 190 476 226 Q444 238 398 194Z" fill="#e5322d"/>
  <circle cx="82" cy="268" r="58" fill="#8a4a22"/><circle cx="430" cy="268" r="58" fill="#8a4a22"/>
  <circle cx="84" cy="270" r="29" fill="#f3b98a" stroke-width="9"/><circle cx="428" cy="270" r="29" fill="#f3b98a" stroke-width="9"/>
  <path d="M256 62 C366 62 426 140 426 250 C426 372 356 452 256 452 C156 452 86 372 86 250 C86 140 146 62 256 62Z" fill="#9a5528"/>
  <path d="M146 126 Q174 78 256 76 Q338 78 366 126 Q256 158 146 126Z" fill="#ab632f" stroke="none"/>
  <g fill="#54290f" stroke="none"><circle cx="216" cy="98" r="8"/><circle cx="256" cy="94" r="8"/><circle cx="296" cy="98" r="8"/><circle cx="212" cy="122" r="8"/><circle cx="256" cy="120" r="8"/><circle cx="300" cy="122" r="8"/></g>
  <path d="M256 236 C222 186 128 190 128 272 C128 300 140 318 152 332 C150 396 194 430 256 430 C318 430 362 396 360 332 C372 318 384 300 384 272 C384 190 290 186 256 236Z" fill="#ffcf9f" stroke-width="9"/>
  <path d="M97 190 Q104 146 128 118 Q256 158 384 118 Q408 146 415 190 Q256 228 97 190Z" fill="#e5322d"/>
  <path d="M130 146 Q256 182 382 146" fill="none" stroke="#ff7a5c" stroke-width="11"/>
  <ellipse cx="190" cy="272" rx="35" ry="38" fill="#fff" stroke-width="10"/><ellipse cx="322" cy="272" rx="35" ry="38" fill="#fff" stroke-width="10"/>
  <circle cx="200" cy="277" r="20" fill="${O}" stroke="none"/><circle cx="312" cy="277" r="20" fill="${O}" stroke="none"/>
  <circle cx="207" cy="269" r="7" fill="#fff" stroke="none"/><circle cx="319" cy="269" r="7" fill="#fff" stroke="none"/>
  <path d="M136 222 L236 256 L232 232 L144 200Z" fill="#4c260f" stroke-width="9"/><path d="M376 222 L276 256 L280 232 L368 200Z" fill="#4c260f" stroke-width="9"/>
  <path d="M146 326 L184 334 M328 334 L366 326" stroke="#e5322d" stroke-width="13"/>
  <path d="M243 324 L248 328 M269 324 L264 328" stroke-width="12"/>
  <path d="M186 366 Q262 392 338 350 Q330 408 262 408 Q204 406 186 366Z" fill="#7a1a1a" stroke-width="10"/>
  <path d="M206 374 Q262 388 322 360 L318 374 Q262 398 214 386Z" fill="#fff" stroke="none"/>
</g>`;
// Engravatado do cartaz (centro em 0,0; cabeça para cima).
const ENGRAVATADO = `<g stroke="${O}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round">
  <path d="M-52 118 Q-54 52 -20 44 H20 Q54 52 52 118Z" fill="#2b3038"/><path d="M-19 44 L0 88 L19 44Z" fill="#fff" stroke-width="5"/>
  <path d="M-7 50 H7 L4 60 L10 92 L0 104 L-10 92 L-4 60Z" fill="#e5322d" stroke-width="4"/>
  <ellipse cx="0" cy="0" rx="46" ry="48" fill="#fbfaf4"/>
  <path d="M-42 -10 H42 L38 8 Q22 22 5 4 H-5 Q-22 22 -38 8Z" fill="#14181d" stroke-width="5"/><path d="M-31 -3 L-22 -3 M13 -3 L22 -3" stroke="#8fa3b5" stroke-width="4"/>
  <path d="M-10 28 H10" stroke-width="5"/></g>`;

const raiosSol = (() => {
  let d = '';
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2, b = a + Math.PI / 18, R = 420;
    d += `M400 285 L${(400 + Math.cos(a) * R).toFixed(1)} ${(285 + Math.sin(a) * R).toFixed(1)} L${(400 + Math.cos(b) * R).toFixed(1)} ${(285 + Math.sin(b) * R).toFixed(1)}Z`;
  }
  return d;
})();
const letreiro = (texto, y, tam, larg, cor) => {
  const base = `x="400" y="${y}" font-size="${tam}" textLength="${larg}" lengthAdjust="spacingAndGlyphs"`;
  return `<text ${base} dy="9" fill="${O}" stroke="${O}" stroke-width="30">${texto}</text>
    <text ${base} dy="5" fill="#a3480b" stroke="#a3480b" stroke-width="8">${texto}</text>
    <text ${base} fill="${cor}" stroke="${O}" stroke-width="13" paint-order="stroke">${texto}</text>`;
};
const CARTAZ = `<svg class="cartaz" viewBox="0 0 800 640" role="img" aria-label="Badass Monkey Shooter">
  <defs>
    <radialGradient id="pn-sol" gradientUnits="userSpaceOnUse" cx="400" cy="285" r="400"><stop offset=".2" stop-color="#ffb52e" stop-opacity=".95"/><stop offset=".62" stop-color="#f0702a" stop-opacity=".55"/><stop offset=".98" stop-color="#e5322d" stop-opacity="0"/></radialGradient>
    <linearGradient id="pn-ouro" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3a0"/><stop offset=".5" stop-color="#ffd23f"/><stop offset="1" stop-color="#ff9d1f"/></linearGradient>
  </defs>
  <path class="raios" d="${raiosSol}" fill="url(#pn-sol)"/><circle cx="400" cy="230" r="196" fill="#ffc638" stroke="${O}" stroke-width="7"/>
  <g transform="translate(188 236) rotate(-11) scale(1.12)">${ENGRAVATADO}</g><g transform="translate(612 236) rotate(11) scale(1.12)">${ENGRAVATADO}</g>
  <svg x="212" y="4" width="376" height="376" viewBox="0 0 512 512">${ROSTO}</svg>
  <g class="letreiro" text-anchor="middle" stroke-linejoin="round" transform="rotate(-3 400 440)">
    ${letreiro('BADASS', 412, 122, 540, 'url(#pn-ouro)')}
    ${letreiro('MONKEY', 536, 146, 690, 'url(#pn-ouro)')}
    <path d="M118 560 L92 594 L118 628 H682 L708 594 L682 560Z" fill="#e5322d" stroke="${O}" stroke-width="10"/>
    <text x="400" y="615" font-size="58" textLength="400" fill="#fff4d6" stroke="${O}" stroke-width="7" paint-order="stroke">SHOOTER</text>
  </g></svg>`;

const COMANDOS = `
  <ul class="comandos so-teclado">
    <li><span class="setas"><kbd>${SETA(-90)}</kbd><kbd>${SETA(0)}</kbd><kbd>${SETA(180)}</kbd><kbd>${SETA(90)}</kbd></span><b>anda</b></li>
    <li><span><kbd class="forte">W</kbd></span><b>atira</b></li>
    <li><span><kbd>S</kbd></span><b>salta (ou seta 2×)</b></li>
    <li><span><kbd>espaço</kbd></span><b>corre</b></li>
    <li><span><kbd>A</kbd><kbd>D</kbd></span><b>troca de arma</b></li>
    <li><span><kbd>P</kbd></span><b>pausa</b></li>
  </ul>
  <ul class="comandos so-toque">
    <li><span><i class="mini alav"></i></span><b>anda</b></li>
    <li><span><i class="mini tiro">${MIRA}</i></span><b>atira</b></li>
    <li><span><i class="mini gesto">${PULO}</i></span><b>salta</b></li>
    <li><span><i class="mini gesto">${RAIO}</i></span><b>corre</b></li>
    <li><span><i class="mini troca">${VIRAR(-1)}${VIRAR(1)}</i></span><b>troca de arma</b></li>
  </ul>`;

const milhar = (n) => String(Math.round(n) || 0).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export function criarPainel() {
  const raiz = document.getElementById('painel');
  raiz.innerHTML = `
    <div class="pn-dano" aria-hidden="true"></div>
    <div class="pn-hud">
      <div class="pn-vida" role="img"></div>
      <div class="pn-folego" role="img" aria-label="Fôlego">${RAIO}<div><i></i></div></div>
      <div class="pn-placar"><div class="pn-pontos">0</div><div class="pn-metros">0 m</div></div>
      <div class="pn-arsenal"><div class="pn-nome"></div>
        <div class="pn-barra"><kbd class="dica">A</kbd><div class="pn-armas"></div><kbd class="dica">D</kbd></div></div>
    </div>
    <div class="pn-aviso" role="status"></div>
    <div class="pn-toque">
      <div id="tq-alavanca"><div id="tq-pino"></div></div>
      <button id="tq-atirar" type="button" tabindex="-1" aria-label="Atirar">${MIRA}</button>
      <button id="tq-saltar" type="button" tabindex="-1" aria-label="Saltar">${PULO}</button>
      <button id="tq-correr" type="button" tabindex="-1" aria-label="Correr">${RAIO}</button>
      <button id="tq-anterior" type="button" tabindex="-1" aria-label="Arma anterior">${VIRAR(-1)}</button>
      <button id="tq-proxima" type="button" tabindex="-1" aria-label="Próxima arma">${VIRAR(1)}</button>
    </div>
    <div class="pn-tela" hidden></div>
    <div class="pn-cantos">
      <button id="tq-pausa" type="button" tabindex="-1" aria-label="Pausar">${PAUSA}</button>
      <button id="pn-som" type="button" aria-label="Som">${ALTO_FALANTE}</button>
    </div>`;
  const $ = (s) => raiz.querySelector(s);
  const elVida = $('.pn-vida'), elPontos = $('.pn-pontos'), elMetros = $('.pn-metros'), elArmas = $('.pn-armas');
  const elNome = $('.pn-nome'), elAviso = $('.pn-aviso'), elDano = $('.pn-dano'), elTela = $('.pn-tela'), elSom = $('#pn-som');
  const calmo = matchMedia('(prefers-reduced-motion: reduce)');
  // Reinicia uma animação curta sem forçar recálculo de leiaute.
  const animar = (el, quadros, ms, easing = 'ease-out') => { if (!calmo.matches) el.animate?.(quadros, { duration: ms, easing }); };

  // ---- Marcadores ----
  let vidaAtual = -1, vidaMax = -1, pontosAtual = 0, metrosAtual = 0;
  function vida(atual, max) {
    atual = Math.max(0, Math.ceil(atual));
    if (atual === vidaAtual && max === vidaMax) return;
    if (max !== vidaMax) elVida.innerHTML = BANANA.repeat(max);
    for (let i = 0; i < max; i++) {
      const b = elVida.children[i];
      b.classList.toggle('perdida', i >= atual);
      if (vidaAtual >= 0 && max === vidaMax) {
        if (i >= atual && i < vidaAtual) animar(b, [{ transform: 'scale(1.7) rotate(-25deg)' }, { transform: 'none' }], 420);
        if (i < atual && i >= vidaAtual) animar(b, [{ transform: 'scale(.3)' }, { transform: 'scale(1.4)', offset: 0.6 }, { transform: 'none' }], 420);
      }
    }
    elVida.classList.toggle('ultima', atual === 1);
    elVida.setAttribute('aria-label', `Vida: ${atual} de ${max}`);
    vidaAtual = atual; vidaMax = max;
  }
  const elFolego = $('.pn-folego'), elNivel = $('.pn-folego i'), elCorrer = $('#tq-correr');
  let nivelAtual = -1, modoFolego = '';
  function folego(nivel, correndo, cansado) {
    nivel = Math.round(nivel * 100) / 100;
    if (nivel !== nivelAtual) { nivelAtual = nivel; elNivel.style.transform = `scaleX(${nivel})`; }
    const modo = correndo ? 'correndo' : cansado ? 'cansado' : '';
    if (modo === modoFolego) return;
    modoFolego = modo; elFolego.className = `pn-folego ${modo}`; elCorrer.classList.toggle('ativo', correndo);
  }
  function pontos(n) {
    if (n === pontosAtual) return;
    if (n > pontosAtual) animar(elPontos, [{ transform: 'scale(1.18)' }, { transform: 'none' }], 180);
    pontosAtual = n; elPontos.textContent = milhar(n);
  }
  function distancia(m) {
    m = Math.floor(m);
    if (m === metrosAtual) return;
    metrosAtual = m; elMetros.textContent = `${milhar(m)} m`;
  }

  // ---- Barra de armas ----
  const caixas = []; // { el, numero, id, municao }
  let armaAtual = null, idAtual = null;
  const municaoHTML = (m) => (m === Infinity ? INFINITO : String(Math.max(0, Math.ceil(m))));
  function armas(lista, indice) {
    let igual = lista.length === caixas.length;
    for (let i = 0; igual && i < lista.length; i++) igual = lista[i].id === caixas[i].id;
    if (!igual) {
      const antes = new Set(caixas.map((c) => c.id));
      elArmas.textContent = ''; caixas.length = 0; armaAtual = null;
      for (const a of lista) {
        const el = document.createElement('div');
        el.className = 'arma'; el.style.setProperty('--cor', typeof a.cor === 'number' ? `#${a.cor.toString(16).padStart(6, '0')}` : a.cor || '#ffd23f');
        el.innerHTML = `${iconeArma(a)}<span class="municao"></span>`;
        elArmas.append(el);
        caixas.push({ el, numero: el.lastElementChild, id: a.id, municao: null });
        if (antes.size && !antes.has(a.id)) animar(el, [{ transform: 'translateY(40px) scale(.4)' }, { transform: 'translateY(-14px) scale(1.15)', offset: 0.65 }, { transform: 'none' }], 460);
      }
      elArmas.parentElement.classList.toggle('sozinha', lista.length < 2);
    }
    for (let i = 0; i < lista.length; i++) {
      const c = caixas[i], m = lista[i].municao;
      if (c.municao === m) continue;
      c.municao = m; c.numero.innerHTML = municaoHTML(m); c.el.classList.toggle('pouca', m <= 5);
    }
    const nova = caixas[indice];
    if (!nova || nova === armaAtual) return;
    armaAtual?.el.classList.remove('atual');
    nova.el.classList.add('atual'); armaAtual = nova;
    if (idAtual !== nova.id) {
      idAtual = nova.id; elNome.textContent = lista[indice].nome || nova.id;
      animar(elNome, [{ transform: 'translateY(8px) scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], 200);
    }
  }

  // ---- Avisos e dano ----
  let fimAviso = 0;
  function aviso(texto, sub) {
    clearTimeout(fimAviso);
    const faixa = document.createElement('div');
    faixa.className = String(texto).length > 13 ? 'faixa longa' : 'faixa';
    const t = document.createElement('strong'); t.textContent = texto;
    faixa.style.setProperty('--letras', Math.max(6, String(texto).length));
    faixa.append(t);
    if (sub) { const s = document.createElement('span'); s.textContent = sub; faixa.append(s); }
    elAviso.replaceChildren(faixa);
    fimAviso = setTimeout(() => elAviso.replaceChildren(), 2100);
  }
  function dano() {
    elDano.animate?.([{ opacity: 1 }, { opacity: 0.75, offset: 0.25 }, { opacity: 0 }], { duration: 520, easing: 'ease-out' });
    animar(elVida, [{ transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-4px)' }, { transform: 'none' }], 260);
  }

  // ---- Telas ----
  let aoPrincipal = null, liberada = 0, tipoTela = '';
  function abrir(tipo, html, acao, espera = 0) {
    tipoTela = tipo; aoPrincipal = acao; liberada = performance.now() + espera;
    elTela.className = `pn-tela ${tipo}`; elTela.innerHTML = html; elTela.hidden = false; elTela.scrollTop = 0;
    raiz.classList.add('com-tela'); raiz.classList.toggle('tela-cheia', tipo !== 'pausa');
    elTela.querySelector('.principal').addEventListener('click', acionar);
  }
  function esconderTelas() {
    if (!tipoTela) return;
    tipoTela = ''; aoPrincipal = null; elTela.hidden = true; elTela.textContent = '';
    raiz.classList.remove('com-tela', 'tela-cheia');
  }
  function acionar() {
    if (!aoPrincipal || performance.now() < liberada) return;
    const acao = aoPrincipal;
    esconderTelas(); acao();
  }
  addEventListener('keydown', (e) => {
    if (!tipoTela || (e.code !== 'Enter' && e.code !== 'NumpadEnter' && e.code !== 'Space')) return;
    const foco = document.activeElement;
    if (foco === elSom && foco.matches(':focus-visible')) return; // quem navega por Tab usa o botão de som
    e.preventDefault();
    if (!e.repeat) acionar();
  }, { capture: true });

  const botao = (texto) => `<button class="principal" type="button">${texto}</button>`;
  function telaInicio(recorde, aoJogar) {
    abrir('inicio', `<div class="arte">${CARTAZ}</div>
      <div class="chamada"><p class="lema">Eles vieram de gravata.<br>Ele veio <em>armado</em>.</p>
        ${botao('JOGAR')}
        ${recorde > 0 ? `<p class="recorde">recorde <b>${milhar(recorde)}</b></p>` : ''}
        ${COMANDOS}</div>`, aoJogar);
  }
  function telaFim({ pontos: p = 0, recorde = 0, distancia: d = 0, abates = 0, novoRecorde = false } = {}, aoJogar) {
    abrir('fim', `<div class="carta">
        <p class="timbre">Gravata &amp; Associados <span>Recursos Humanos</span></p>
        <h2>DEMITIDO!</h2>
        <p class="motivo">Motivo: comportamento de macaco.</p>
        <dl><div class="total"><dt>pontos</dt><dd>${milhar(p)}</dd></div>
          <div><dt>engravatados abatidos</dt><dd>${milhar(abates)}</dd></div>
          <div><dt>selva percorrida</dt><dd>${milhar(d)} m</dd></div>
          ${novoRecorde ? '' : `<div><dt>recorde</dt><dd>${milhar(recorde)}</dd></div>`}</dl>
        ${novoRecorde ? '<p class="carimbo">Novo recorde!</p>' : ''}
      </div>${botao('DE NOVO!')}`, aoJogar, 450);
  }
  function pausa(ligada, aoContinuar) {
    if (!ligada) { if (tipoTela === 'pausa') esconderTelas(); return; }
    abrir('pausa', `<svg class="rosto" viewBox="0 0 512 512" aria-hidden="true">${ROSTO}</svg>
      <h2>PAUSA PRA BANANA</h2>${botao('CONTINUAR')}${COMANDOS}`, aoContinuar);
  }

  // ---- Toque e som ----
  let comToque = false;
  function toque(ligado) {
    if (ligado === comToque) return;
    comToque = !!ligado; raiz.classList.toggle('com-toque', comToque);
  }
  $('#tq-pausa').addEventListener('click', () => { // mesmo caminho da tecla P
    for (const tipo of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(tipo, { code: 'KeyP', key: 'p' }));
  });
  let aoSom = null;
  elSom.addEventListener('click', (e) => { aoSom?.(); if (e.detail) elSom.blur(); });
  function somBotao(aoAlternar, mudo) {
    aoSom = aoAlternar;
    elSom.classList.toggle('mudo', !!mudo); elSom.setAttribute('aria-pressed', String(!mudo));
    elSom.title = mudo ? 'Ligar o som (M)' : 'Desligar o som (M)';
  }

  return { vida, folego, pontos, distancia, armas, aviso, dano, telaInicio, telaFim, pausa, esconderTelas, toque, somBotao };
}
