// O expediente dos engravatados: nascem fora da tela, cercam o macaco e batem de perto.
import * as THREE from '../vendor/three.module.min.js';
import { CFG } from './config.js';
import { criarEngravatado } from './personagens.js';

const C = CFG.inimigos;
const TEMPO_MORTE = 1.5, PREPARO = 0.42;
const volta = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function criarInimigos(cena, efeitos) {
  const ativos = [];
  const reserva = { comum: [], corredor: [], chefe: [] };
  const proj = new THREE.Vector3();

  function novo(tipo) {
    const modelo = criarEngravatado(tipo);
    cena.add(modelo.grupo);
    return { tipo, modelo, pos: modelo.grupo.position, raio: C.tipos[tipo].raio, vivo: true, vida: 0, velocidade: 0, ang: 0,
      idade: 0, preparo: 0, descanso: 0, empX: 0, empZ: 0, tempoMorto: 0, lado: 1, preso: 0, desvio: 0,
      e: { vel: 0, atacando: 0, morto: false, tempoMorto: 0 } };
  }

  // Procura um ponto livre; de preferência fora do quadro da câmera.
  function achar(jog, mundo, camera, destino) {
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2, d = C.nasceMin + Math.random() * (C.nasceMax - C.nasceMin);
      const x = jog.x + Math.sin(a) * d, z = jog.z + Math.cos(a) * d;
      if (!mundo.livre(x, z, 0.9)) continue;
      proj.set(x, 0.7, z).project(camera);
      const naTela = Math.abs(proj.x) < 1.06 && Math.abs(proj.y) < 1.06;
      if (naTela && i < 28) continue;
      destino.set(x, 0, z);
      return true;
    }
    return false;
  }

  return {
    ativos,
    get vivos() { let n = 0; for (const i of ativos) if (i.vivo) n++; return n; },

    nascer(tipo, jog, mundo, camera, onda) {
      const i = reserva[tipo].pop() || novo(tipo);
      if (!achar(jog, mundo, camera, i.pos)) { i.modelo.grupo.visible = false; reserva[tipo].push(i); return false; }
      const T = C.tipos[tipo];
      i.modelo.reiniciar(); i.modelo.grupo.visible = true; i.modelo.grupo.scale.setScalar(0.01);
      i.vivo = true; i.vida = Math.round(T.vida * (tipo === 'chefe' ? 1 + onda * 0.12 : 1));
      i.velocidade = T.velocidade * (0.88 + Math.random() * 0.24) * Math.min(1.35, 1 + onda * 0.025);
      i.idade = i.preparo = i.descanso = i.empX = i.empZ = i.tempoMorto = i.preso = i.desvio = 0;
      i.lado = Math.random() < 0.5 ? -1 : 1; i.ang = Math.atan2(jog.x - i.pos.x, jog.z - i.pos.z);
      i.e.morto = false; i.e.atacando = 0; i.e.tempoMorto = 0;
      ativos.push(i);
      return true;
    },

    // Devolve true se o golpe matou.
    ferir(i, dano, dx, dz, empurrao) {
      if (!i.vivo) return false;
      i.vida -= dano;
      const peso = i.tipo === 'chefe' ? 0.2 : 1;
      i.empX += dx * empurrao * peso; i.empZ += dz * empurrao * peso;
      const m = Math.hypot(i.empX, i.empZ); if (m > 14) { i.empX *= 14 / m; i.empZ *= 14 / m; }
      i.modelo.piscar();
      if (i.vida > 0) return false;
      i.vivo = false; i.e.morto = true; i.e.atacando = 0;
      efeitos.confete(i.pos, dx, dz, i.tipo === 'chefe' ? 1.8 : 1);
      return true;
    },

    atualizar(dt, jog, jogVivo, mundo, camera, aoBater) {
      for (let n = ativos.length - 1; n >= 0; n--) {
        const i = ativos[n], T = C.tipos[i.tipo], g = i.modelo.grupo;
        i.idade += dt;
        let vel = 0;
        if (i.vivo) {
          const dx = jog.x - i.pos.x, dz = jog.z - i.pos.z, d = Math.hypot(dx, dz) || 1;
          if (d > C.somem && achar(jog, mundo, camera, i.pos)) i.idade = 0;
          let alvoAng = Math.atan2(dx, dz);
          i.descanso -= dt;
          const alcance = T.raio + CFG.jogador.raio + 0.4;
          if (i.preparo > 0) { // braço armado: dá tempo de escapar
            i.preparo -= dt;
            i.e.atacando = Math.min(1, 1 - i.preparo / PREPARO);
            if (i.preparo <= 0) { i.descanso = 0.8; if (jogVivo && d < alcance + 0.3) aoBater(T.dano, dx / d, dz / d); }
          } else if (jogVivo && d < alcance && i.descanso <= 0) i.preparo = PREPARO;
          else {
            i.e.atacando = Math.max(i.e.atacando - dt * 5, jogVivo && d < 3.5 ? 0.35 : 0);
            // Longe, abrem em leque para cercar; perto, vão direto. Travados, contornam.
            alvoAng += i.lado * Math.min(0.5, Math.max(0, (d - 4) * 0.05)) + i.desvio;
            if (d > alcance * 0.85) vel = jogVivo ? 1 : 0.25;
          }
          i.ang += volta(alvoAng - i.ang) * Math.min(1, dt * 7);
          let mx = Math.sin(i.ang) * vel * i.velocidade, mz = Math.cos(i.ang) * vel * i.velocidade;
          for (const o of ativos) {
            if (o === i || !o.vivo) continue;
            const sx = i.pos.x - o.pos.x, sz = i.pos.z - o.pos.z, junto = i.raio + o.raio + 0.15, s2 = sx * sx + sz * sz;
            if (s2 < junto * junto && s2 > 1e-5) { const s = Math.sqrt(s2), f = (junto - s) * 9 / s; mx += sx * f; mz += sz * f; }
          }
          const ax = i.pos.x, az = i.pos.z;
          i.pos.x += (mx + i.empX) * dt; i.pos.z += (mz + i.empZ) * dt;
          mundo.colidir(i.pos, i.raio);
          const andou = Math.hypot(i.pos.x - ax, i.pos.z - az);
          if (vel > 0.5 && andou < i.velocidade * dt * 0.45) i.preso += dt; else i.preso = Math.max(0, i.preso - dt);
          if (i.preso > 0.25) { i.desvio = i.lado * 1.4; i.preso = -0.5; }
          i.desvio *= Math.exp(-dt * 1.3);
          const cresce = Math.min(1, i.idade / 0.35);
          g.scale.setScalar(T.escala * Math.max(0.01, cresce * (1 + 0.25 * Math.sin(cresce * Math.PI))));
        } else {
          i.tempoMorto += dt; i.e.tempoMorto = i.tempoMorto;
          i.pos.x += i.empX * dt; i.pos.z += i.empZ * dt;
          const some = Math.max(0, (i.tempoMorto - TEMPO_MORTE + 0.3) / 0.3);
          g.scale.setScalar(T.escala * Math.max(0.01, 1 - some));
          if (i.tempoMorto >= TEMPO_MORTE) { g.visible = false; reserva[i.tipo].push(i); ativos.splice(n, 1); continue; }
        }
        const freio = Math.exp(-dt * 7); i.empX *= freio; i.empZ *= freio;
        g.rotation.y = i.ang;
        i.e.vel = vel;
        i.modelo.animar(dt, i.e);
      }
    },

    limpar() { for (const i of ativos) { i.modelo.grupo.visible = false; reserva[i.tipo].push(i); } ativos.length = 0; },
  };
}
