// Todos os números de ajuste do jogo ficam aqui.
export const CFG = {
  jogador: { velocidade: 6.2, aceleracao: 16, giro: 14, raio: 0.42, escala: 1.25, vida: 5, invencivel: 1.1, ima: 0.32 },
  // Corrida: segura Espaço enquanto houver fôlego. Salto: tecla S ou dois toques na seta.
  corrida: { multiplicador: 1.6, duracao: 2.6, recarga: 4.5, minimo: 0.2, abre: 6 },
  salto: { distancia: 5.2, tempo: 0.58, altura: 1.15, espera: 0.45, giro: 24, ima: 0.7 },
  camera: { fov: 78, altura: 9, recuo: 5.9, adianta: 1.5, suavidade: 5 },
  // Efeito miniatura: faixa nítida em volta do macaco, desfoque e cor de brinquedo.
  miniatura: { faixa: 0.13, transicao: 0.42, desfoque: 0.016, saturacao: 1.06, contraste: 1.05, vinheta: 0.34, barril: 0.1 },
  inimigos: {
    maximo: 26, nasceMin: 12, nasceMax: 24, somem: 38,
    tipos: {
      comum:    { vida: 3,  velocidade: 2.7, raio: 0.42, dano: 1, pontos: 10, escala: 1 },
      corredor: { vida: 2,  velocidade: 4.7, raio: 0.38, dano: 1, pontos: 20, escala: 0.9 },
      chefe:    { vida: 28, velocidade: 2.1, raio: 0.8,  dano: 2, pontos: 150, escala: 1.9 },
    },
  },
  ondas: { base: 8, porOnda: 4, intervalo: 1.3, intervaloMin: 0.3, pausa: 3.5, chefeCada: 4 },
  itens: { cadaMetros: 26, chanceBanana: 0.07, chanceArma: 0.05 },
};
