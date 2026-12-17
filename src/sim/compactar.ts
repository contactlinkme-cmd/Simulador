// Três anos de simulação, um quadro por tick, dariam um replay de dezenas de MB.
// Perto de cada fala guardamos tudo (um quadro por tick); no resto, um quadro a cada
// 2 horas de jogo, o suficiente para o time-lapse.

import { Estado, Replay } from "../shared/tipos";

const PASSO = 8;
const ANTES = 24;
const DEPOIS = 48;
const JANELA_BALAO = 96;

export function compactar(replay: Replay, brutos: Int16Array[], chave: number[]): void {
  const N = replay.agentes.length;
  const total = brutos.length;
  const manter = new Uint8Array(total);
  for (let t = 0; t < total; t += PASSO) manter[t] = 1;
  manter[total - 1] = 1;
  for (const k of chave) for (let t = Math.max(0, k - ANTES); t <= Math.min(total - 1, k + DEPOIS); t++) manter[t] = 1;

  // Quem ainda não nasceu fica "Ausente", parado no ponto onde vai nascer.
  const origem = replay.agentes.map((a) => {
    if (a.nascimento === undefined) return [0, 0];
    const q = brutos[Math.min(total - 1, a.nascimento)];
    return [q[a.id * 3] ?? 0, q[a.id * 3 + 1] ?? 0];
  });

  const quadros: number[][] = [];
  const ticks: number[] = [];
  for (let t = 0; t < total; t++) {
    if (!manter[t]) continue;
    const b = brutos[t];
    const q = new Array<number>(N * 3);
    for (let i = 0; i < N; i++) {
      if (i * 3 < b.length) {
        q[i * 3] = b[i * 3];
        q[i * 3 + 1] = b[i * 3 + 1];
        q[i * 3 + 2] = b[i * 3 + 2];
      } else {
        q[i * 3] = origem[i][0];
        q[i * 3 + 1] = origem[i][1];
        q[i * 3 + 2] = Estado.Ausente;
      }
    }
    quadros.push(q);
    ticks.push(t);
  }
  replay.quadros = quadros;
  replay.quadroTicks = ticks;
  replay.baloes = replay.baloes.filter((b) => chave.some((k) => b.t >= k - JANELA_BALAO && b.t <= k + JANELA_BALAO));
}
