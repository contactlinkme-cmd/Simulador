// Sorte "por endereço": o mesmo sorteio para a mesma pessoa, no mesmo dia, para a mesma coisa,
// nas duas cidades gêmeas. Assim, se nada da prefeitura mexeu na vida de alguém, a vida dele é
// idêntica nas duas cidades (números aleatórios comuns). Uma diferença só aparece onde a
// prefeitura mudou alguma coisa.

/** Canais de sorte (cada uso tem o seu, para um não puxar o sorteio do outro). */
export const C = {
  internacao: 1,
  diasInternado: 2,
  evitavel: 3,
  obito: 4,
  nascimento: 5,
  sexoBebe: 6,
  choqueFirma: 7,
  abrir: 8,
  setorNovo: 9,
  contratar: 10,
  foraPerde: 11,
  foraAcha: 12,
  informal: 13,
  voto: 14,
  absten: 15,
  candidato: 16,
  lance: 17,
  conversa: 18,
  nomeBebe: 19,
  informalVira: 20,
  creditoPF: 21,
  brancoNulo: 22,
  ordemFila: 23,
  salarioNovo: 24,
  quemSai: 25,
  salarioFora: 26,
  perdeBico: 27,
  saiEscola: 28,
  tipoNovo: 29,
  tracoBebe: 30,
  causaEvitavel: 31,
  maeProcura: 32,
  comissionado: 33,
} as const;

function mix(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Número em [0, 1) fixo para (seed, canal, a, b). */
export function sorte(seed: number, canal: number, a: number, b: number): number {
  let h = mix(seed * 0x9e3779b1 + 0x632be5ab);
  h = mix(h ^ Math.imul(canal + 1, 0x85ebca6b));
  h = mix(h ^ Math.imul(a + 0x1000, 0xc2b2ae35));
  h = mix(h ^ Math.imul(b + 0x2000, 0x27d4eb2f));
  return h / 4294967296;
}

/** Normal padrão a partir de dois sorteios (Box-Muller). Usa o canal e o canal + 100 (não use canais acima de 99). */
export function normal(seed: number, canal: number, a: number, b: number): number {
  const u = Math.max(1e-12, sorte(seed, canal, a, b));
  const v = sorte(seed, canal + 100, a, b);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
