// Joga no navegador e confere as regras. Uso: node testes/partida.js [url] [pasta das imagens]
// Precisa do Playwright e do servidor local ligado.
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://localhost:8123/', pasta = process.argv[3];
let falhas = 0;
const conferir = (nome, ok, extra = '') => { if (!ok) falhas++; console.log(ok ? 'ok   ' : 'FALHA', nome, extra); };

(async () => {
  const nav = await chromium.launch();
  const pag = await nav.newPage({ viewport: { width: 1280, height: 720 } });
  const erros = [];
  pag.on('pageerror', (e) => erros.push(e.message));
  pag.on('console', (m) => { if (m.type() === 'error' || /shader|WebGL.*error/i.test(m.text())) erros.push(m.text()); });
  const foto = (n) => pasta && pag.screenshot({ path: `${pasta}/${n}.png`, timeout: 120000 });
  const ler = (f, a) => pag.evaluate(f, a);
  // Adianta o jogo em passos fixos, sem depender da velocidade do desenho.
  const passar = (s) => ler((s) => { const j = window.__jogo; for (let i = 0; i < s * 60 && j.jogo.fase === 'jogando'; i++) j.atualizar(1 / 60); }, s);

  await pag.goto(url + '?teste&semente=7');
  await pag.waitForFunction(() => window.__jogo, null, { timeout: 60000 });
  await pag.waitForTimeout(2500); await foto('1-inicio');
  await pag.keyboard.press('Enter');
  await pag.waitForFunction(() => window.__jogo.jogo.fase === 'jogando', null, { timeout: 20000 });
  conferir('Enter começa a partida', true);

  await pag.keyboard.down('ArrowRight'); await passar(1.5); await pag.keyboard.up('ArrowRight');
  let e = await ler(() => ({ x: __jogo.pos.x, ang: __jogo.jogo.ang }));
  conferir('seta anda e vira o macaco', e.x > 3 && Math.abs(e.ang - Math.PI / 2) < 0.6, JSON.stringify(e));

  await ler(() => { const o = __jogo; o.pegar(o.idsArmas[1]); o.pegar(o.idsArmas[2]); });
  const n0 = await ler(() => __jogo.jogo.indice);
  await pag.keyboard.press('d'); const n1 = await ler(() => __jogo.jogo.indice);
  await pag.keyboard.press('a'); const n2 = await ler(() => __jogo.jogo.indice);
  conferir('A e D trocam de arma', n1 !== n0 && n2 === n0, `${n0} ${n1} ${n2}`);

  await passar(5); await pag.waitForTimeout(1500); await foto('2-onda');
  const vivos = await ler(() => __jogo.inimigos.vivos);
  conferir('engravatados aparecem', vivos > 0, vivos);

  // Robô: mira no mais próximo com W apertado e usa todas as armas.
  await ler(() => { __jogo.jogo.vida = 5; });
  await pag.keyboard.down('w');
  for (let k = 0; k < 6; k++) {
    await ler((k) => { const o = __jogo; o.pegar(o.idsArmas[k]); o.jogo.indice = Math.max(0, o.jogo.armas.findIndex((a) => a.id === o.idsArmas[k])); o.vestirArma(); }, k);
    await ler(() => {
      const o = __jogo;
      for (let i = 0; i < 60 * 9; i++) {
        let m = null, d = 1e9;
        for (const a of o.inimigos.ativos) if (a.vivo) { const q = Math.hypot(a.pos.x - o.pos.x, a.pos.z - o.pos.z); if (q < d) { d = q; m = a; } }
        if (m) o.jogo.ang = Math.atan2(m.pos.x - o.pos.x, m.pos.z - o.pos.z);
        o.jogo.vida = 5; o.atualizar(1 / 60);
      }
    });
    await pag.waitForTimeout(700); await foto('3-arma' + k);
  }
  await pag.keyboard.up('w');
  e = await ler(() => ({ abates: __jogo.jogo.abates, onda: __jogo.jogo.onda, pontos: __jogo.jogo.pontos, info: { ...__jogo.visao.renderer.info.render }, mem: { ...__jogo.visao.renderer.info.memory } }));
  conferir('W atira e derruba engravatados', e.abates > 8, JSON.stringify(e));
  conferir('menos de 200 draw calls', e.info.calls < 200, e.info.calls);

  await pag.keyboard.press('Escape'); await pag.waitForTimeout(600); await foto('4-pausa');
  conferir('Esc pausa', await ler(() => __jogo.jogo.fase === 'pausa'));
  await pag.keyboard.press('Escape');

  // Longe da origem, nos quatro cantos.
  for (const [i, [x, z]] of [[90, -160], [-400, 60], [700, 500], [-1500, -2300]].entries()) {
    await ler(([x, z]) => { __jogo.inimigos.limpar(); __jogo.pos.set(x, 0, z); __jogo.mundo.colidir(__jogo.pos, 0.4); }, [x, z]);
    await pag.waitForTimeout(5000); await foto('5-longe' + i);
  }

  await ler(() => { __jogo.jogo.vida = 1; }); await passar(90);
  await pag.waitForTimeout(1500);
  conferir('parado, perde e vê a tela de fim', await ler(() => __jogo.jogo.fase === 'fim')); await foto('6-fim');
  await pag.keyboard.press('Enter'); await pag.waitForTimeout(1500);
  conferir('Enter recomeça', await ler(() => __jogo.jogo.fase === 'jogando' && __jogo.jogo.pontos === 0 && __jogo.jogo.armas.length === 1));

  const cel = await nav.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  cel.on('pageerror', (x) => erros.push('celular: ' + x.message));
  await cel.goto(url + '?teste&semente=7'); await cel.waitForFunction(() => window.__jogo, null, { timeout: 60000 });
  await cel.keyboard.press('Enter'); await cel.waitForTimeout(1500);
  const toque = (sel, tipo, dx = 0) => cel.evaluate(([sel, tipo, dx]) => {
    const el = document.querySelector(sel), r = el.getBoundingClientRect(); el.setPointerCapture = () => {};
    el.dispatchEvent(new PointerEvent(tipo, { bubbles: true, cancelable: true, pointerId: 5, pointerType: 'touch', clientX: r.left + r.width / 2 + dx, clientY: r.top + r.height / 2 }));
  }, [sel, tipo, dx]);
  await toque('#tq-alavanca', 'pointerdown', 60);
  await cel.evaluate(() => { for (let i = 0; i < 60; i++) __jogo.atualizar(1 / 60); });
  conferir('alavanca anda', await cel.evaluate(() => __jogo.pos.x > 2));
  await toque('#tq-alavanca', 'pointerup'); await toque('#tq-atirar', 'pointerdown');
  await cel.evaluate(() => { for (let i = 0; i < 360; i++) { __jogo.jogo.vida = 5; __jogo.atualizar(1 / 60); } });
  await cel.waitForTimeout(800); if (pasta) await cel.screenshot({ path: `${pasta}/7-celular.png`, timeout: 120000 });

  conferir('sem erros no console', !erros.length, [...new Set(erros)].slice(0, 6).join('\n'));
  await nav.close();
  console.log(falhas ? `${falhas} falha(s)` : 'tudo certo'); process.exit(falhas ? 1 : 0);
})();
