// O tick 0 é o dia 1 às 06:00. Cada tick vale 15 minutos de jogo.
export const TICKS_POR_DIA = 96;
export const TICKS_POR_HORA = 4;
const DESLOCAMENTO = 6 * TICKS_POR_HORA;

export function horaDoTick(tick: number): number {
  return ((tick + DESLOCAMENTO) % TICKS_POR_DIA) / TICKS_POR_HORA;
}

export function diaDoTick(tick: number): number {
  return Math.floor((tick + DESLOCAMENTO) / TICKS_POR_DIA) + 1;
}

/** Tick das 06:00 de um dia (dia 1 = tick 0). */
export function tickDoDia(dia: number): number {
  return (dia - 1) * TICKS_POR_DIA;
}

/** "3 anos" quando a duração fecha em anos; senão "120 dias". */
export function duracaoTexto(dias: number): string {
  if (dias % 365 === 0) return dias === 365 ? "1 ano" : `${dias / 365} anos`;
  return `${dias} dias`;
}

export function relogio(tick: number): string {
  const h = horaDoTick(Math.max(0, tick));
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}
