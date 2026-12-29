// Confere corrida, fôlego e salto. Uso: node testes/movimento.js [url] [pasta das imagens]
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://localhost:8123/', pasta = process.argv[3];
let falhas = 0;
const conferir = (n, ok, x = '') => { if (!ok) falhas++; console.log(ok ? 'ok   ' : 'FALHA', n, typeof x === 'string' ? x : JSON.stringify(x)); };
(async () => {
  const nav = await chromium.launch(), erros = [];
  const abrir = async (op) => { const p = await nav.newPage(op); p.on('pageerror', (e) => erros.push(e.message)); await p.goto(url + '?teste&semente=7'); await p.waitForFunction(() => window.__jogo, null, { timeout: 40000 }); await p.keyboard.press('Enter'); await p.waitForFunction(() => __jogo.jogo.fase === 'jogando'); return p; };
  const pc = async () => {
    const p = await abrir({ viewport: { width: 960, height: 540 } });
    // Congela o laço da tela: só os passos fixos do teste contam.
    await p.evaluate(() => { const j = __jogo; j.passo = (n, vida = true) => { for (let i = 0; i < n; i++) { if (vida) j.jogo.vida = 5; j.atualizar(1 / 60); } }; j.zera = () => { j.inimigos.limpar(); j.jogo.fila = []; j.jogo.pausaOnda = 1e9; j.pos.set(0, 0, 0); j.jogo.folego = 1; j.jogo.cansado = false; j.jogo.esperaSalto = 0; }; j.zera(); });
    await p.keyboard.down('ArrowRight');
    const [andar] = await p.evaluate(() => { __jogo.zera(); __jogo.passo(20); const x = __jogo.pos.x; __jogo.passo(20); return [__jogo.pos.x - x]; });
    await p.keyboard.down('Space');
    const c = await p.evaluate(() => { const j = __jogo; j.zera(); j.passo(20); const x = j.pos.x; j.passo(20); const r = j.pos.x - x, f = j.jogo.folego; let n = 0; while (j.jogo.correndo && n < 600) { j.pos.set(0, 0, 0); j.passo(1); n++; } const fim = j.jogo.correndo; j.passo(6); return { r, f, seg: (n + 40) / 60, fim, religou: j.jogo.correndo }; });
    conferir('Espaço corre mais rápido', c.r > andar * 1.4, [andar, c.r]);
    conferir('a corrida acaba com o fôlego', !c.fim && !c.religou && c.seg > 1.8 && c.seg < 3.2, c);
    await p.keyboard.up('Space');
    conferir('fôlego recarrega', await p.evaluate(() => { __jogo.zera(); __jogo.jogo.folego = 0; for (let i = 0; i < 300; i++) { __jogo.pos.set(0, 0, 0); __jogo.passo(1); } return __jogo.jogo.folego === 1; }));

    // Salto para a direita com perseguidor atrás; W apertado.
    await p.evaluate(() => { const j = __jogo; j.zera(); j.passo(10); j.pos.set(0, 0, 0); });
    await p.keyboard.press('s');
    const s = await p.evaluate(() => {
      const j = __jogo; if (j.jogo.salto < 0) j.saltar();
      for (let k = 0; k < 20 && !j.inimigos.ativos.length; k++) j.inimigos.nascer('comum', j.pos, j.mundo, j.visao.camera, 1);
      const i = j.inimigos.ativos[0]; i.pos.set(j.pos.x - 2.5, 0, j.pos.z); return { salto: j.jogo.salto, x: j.pos.x };
    });
    await p.keyboard.down('w');
    const v = await p.evaluate(() => { const j = __jogo, x = j.pos.x; j.jogo.espera = 0; j.passo(12); return { ang: j.jogo.ang, avancou: j.pos.x - x, noAr: j.jogo.salto >= 0 }; });
    await p.waitForTimeout(400); if (pasta) await p.screenshot({ path: `${pasta}/m-salto.png` });
    conferir('S salta', s.salto >= 0, s);
    conferir('no ar vira e atira para trás sem parar de avançar', Math.sin(v.ang) < -0.8 && v.avancou > 1, v);
    conferir('o perseguidor leva os tiros', await p.evaluate(() => { const j = __jogo; const a = j.jogo.abates, i = j.inimigos.ativos[0], vida = i ? i.vida : 0; j.passo(40); return !i || i.vida < 3 || vida < 3 || j.jogo.abates > a; }));
    await p.keyboard.up('w'); await p.keyboard.up('ArrowRight');

    const inv = await p.evaluate(() => { const j = __jogo; j.zera(); j.jogo.salto = -1; j.jogo.invencivel = 0; j.passo(40); for (let k = 0; k < 20 && !j.inimigos.ativos.length; k++) j.inimigos.nascer('comum', j.pos, j.mundo, j.visao.camera, 1); const i = j.inimigos.ativos[0]; i.pos.set(j.pos.x + 0.9, 0, j.pos.z); i.preparo = 0.1; j.jogo.vida = 5; j.saltar(); j.passo(12, false); return [j.jogo.salto >= 0, j.jogo.vida]; });
    conferir('no ar ninguém acerta', inv[0] && inv[1] === 5, inv);
    await p.evaluate(() => { __jogo.zera(); __jogo.passo(90); });
    // Eventos no mesmo instante: o intervalo real entre teclas não depende da lentidão da máquina de teste.
    const dt2 = await p.evaluate(() => { const t = (tipo) => dispatchEvent(new KeyboardEvent(tipo, { code: 'ArrowLeft' })); t('keydown'); t('keyup'); const um = __jogo.jogo.salto >= 0; t('keydown'); const dois = __jogo.jogo.salto >= 0; t('keyup'); return [um, dois]; });
    conferir('só dois toques seguidos na seta saltam', !dt2[0] && dt2[1], dt2);
    await p.keyboard.down('ArrowRight'); await p.keyboard.down('Space');
    await p.evaluate(() => { __jogo.zera(); __jogo.passo(50); }); await p.waitForTimeout(500); if (pasta) await p.screenshot({ path: `${pasta}/m-corrida.png` });
    await p.close();
  };
  const cel = async (nome, w, h) => {
    const p = await abrir({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
    const r = await p.evaluate(() => {
      const ids = ['tq-alavanca', 'tq-atirar', 'tq-saltar', 'tq-correr', 'tq-anterior', 'tq-proxima'].map((i) => [i, document.getElementById(i).getBoundingClientRect()]); const m = [];
      ids.push(['armas', document.querySelector('.pn-armas').getBoundingClientRect()]);
      for (let a = 0; a < ids.length; a++) { const A = ids[a][1]; if (A.left < 0 || A.right > innerWidth || A.bottom > innerHeight) m.push('fora ' + ids[a][0]); for (let b = a + 1; b < ids.length; b++) { const B = ids[b][1]; if (A.left < B.right && B.left < A.right && A.top < B.bottom && B.top < A.bottom) m.push(ids[a][0] + ' x ' + ids[b][0]); } }
      return m; });
    conferir(`${nome}: botões sem sobreposição`, !r.length, r);
    await p.locator('#tq-saltar').dispatchEvent('pointerdown', { pointerId: 3, pointerType: 'touch' });
    conferir(`${nome}: botão salta`, await p.evaluate(() => __jogo.jogo.salto >= 0 || __jogo.jogo.esperaSalto > 0));
    await p.locator('#tq-correr').dispatchEvent('pointerdown', { pointerId: 4, pointerType: 'touch' });
    conferir(`${nome}: botão corre`, await p.evaluate(() => __jogo.entrada.correndo));
    if (pasta) await p.screenshot({ path: `${pasta}/m-${nome}.png` });
    await p.close();
  };
  await Promise.all([pc(), cel('em-pe', 390, 844), cel('deitado', 844, 390)]);
  conferir('sem erros', !erros.length, erros);
  await nav.close(); process.exit(falhas ? 1 : 0);
})().catch((e) => { console.log('FALHA', e.message); process.exit(1); });
