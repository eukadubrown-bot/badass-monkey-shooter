// Música e efeitos sintetizados na hora com WebAudio: nenhum arquivo de áudio.
const CHAVE_MUDO = 'badass-monkey-mudo';
const MAX_VOZES = 22;
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
const degrau = (a, b, v) => { const x = limitar((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const nota = (m) => 440 * 2 ** ((m - 69) / 12);

function curvaTanh(forca) {
  const c = new Float32Array(1025);
  for (let i = 0; i < c.length; i++) c[i] = Math.tanh((i / 512 - 1) * forca) / Math.tanh(forca);
  return c;
}

// Intervalo mínimo entre dois toques iguais (s): evita empilhar o mesmo som no mesmo instante.
const INTERVALO = { acerto: 0.035, morte: 0.05, explosao: 0.07, passo: 0.09, vazio: 0.12, escopeta: 0.05 };

// Cada som recebe v = { tom, ruido } já ligado à própria voz, e r = ritmo (altura) com variação.
const SONS = {
  // Banana saindo do cano: "pou" de rolha com um tapinha.
  pistola(v, r) {
    v.tom({ f0: 620 * r, f1: 95 * r, dur: 0.13, vol: 0.62 });
    v.tom({ tipo: 'square', f0: 310 * r, f1: 70 * r, dur: 0.07, vol: 0.16 });
    v.ruido({ tipo: 'bandpass', f0: 2600 * r, f1: 700, q: 0.8, dur: 0.055, vol: 0.55 });
    v.tom({ f0: 125 * r, f1: 48, dur: 0.15, vol: 0.5 });
  },
  // Coquinhos: toc seco de madeira, curto para aguentar a cadência alta.
  metralhadora(v, r) {
    v.tom({ tipo: 'triangle', f0: 880 * r, f1: 190 * r, dur: 0.055, vol: 0.48 });
    v.tom({ f0: 190 * r, f1: 62, dur: 0.075, vol: 0.55 });
    v.ruido({ tipo: 'bandpass', f0: 3300 * r, f1: 1300, q: 1.1, dur: 0.035, vol: 0.5 });
  },
  // Abacaxi: estouro largo e o "tchec-tchec" de recarregar.
  escopeta(v, r) {
    v.tom({ f0: 210 * r, f1: 38, dur: 0.28, vol: 0.85, sujo: 1 });
    v.ruido({ tipo: 'lowpass', f0: 5200 * r, f1: 260, q: 0.6, dur: 0.24, vol: 0.8, sujo: 1 });
    v.ruido({ tipo: 'highpass', f0: 3000, f1: 5000, dur: 0.05, vol: 0.28 });
    v.ruido({ em: 0.25, tipo: 'bandpass', f0: 1500 * r, f1: 1250, q: 3, dur: 0.04, vol: 0.34 });
    v.ruido({ em: 0.34, tipo: 'bandpass', f0: 2300 * r, f1: 1900, q: 3, dur: 0.045, vol: 0.38 });
  },
  // Coco: "tunc" oco do tubo e um assobio descendo.
  bazuca(v, r) {
    v.tom({ f0: 170 * r, f1: 42, dur: 0.34, vol: 0.95, sujo: 1 });
    v.tom({ f0: 430 * r, f1: 250 * r, dur: 0.1, vol: 0.32 });
    v.ruido({ tipo: 'bandpass', f0: 500 * r, f1: 2600, q: 1.1, dur: 0.36, vol: 0.42, ataque: 0.04 });
    v.tom({ em: 0.05, tipo: 'triangle', f0: 1250 * r, f1: 520 * r, dur: 0.3, vol: 0.09, ataque: 0.05 });
  },
  // Sopro e "fiu" do dardo.
  zarabatana(v, r) {
    v.ruido({ tipo: 'bandpass', f0: 900 * r, f1: 4600 * r, q: 1.8, dur: 0.12, vol: 0.85, ataque: 0.012 });
    v.tom({ f0: 760 * r, f1: 1750 * r, dur: 0.1, vol: 0.22, ataque: 0.01 });
    v.tom({ f0: 260 * r, f1: 90, dur: 0.08, vol: 0.45 });
  },
  // Raio tucano: laser de filme antigo com um grasnado por baixo.
  raio(v, r) {
    v.tom({ tipo: 'sawtooth', f0: 2100 * r, f1: 170 * r, dur: 0.2, vol: 0.22, corte: 4200 });
    v.tom({ tipo: 'square', f0: 1400 * r, f1: 115 * r, dur: 0.17, vol: 0.14, corte: 3200 });
    v.tom({ tipo: 'sawtooth', f0: 520 * r, f1: 690 * r, dur: 0.09, vol: 0.2, corte: 1800, vibrato: [38, 160] });
    v.tom({ f0: 150 * r, f1: 50, dur: 0.16, vol: 0.5 });
  },

  acerto(v, r) {
    v.tom({ tipo: 'triangle', f0: 520 * r, f1: 210 * r, dur: 0.06, vol: 0.4 });
    v.ruido({ tipo: 'bandpass', f0: 1900 * r, f1: 900, q: 1.2, dur: 0.045, vol: 0.42 });
  },
  // Engravatado caindo: apito murcho e papelada voando.
  morte(v, r) {
    v.tom({ tipo: 'triangle', f0: 780 * r, f1: 170 * r, dur: 0.26, vol: 0.34, vibrato: [24, 45] });
    v.tom({ em: 0.02, f0: 230 * r, f1: 55, dur: 0.17, vol: 0.55 });
    v.ruido({ em: 0.03, tipo: 'highpass', f0: 2600, f1: 5200, dur: 0.2, vol: 0.2, ataque: 0.02 });
    v.ruido({ em: 0.12, tipo: 'highpass', f0: 3400, f1: 6000, dur: 0.14, vol: 0.13, ataque: 0.02 });
  },
  explosao(v, r) {
    v.tom({ f0: 150 * r, f1: 28, dur: 0.6, vol: 1, sujo: 1 });
    v.ruido({ tipo: 'lowpass', f0: 3800 * r, f1: 110, q: 0.7, dur: 0.7, vol: 0.95, sujo: 1 });
    v.ruido({ tipo: 'highpass', f0: 2500, f1: 4000, dur: 0.07, vol: 0.3 });
    v.ruido({ em: 0.18, tipo: 'bandpass', f0: 900 * r, f1: 300, q: 0.8, dur: 0.4, vol: 0.22, ataque: 0.05 });
  },
  pegar(v, r) {
    [0, 4, 7, 12].forEach((s, i) => v.tom({ em: i * 0.055, tipo: 'square', f0: nota(69 + s) * r, dur: 0.12, vol: 0.16, corte: 3600 }));
    v.ruido({ em: 0.2, tipo: 'bandpass', f0: 2300, f1: 1800, q: 3, dur: 0.05, vol: 0.34 });
    v.tom({ em: 0.22, tipo: 'triangle', f0: nota(81) * r, dur: 0.24, vol: 0.26 });
  },
  // Mordida e satisfação.
  banana(v, r) {
    v.ruido({ tipo: 'bandpass', f0: 1500 * r, f1: 800, q: 1.4, dur: 0.06, vol: 0.5 });
    v.ruido({ em: 0.09, tipo: 'bandpass', f0: 1150 * r, f1: 650, q: 1.4, dur: 0.06, vol: 0.42 });
    v.tom({ em: 0.12, f0: nota(72) * r, f1: nota(76) * r, dur: 0.13, vol: 0.34 });
    v.tom({ em: 0.22, f0: nota(79) * r, f1: nota(84) * r, dur: 0.2, vol: 0.36 });
  },
  // Macaco reclamando.
  dano(v, r) {
    v.tom({ tipo: 'sawtooth', f0: 720 * r, f1: 330 * r, dur: 0.2, vol: 0.3, corte: 2200, vibrato: [30, 90] });
    v.tom({ f0: 200 * r, f1: 45, dur: 0.22, vol: 0.8, sujo: 1 });
    v.ruido({ tipo: 'lowpass', f0: 1800, f1: 300, dur: 0.1, vol: 0.45 });
  },
  trocar(v, r) {
    v.ruido({ tipo: 'bandpass', f0: 1700 * r, f1: 1500, q: 4, dur: 0.035, vol: 0.55 });
    v.ruido({ em: 0.065, tipo: 'bandpass', f0: 2700 * r, f1: 2300, q: 4, dur: 0.04, vol: 0.6 });
    v.tom({ em: 0.065, tipo: 'triangle', f0: 540 * r, f1: 660 * r, dur: 0.07, vol: 0.24 });
  },
  // Salto xaolin: vento da roupa e um "uá!" curto.
  salto(v, r) {
    v.ruido({ tipo: 'bandpass', f0: 500 * r, f1: 2400, q: 1.2, dur: 0.24, vol: 0.6, ataque: 0.05 });
    v.tom({ tipo: 'triangle', f0: 520 * r, f1: 980 * r, dur: 0.16, vol: 0.3, vibrato: [26, 40] });
  },
  pouso(v, r) {
    v.tom({ f0: 130 * r, f1: 46, dur: 0.12, vol: 0.55 });
    v.ruido({ tipo: 'lowpass', f0: 1100 * r, f1: 300, dur: 0.09, vol: 0.32 });
  },
  corrida(v, r) {
    v.ruido({ tipo: 'bandpass', f0: 380 * r, f1: 1700, q: 0.9, dur: 0.34, vol: 0.5, ataque: 0.08 });
    v.tom({ f0: 150 * r, f1: 290 * r, dur: 0.2, vol: 0.28, ataque: 0.03 });
  },
  vazio(v, r) {
    v.tom({ tipo: 'square', f0: 190 * r, f1: 140 * r, dur: 0.035, vol: 0.18, corte: 1500 });
    v.ruido({ tipo: 'bandpass', f0: 3000 * r, f1: 2600, q: 4, dur: 0.03, vol: 0.5 });
  },
  passo(v, r) {
    v.ruido({ tipo: 'bandpass', f0: 620 * r, f1: 340, q: 0.9, dur: 0.055, vol: 0.32, ataque: 0.006 });
    v.tom({ f0: 105 * r, f1: 60, dur: 0.05, vol: 0.2 });
  },
  // Trombone triste.
  fim(v) {
    [[0, 58, 0.26], [0.3, 57, 0.26], [0.6, 56, 0.26], [0.9, 55, 0.95]].forEach(([em, n, dur], i) => {
      const f = nota(n);
      v.tom({ em, tipo: 'sawtooth', f0: f, f1: i === 3 ? f * 0.9 : f * 0.985, dur, vol: 0.4, corte: 1300, ataque: 0.03, vibrato: i === 3 ? [6, 9] : 0, firme: 1 });
      v.tom({ em, tipo: 'triangle', f0: f / 2, dur, vol: 0.4, ataque: 0.02, firme: 1 });
    });
  },
  // Tambores de guerra e metais.
  onda(v) {
    [0, 0.13, 0.26, 0.39].forEach((em, i) => {
      v.tom({ em, f0: 175 + i * 14, f1: 62, dur: 0.24, vol: 0.62 });
      v.ruido({ em, tipo: 'bandpass', f0: 900, f1: 400, dur: 0.05, vol: 0.3 });
    });
    [57, 64, 69].forEach((n) => v.tom({ em: 0.52, tipo: 'sawtooth', f0: nota(n), dur: 0.55, vol: 0.2, corte: 2600, ataque: 0.015, firme: 1 }));
    v.tom({ em: 0.52, f0: 130, f1: 44, dur: 0.45, vol: 0.8, sujo: 1 });
  },
  inicio(v) {
    [57, 60, 64, 69].forEach((n, i) => {
      v.tom({ em: i * 0.09, tipo: 'sawtooth', f0: nota(n), dur: 0.12, vol: 0.24, corte: 2800 });
      v.tom({ em: i * 0.09, f0: 160 + i * 20, f1: 70, dur: 0.13, vol: 0.5 });
    });
    [57, 61, 64, 69].forEach((n) => v.tom({ em: 0.38, tipo: 'sawtooth', f0: nota(n), dur: 0.6, vol: 0.16, corte: 3000, ataque: 0.01, firme: 1 }));
    // Grito do macaco: "uh-uh-ah-ah".
    [[0.42, 480, 620], [0.55, 480, 640], [0.7, 760, 1050], [0.84, 760, 1100]].forEach(([em, f0, f1]) =>
      v.tom({ em, tipo: 'triangle', f0, f1, dur: 0.1, vol: 0.3, vibrato: [32, 60] }));
  },
};

// ---- Música: 8 compassos em lá menor, 16 passos por compasso ----
const BPM = 112;
const PASSO = 60 / BPM / 4;
const TOTAL = 8 * 16;
const ACORDES = [ // [baixo, terças do acorde para a marimba]
  [33, [57, 60, 64, 69]], [33, [57, 60, 64, 67]], [29, [57, 60, 65, 69]], [31, [55, 59, 62, 67]],
  [33, [57, 60, 64, 69]], [36, [55, 60, 64, 67]], [38, [57, 62, 65, 69]], [40, [56, 59, 64, 68]],
];
// Conga: g = grave aberta, a = aguda, t = tapa, . = fantasma
const CONGA = ['t.ga..tag.ga.tgg', 't.ga..tag.gat.ag'];
const MARIMBA = '0..2..1.3..2.1..'; // índices do acorde, batida 3+3+2+3+2+3
const MARIMBA_CHEIA = '0.32.31.30.2313.';
const BAIXO = 'r..r..o.r..q.o..'; // r = raiz, q = quinta, o = oitava
const BAIXO_CHEIO = 'r.rr.ro.r.rq.oqr';
const GANCHO = [ // [passo, nota, duração em passos] em 4 compassos, repetido
  [0, 76, 3], [3, 74, 3], [6, 72, 2], [8, 69, 6], [16, 72, 3], [19, 74, 3], [22, 76, 6],
  [32, 77, 3], [35, 76, 3], [38, 74, 2], [40, 72, 4], [44, 74, 3], [48, 71, 3], [51, 74, 3], [54, 79, 7],
];
const GANCHO_EM = new Map(GANCHO.map((g) => [g[0], g]));

/** Motor ligado a um contexto (ao vivo ou offline, para teste). */
export function montarMotor(ctx) {
  const mestre = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.16;
  // O compressor aumenta o ganho sozinho; o teto suave segura o que ainda passar.
  const nivel = ctx.createGain(); nivel.gain.value = 0.62;
  const teto = ctx.createWaveShaper(); teto.curve = curvaTanh(1.4);
  comp.connect(nivel).connect(teto).connect(mestre).connect(ctx.destination);

  const efeitos = ctx.createGain(); efeitos.gain.value = 1.1; efeitos.connect(comp);
  const musica = ctx.createGain(); musica.gain.value = 0; musica.connect(comp);

  // Eco curto de mata fechada para marimba e gancho.
  const eco = ctx.createDelay(1); eco.delayTime.value = PASSO * 3;
  const ecoFiltro = ctx.createBiquadFilter(); ecoFiltro.type = 'lowpass'; ecoFiltro.frequency.value = 1700;
  const ecoVolta = ctx.createGain(); ecoVolta.gain.value = 0.3;
  const ecoSaida = ctx.createGain(); ecoSaida.gain.value = 0.35;
  eco.connect(ecoFiltro).connect(ecoVolta).connect(eco); ecoFiltro.connect(ecoSaida).connect(musica);

  const chiado = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const amostras = chiado.getChannelData(0);
  for (let i = 0; i < amostras.length; i++) amostras[i] = Math.random() * 2 - 1;
  const curvaSuja = curvaTanh(3);

  function envelope(g, t, { vol, dur, ataque = 0.002, firme }) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + ataque);
    if (firme) g.gain.setValueAtTime(vol * 0.85, Math.max(t + ataque, t + dur * 0.65));
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur + ataque);
  }
  function tom(saida, t, o) {
    const osc = ctx.createOscillator(), g = ctx.createGain(), fim = t + o.dur + (o.ataque || 0.002) + 0.01;
    osc.type = o.tipo || 'sine';
    osc.frequency.setValueAtTime(o.f0, t);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
    if (o.vibrato) {
      const l = ctx.createOscillator(), lg = ctx.createGain();
      l.frequency.value = o.vibrato[0]; lg.gain.value = o.vibrato[1];
      l.connect(lg).connect(osc.frequency); l.start(t); l.stop(fim);
    }
    envelope(g, t, o);
    if (o.corte) {
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.corte;
      osc.connect(f).connect(g);
    } else osc.connect(g);
    g.connect(saida); osc.start(t); osc.stop(fim);
    return fim;
  }
  function ruido(saida, t, o) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    const fim = t + o.dur + (o.ataque || 0.002) + 0.01;
    s.buffer = chiado; s.loop = true;
    f.type = o.tipo; f.Q.value = o.q || 0.7;
    f.frequency.setValueAtTime(o.f0, t); f.frequency.exponentialRampToValueAtTime(o.f1 || o.f0, t + o.dur);
    envelope(g, t, o);
    s.connect(f).connect(g).connect(saida); s.start(t, Math.random() * 0.9); s.stop(fim);
    return fim;
  }

  const vozes = [], ultimo = {};
  function tocar(nome, { volume = 1, ritmo = 1 } = {}, t = ctx.currentTime) {
    const feitio = SONS[nome];
    if (!feitio || !(volume > 0)) return false;
    if (t - (ultimo[nome] ?? -9) < (INTERVALO[nome] || 0.02)) return false;
    ultimo[nome] = t;
    for (let i = vozes.length - 1; i >= 0; i--) if (vozes[i].fim < t) { vozes[i].g.disconnect(); vozes.splice(i, 1); }
    if (vozes.length >= MAX_VOZES) { // a mais antiga dá lugar à nova; passos nunca roubam a vez
      if (nome === 'passo') return false;
      const v = vozes.shift();
      v.g.gain.setTargetAtTime(0, t, 0.008);
      setTimeout(() => v.g.disconnect(), 80);
    }
    const g = ctx.createGain();
    g.gain.value = limitar(volume, 0, 1.5) * (0.92 + Math.random() * 0.12);
    g.connect(efeitos);
    let sujo = null, fim = t;
    const alvo = (o) => {
      if (!o.sujo) return g;
      if (!sujo) { sujo = ctx.createWaveShaper(); sujo.curve = curvaSuja; const s = ctx.createGain(); s.gain.value = 0.6; sujo.connect(s).connect(g); }
      return sujo;
    };
    feitio({
      tom: (o) => { fim = Math.max(fim, tom(alvo(o), t + (o.em || 0), o)); },
      ruido: (o) => { fim = Math.max(fim, ruido(alvo(o), t + (o.em || 0), o)); },
    }, limitar(ritmo, 0.3, 3) * (0.94 + Math.random() * 0.12));
    vozes.push({ g, fim });
    return true;
  }

  // ---- Instrumentos da música ----
  function marimba(t, m, vol) {
    const f = nota(m);
    const g = ctx.createGain(); g.connect(musica); g.connect(eco);
    tom(g, t, { f0: f, dur: 0.34, vol });
    tom(g, t, { f0: f * 3.93, dur: 0.07, vol: vol * 0.32 });
    ultimoNo(g, t + 0.5);
  }
  // Solta o nó intermediário quando a nota acaba.
  function ultimoNo(g, fim) { if (ctx.close) setTimeout(() => g.disconnect(), Math.max(0, (fim - ctx.currentTime) * 1000 + 200)); }
  function conga(t, tipo, vol) {
    if (tipo === 't') {
      ruido(musica, t, { tipo: 'bandpass', f0: 1500, f1: 1100, q: 1.5, dur: 0.05, vol: vol * 0.8 });
      tom(musica, t, { tipo: 'triangle', f0: 420, f1: 330, dur: 0.07, vol: vol * 0.5 });
    } else if (tipo === 'a') {
      tom(musica, t, { f0: 325, f1: 262, dur: 0.17, vol: vol * 0.8 });
      ruido(musica, t, { tipo: 'bandpass', f0: 900, dur: 0.02, vol: vol * 0.3 });
    } else if (tipo === 'g') {
      tom(musica, t, { f0: 218, f1: 172, dur: 0.24, vol });
      ruido(musica, t, { tipo: 'bandpass', f0: 600, dur: 0.02, vol: vol * 0.3 });
    } else ruido(musica, t, { tipo: 'bandpass', f0: 800, dur: 0.02, vol: vol * 0.14 });
  }
  function agendarPasso(n, t, i) {
    const compasso = Math.floor(n / 16) % 8, p = n % 16, [raiz, acorde] = ACORDES[compasso];
    if (p % 2) t += PASSO * 0.14; // balanço
    const ritmo = degrau(0.15, 0.4, i), cheia = degrau(0.4, 0.65, i), fogo = degrau(0.65, 0.95, i);
    const humano = 0.88 + Math.random() * 0.24;
    const virada = compasso % 4 === 3 && p >= 12;

    conga(t, CONGA[compasso % 2][p], 0.3 * humano * (p % 4 === 0 ? 1.1 : 0.9));
    ruido(musica, t, { tipo: 'highpass', f0: 6800, dur: p % 4 === 2 ? 0.07 : 0.03, vol: (p % 4 === 2 ? 0.075 : 0.035) * humano });

    const pb = (cheia > 0.5 ? BAIXO_CHEIO : BAIXO)[p];
    if (pb !== '.') {
      const m = raiz + 12 * (raiz < 32) + (pb === 'q' ? 7 : pb === 'o' ? 12 : 0);
      const dur = cheia > 0.5 ? 0.15 : 0.24;
      tom(musica, t, { tipo: 'triangle', f0: nota(m), dur, vol: 0.42, ataque: 0.005 });
      tom(musica, t, { tipo: 'sawtooth', f0: nota(m), dur, vol: 0.1 + 0.12 * fogo, corte: 480 + 900 * fogo, ataque: 0.005 });
    }
    const pm = (ritmo > 0.5 ? MARIMBA_CHEIA : MARIMBA)[p];
    if (pm !== '.') marimba(t, acorde[+pm] + (compasso >= 4 && p % 8 === 7 ? 12 : 0), 0.21 * humano);

    if (ritmo > 0.03) {
      if (p % 4 === 0) tom(musica, t, { f0: 128, f1: 44, dur: 0.19, vol: 0.62 * ritmo });
      if ('x.x..x.x.x.x.x..'[p] === 'x') { // agogô
        const f = p % 8 < 4 ? 1180 : 880;
        tom(musica, t, { tipo: 'square', f0: f, dur: 0.055, vol: 0.022 * ritmo, corte: 3000 });
        tom(musica, t, { f0: f * 1.51, dur: 0.07, vol: 0.04 * ritmo });
      }
    }
    if (cheia > 0.03) {
      if (p === 4 || p === 12) {
        ruido(musica, t, { tipo: 'bandpass', f0: 1900, f1: 1300, q: 0.7, dur: 0.12, vol: 0.34 * cheia });
        tom(musica, t, { tipo: 'triangle', f0: 230, f1: 130, dur: 0.08, vol: 0.24 * cheia });
      }
      if ('..x..x....x..x.x'[p] === 'x' || virada) // tambor grave
        tom(musica, t, { f0: (virada ? 190 - (p - 12) * 22 : 118), f1: 58, dur: 0.22, vol: 0.4 * cheia * humano });
    }
    if (fogo > 0.03) { // metais curtos e a melodia do herói
      if ('x..x......x.....'[p] === 'x')
        for (let k = 0; k < 3; k++) tom(musica, t, { tipo: 'sawtooth', f0: nota(acorde[k] + 0.06 * (k - 1)), dur: 0.13, vol: 0.075 * fogo, corte: 2300, ataque: 0.006 });
      const g = GANCHO_EM.get(n % 64);
      if (g) {
        const m = compasso === 7 && g[1] === 79 ? 80 : g[1]; // sol sustenido no acorde de mi
        tom(musica, t, { tipo: 'square', f0: nota(m), dur: g[2] * PASSO * 0.95, vol: 0.062 * fogo, corte: 2600, ataque: 0.012, firme: 1, vibrato: [5.5, 5] });
        tom(eco, t, { tipo: 'triangle', f0: nota(m), dur: g[2] * PASSO * 0.7, vol: 0.09 * fogo });
      }
    }
  }
  return { ctx, mestre, musica, tocar, agendarPasso };
}

export const NOMES = Object.keys(SONS);
export const RITMO = { PASSO, TOTAL };

// ---- Interface pública ----
let motor = null, tentou = false, relogio = 0, nasceu = 0;
let querMusica = false, alvo = 0, atual = 0, passo = 0, proximo = 0;
let calado = false;
try { calado = localStorage.getItem(CHAVE_MUDO) === '1'; } catch { /* sem armazenamento */ }

function acordar() {
  if (!motor || document.hidden || motor.ctx.state === 'running') return;
  motor.ctx.resume?.()?.catch?.(() => {});
}
function agendar() {
  if (!motor || !querMusica || motor.ctx.state !== 'running') return;
  const agora = motor.ctx.currentTime;
  if (proximo < agora) proximo = agora + 0.05; // voltou de uma travada: segue do ponto em que está
  while (proximo < agora + 0.28) {
    atual += (alvo - atual) * 0.09;
    if (!calado) motor.agendarPasso(passo, proximo, atual);
    passo = (passo + 1) % TOTAL; proximo += PASSO;
  }
}
function ligarMusica() {
  const g = motor.musica.gain, t = motor.ctx.currentTime;
  g.cancelScheduledValues(t);
  g.setTargetAtTime(querMusica ? 0.4 : 0, t, querMusica ? 0.08 : 0.22);
  if (querMusica && !relogio) { passo = 0; proximo = t + 0.08; relogio = setInterval(agendar, 50); agendar(); }
  if (!querMusica && relogio) { clearInterval(relogio); relogio = 0; }
}

export const som = {
  iniciar() {
    if (motor) { acordar(); return; }
    if (tentou) return;
    tentou = true; nasceu = performance.now();
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      motor = montarMotor(new AC({ latencyHint: 'interactive' }));
      motor.mestre.gain.value = calado ? 0 : 1;
      const s = motor.ctx.createBufferSource(); // destrava o áudio em iOS antigo
      s.buffer = motor.ctx.createBuffer(1, 1, 22050); s.connect(motor.ctx.destination); s.start();
      acordar();
      // No iOS o contexto pode ser interrompido (ligação, bloqueio): qualquer toque o traz de volta.
      for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) window.addEventListener(ev, acordar, { capture: true, passive: true });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) motor.ctx.suspend?.()?.catch?.(() => {}); else acordar();
      });
      ligarMusica();
    } catch { motor = null; }
  },
  tocar(nome, opcoes) {
    if (!motor || calado) return;
    // No primeiro toque o contexto ainda está acordando: o som fica agendado e sai em seguida.
    if (motor.ctx.state !== 'running' && performance.now() - nasceu > 1500) return;
    try { motor.tocar(nome, opcoes); } catch { /* som nunca derruba o jogo */ }
  },
  musica(ligada) {
    querMusica = !!ligada;
    if (motor) ligarMusica();
  },
  intensidade(v) { alvo = limitar(+v || 0, 0, 1); },
  mudo(v) {
    calado = !!v;
    try { localStorage.setItem(CHAVE_MUDO, calado ? '1' : '0'); } catch { /* sem armazenamento */ }
    if (motor) motor.mestre.gain.setTargetAtTime(calado ? 0 : 1, motor.ctx.currentTime, 0.02);
  },
  estaMudo: () => calado,
};
