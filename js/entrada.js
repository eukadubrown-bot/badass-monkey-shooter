// Teclado e toque, reduzidos a uma direção, um gatilho e trocas de arma.
const SETAS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

export function criarEntrada({ aoTrocar, aoPausar, aoMudo, aoTocarTela, aoSaltar }) {
  const teclas = new Set();
  const eixo = { x: 0, z: 0 };          // direção pedida, comprimento 0..1
  const alavanca = { x: 0, z: 0, id: null };
  let dedoTiro = null, corridaToque = false;
  const DOIS_TOQUES = 260; // ms entre dois toques na mesma seta
  let ultimaSeta = '', quandoSeta = -1e9;

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code in SETAS || e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    teclas.add(e.code);
    if (e.code in SETAS) {
      const dobrou = e.code === ultimaSeta && e.timeStamp - quandoSeta < DOIS_TOQUES;
      ultimaSeta = dobrou ? '' : e.code; quandoSeta = e.timeStamp;
      if (dobrou) aoSaltar();
    }
    if (e.code === 'KeyS') aoSaltar();
    else if (e.code === 'KeyA') aoTrocar(-1);
    else if (e.code === 'KeyD') aoTrocar(1);
    else if (e.code === 'Escape' || e.code === 'KeyP') aoPausar();
    else if (e.code === 'KeyM') aoMudo();
  });
  addEventListener('keyup', (e) => teclas.delete(e.code));

  function soltarTudo() { teclas.clear(); dedoTiro = null; corridaToque = false; alavanca.x = alavanca.z = 0; alavanca.id = null; mover(0, 0); tiro?.classList.remove('ativo'); }
  addEventListener('blur', () => soltarTudo());
  addEventListener('contextmenu', (e) => e.preventDefault());

  const $ = (id) => document.getElementById(id);
  const base = $('tq-alavanca'), pino = $('tq-pino'), tiro = $('tq-atirar');
  const mover = (x, y) => { if (pino) pino.style.transform = `translate(${x}px, ${y}px)`; };

  function lerAlavanca(e) {
    const r = base.getBoundingClientRect(), max = r.width * 0.38;
    let x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(x, y);
    if (d > max) { x *= max / d; y *= max / d; }
    mover(x, y);
    const zonaMorta = d < max * 0.18;
    alavanca.x = zonaMorta ? 0 : x / max; alavanca.z = zonaMorta ? 0 : y / max;
  }
  if (base) {
    base.addEventListener('pointerdown', (e) => { e.preventDefault(); alavanca.id = e.pointerId; base.setPointerCapture(e.pointerId); lerAlavanca(e); });
    base.addEventListener('pointermove', (e) => { if (e.pointerId === alavanca.id) lerAlavanca(e); });
    const fim = (e) => { if (e.pointerId === alavanca.id) { alavanca.id = null; alavanca.x = alavanca.z = 0; mover(0, 0); } };
    base.addEventListener('pointerup', fim); base.addEventListener('pointercancel', fim);
  }
  if (tiro) {
    tiro.addEventListener('pointerdown', (e) => { e.preventDefault(); dedoTiro = e.pointerId; tiro.setPointerCapture(e.pointerId); tiro.classList.add('ativo'); });
    const fim = (e) => { if (e.pointerId === dedoTiro) { dedoTiro = null; tiro.classList.remove('ativo'); } };
    tiro.addEventListener('pointerup', fim); tiro.addEventListener('pointercancel', fim);
  }
  $('tq-anterior')?.addEventListener('pointerdown', (e) => { e.preventDefault(); aoTrocar(-1); });
  $('tq-proxima')?.addEventListener('pointerdown', (e) => { e.preventDefault(); aoTrocar(1); });
  $('tq-saltar')?.addEventListener('pointerdown', (e) => { e.preventDefault(); aoSaltar(); });
  // No toque a corrida liga com um toque e vai até o fôlego acabar (ou outro toque).
  $('tq-correr')?.addEventListener('pointerdown', (e) => { e.preventDefault(); corridaToque = !corridaToque; });
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') aoTocarTela(); }, { capture: true });

  return {
    soltarTudo,
    get atirando() { return teclas.has('KeyW') || dedoTiro !== null; },
    get correndo() { return teclas.has('Space') || corridaToque; },
    pararCorrida() { corridaToque = false; },
    direcao() {
      let x = alavanca.x, z = alavanca.z;
      for (const k in SETAS) if (teclas.has(k)) { x += SETAS[k][0]; z += SETAS[k][1]; }
      const d = Math.hypot(x, z), f = d > 1 ? 1 / d : 1;
      eixo.x = x * f; eixo.z = z * f;
      return eixo;
    },
  };
}
