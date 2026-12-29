# Arquitetura e contrato entre módulos

Jogo estático, sem build: módulos ES, Three.js em `vendor/` (importado por caminho relativo, sem importmap, para abrir também em Safari antigo). Nada vem da internet em tempo de execução. Tudo é modelado e sintetizado em código (geometrias, texturas de canvas, WebAudio). Comentários e textos em português do Brasil.

## Convenções
- Chão jogável plano em `y = 0`. Plano do jogo: XZ. 1 unidade ≈ a altura de um caixote; macaco com ~1,4 de altura e raio 0,4; inimigo com ~1,5 e raio 0,4.
- Frente de todo modelo = **+Z**. Direção `ang`: `dx = sin(ang)`, `dz = cos(ang)`, `rotation.y = ang`.
- Câmera quase de cima, ultrawide (fov ~80), a ~9 de altura e ~6 para +Z do macaco, olhando para ele. O que se lê no jogo é visto DE CIMA: cabeças grandes, silhuetas claras, contraste com o verde.
- `dt` em segundos (máx. 0,05), `t` = tempo de jogo em segundos.
- Visual: brinquedo/diorama de massinha. Formas arredondadas, cores saturadas, `MeshStandardMaterial` com roughness alta, `castShadow`/`receiveShadow`. Saída em sRGB com ACES (feito em `camera.js`); cores um pouco mais claras que o desejado.
- Celular é alvo: < 200 draw calls no total, geometrias e materiais compartilhados, nada de alocar objetos por quadro.

## Módulos
| Arquivo | Responsável por |
|---|---|
| `js/config.js` | Todos os números de ajuste |
| `js/jogo.js` | Laço, regras, jogador, estados, ondas |
| `js/entrada.js` | Teclado e toque |
| `js/camera.js` | Câmera ultrawide, tilt-shift, cor |
| `js/inimigos.js` | IA e grupo de inimigos |
| `js/personagens.js` | Modelos e animação do macaco e do engravatado |
| `js/mundo.js` | Selva procedural infinita, colisão, luz |
| `js/armas.js` | Definição e modelos das armas, tiros, itens no chão, partículas |
| `js/som.js` | Música e efeitos sintetizados |
| `js/painel.js`, `estilo.css` | Interface por cima do jogo |

### personagens.js
```js
export function criarMacaco() // -> { grupo: Object3D, mao: Object3D, animar(dt, e), reiniciar() }
//  e = { vel: 0..1, corrida: 0..1, salto: 0..1 (ou -1 no chão), atirou: bool (só no quadro do tiro), dano: bool (só no quadro), morto: bool, tempoMorto: s }
//  `mao`: âncora na mão, onde a arma é pendurada (frente da arma = +Z do macaco); a arma fica à frente do corpo, bem visível de cima.
export function criarEngravatado(variante) // variante: 'comum' | 'corredor' | 'chefe'
//  -> { grupo, animar(dt, e), piscar(), reiniciar() }
//  e = { vel: 0..1, atacando: 0..1, morto: bool, tempoMorto: s }  morte: cai de forma cômica, em até 0,8 s
//  piscar(): clarão curto de dano sem afetar os outros inimigos
```
### mundo.js
```js
export function criarMundo(cena, semente) // luz, sombra, névoa, chão, selva
// -> { atualizar(pos: Vector3, dt, t, camera), colidir(pos, raio) -> bool, livre(x, z, raio) -> bool, bioma(x, z) -> string }
//  colidir: empurra `pos` (x,z) para fora dos obstáculos. livre: ponto sem obstáculo (tiros, nascimento de inimigos e itens).
//  A origem (raio 7) é sempre uma clareira. Determinístico pela semente e posição.
```
### armas.js
```js
export const ARMAS // objeto por id: { id, nome, cor, dano, cadencia (tiros/s), velocidade, alcance, projeteis, abertura (rad), raio, municao (Infinity na inicial), atravessa, explode (raio ou 0), empurrao, som }
export const ORDEM // ids em ordem; ORDEM[0] = inicial
export function criarModeloArma(id) // Object3D, cano para +Z, com userData.ponta: Vector3 (boca do cano, espaço local)
export function criarTiros(cena) // -> { disparar(id, origem: Vector3, ang), atualizar(dt, mundo, alvos, aoAcertar), limpar() }
//  alvos: array de { pos: Vector3, raio, vivo }.  aoAcertar(alvo, dano, dirX, dirZ, empurrao, armaId)
export function criarItens(cena) // -> { criar(tipo, x, z), atualizar(dt, t, pos, aoPegar), limpar(), lista }
//  tipo: id de arma ou 'banana' (vida). lista: [{ tipo, x, z }]. aoPegar(tipo). Coleta a ~1,1 de distância
export function criarEfeitos(cena) // -> { clarao(pos, ang, cor), impacto(pos, cor), confete(pos, dirX, dirZ), explosao(pos, raio), poeira(pos), atualizar(dt), limpar() }
//  confete: morte do inimigo = papéis brancos, gravatinhas e óculos voando. Sem sangue.
//  criarTiros recebe os efeitos por `tiros.efeitos = efeitos` e chama impacto/explosao sozinho.
```
### som.js
```js
export const som // { iniciar() (no 1º toque), tocar(nome, {volume, ritmo}?), musica(ligada), intensidade(0..1), mudo(bool), estaMudo() }
//  nomes: um por arma (campo `som`), 'acerto','morte','explosao','pegar','banana','dano','trocar','vazio','passo','fim','onda','inicio'
//  Antes de iniciar(), e sem WebAudio, tudo é silencioso e sem erro. Limite de vozes simultâneas.
```
### painel.js
```js
export function criarPainel() // monta o DOM dentro de #painel
// -> { vida(atual, max), folego(0..1, correndo, cansado), pontos(n), distancia(m), armas(lista: [{id,nome,cor,municao}], indice), aviso(texto, sub), dano(),
//      telaInicio(recorde, aoJogar), telaFim({pontos, recorde, distancia, abates, novoRecorde}, aoJogar), pausa(bool, aoContinuar), esconderTelas(), toque(bool), somBotao(aoAlternar, mudo) }
//  Elementos de toque criados aqui, com ids fixos: #tq-alavanca (e filho #tq-pino), #tq-atirar, #tq-saltar, #tq-correr, #tq-anterior, #tq-proxima. `toque(true)` os mostra.
```
Controles: setas andam (o macaco olha para onde anda), **W** atira, **A**/**D** trocam de arma, **S** ou seta 2× salta, **Espaço** corre, Esc/P pausa, M som.
