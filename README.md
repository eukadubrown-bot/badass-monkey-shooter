# Badass Monkey Shooter

Um macaquinho xaolin armado contra os engravatados de óculos escuros, numa selva procedural que não acaba. Visto de cima, com lente ultrawide e efeito miniatura (tilt-shift). Jogo 3D em Three.js, sem build, para computador e celular.

**Jogar:** https://eukadubrown-bot.github.io/badass-monkey-shooter/

## Controles

| | Computador | Celular |
|---|---|---|
| Andar e mirar | Setas (o macaco atira para onde olha) | Alavanca |
| Atirar | **W** (segure) | Botão grande |
| Saltar (no ar, as setas só viram o corpo; atirando, ele mira sozinho em quem o persegue) | **S**, ou dois toques na seta | Botão laranja |
| Correr, enquanto houver fôlego | **Espaço** (segure) | Botão do raio (toque) |
| Trocar de arma | **A** / **D** | Botões acima do tiro |
| Pausa, som | Esc ou P, M | Botões na tela |

As armas ficam no caminho e têm munição; a pistola de banana é infinita. Os engravatados vêm em ondas, com um chefe a cada quatro.

## Rodar

```bash
python3 -m http.server 8123
```

Depois abra `http://localhost:8123`. `?semente=123` repete a mesma selva. No GitHub Pages, publique a raiz da branch `main`.

## Mexer

Os números de ajuste (velocidade, vida, ondas, câmera, desfoque) estão em `js/config.js`. A divisão dos módulos está em `docs/arquitetura.md`. As páginas `testes/ver-*.html` mostram cada parte isolada.

Fontes: Titan One e Baloo 2 (SIL Open Font License). Three.js (MIT).
