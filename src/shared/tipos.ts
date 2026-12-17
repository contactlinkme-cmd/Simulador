// Tipos do motor da ilha (src/sim/): cenário, replay, pessoas, eventos e resumo.

import { TICKS_POR_DIA } from "./tempo";

export const TILE = {
  FUNDO: 0, // mar fundo
  RASO: 1, // mar raso (onde se pesca)
  AREIA: 2,
  GRAMA: 3,
  MATA: 4, // grama com árvores
  PEDRA: 5, // montanha
  LAGO: 6, // água doce
} as const;

export enum Estado {
  Oculto = 0, // dentro do abrigo
  Parado,
  Andando,
  Pescando,
  Plantando,
  Colhendo,
  Coletando,
  Cortando,
  Construindo,
  Bebendo,
  Comendo,
  Conversando,
  Dormindo,
  Doente,
  Roubando,
  Curando,
  Morto,
  Ausente, // ainda não nasceu
}

export type Item = "vara" | "sementes" | "machado" | "pederneira" | "faca" | "kit";

export const NOME_ITEM: Record<Item, string> = {
  vara: "Vara de pesca",
  sementes: "Saco de sementes",
  machado: "Machado",
  pederneira: "Pederneira",
  faca: "Faca",
  kit: "Kit de primeiros socorros",
};

export enum Icone {
  Peixe = 0,
  Fruta,
  Coco,
  Colheita,
  Agua,
  Coracao,
  Raiva,
  Doente,
  Fogo,
  Madeira,
  Casa,
  Semente,
  Cura,
  Alerta,
  Fala,
  Comida,
}

/** Balão sobre a cabeça: algo que de fato aconteceu naquele tick. */
export interface Balao {
  t: number;
  a: number;
  i: Icone;
}

export type TipoEventoProgramado = "tempestade" | "seca" | "fim_seca";

export interface EventoProgramado {
  dia: number;
  tipo: TipoEventoProgramado;
}

export interface Cenario {
  id: string;
  experimento: number;
  titulo: string;
  subtitulo: string;
  populacao: number;
  /** Duração da simulação em dias (365 = 1 ano). */
  dias: number;
  simulacoes: number;
  mapa: { tamanho: number; raio: number; seed: number };
  regras: { rouboPermitido: boolean; nascimentos?: boolean };
  /** Quantas pessoas recebem cada item (o resto é sorteado). */
  itens: Partial<Record<Item, number>>;
  eventosProgramados: EventoProgramado[];
}

export interface Tracos {
  ambicao: number;
  sociabilidade: number;
  medo: number;
  generosidade: number;
}

export interface Aparencia {
  pele: string;
  cabelo: string;
  roupa: string;
  calca: string;
  estiloCabelo: number;
}

export type Sexo = "F" | "M";

export interface AgenteInfo {
  id: number;
  nome: string;
  /** Idade no início da simulação (0 para quem nasceu na ilha). */
  idade: number;
  sexo: Sexo;
  /** Item salvo do naufrágio (null para quem nasceu na ilha). */
  item: Item | null;
  /** Tick do nascimento, para quem nasceu na ilha. */
  nascimento?: number;
  mae?: number;
  pai?: number;
  tracos: Tracos;
  aparencia: Aparencia;
}

export const TICKS_POR_ANO = TICKS_POR_DIA * 365;

/** Idade (em anos, fracionária) da pessoa num tick. */
export function idadeEm(a: AgenteInfo, tick: number): number {
  return a.nascimento !== undefined ? Math.max(0, tick - a.nascimento) / TICKS_POR_ANO : a.idade + tick / TICKS_POR_ANO;
}

export type TipoObjeto = "arvore" | "frutifera" | "coqueiro" | "arbusto" | "pico" | "rocha" | "naufragio";

/** Elementos fixos do mapa (decoração e recursos). */
export interface Objeto {
  tipo: TipoObjeto;
  x: number;
  y: number;
  escala: number;
  rot: number;
}

export type TipoSitio = "naufragio" | "praia" | "fonte" | "coqueiral" | "mata" | "pedra";

export interface Sitio {
  id: number;
  tipo: TipoSitio;
  x: number;
  y: number;
}

export type TipoConstrucao = "abrigo" | "fogueira" | "cerca" | "roca" | "tumulo";

export interface Construcao {
  id: number;
  tipo: TipoConstrucao;
  x: number;
  y: number;
  desde: number; // tick em que ficou pronta
  ate?: number; // tick em que foi destruída
  grupo?: number;
  dono?: number;
  rot?: number;
  /** Roças: [tick plantado, tick colhido ou -1, índice da cultura em ORDEM_CULTURAS]. */
  ciclos?: [number, number, number][];
}

export interface Grupo {
  id: number;
  nome: string;
  cor: string;
  sitio: number;
  x: number;
  y: number;
  desde: number;
  ate?: number;
}

export type TipoEvento =
  | "inicio"
  | "primeiro_peixe"
  | "primeira_fogueira"
  | "primeiro_abrigo"
  | "primeira_colheita"
  | "grupo_formado"
  | "grupo_desfeito"
  | "primeiro_roubo"
  | "roubo"
  | "cerca"
  | "primeira_partilha"
  | "primeira_doenca"
  | "surto"
  | "primeira_cura"
  | "morte"
  | "migracao_lider"
  | "tempestade"
  | "seca"
  | "fim_seca"
  | "primeiro_casal"
  | "primeira_gravidez"
  | "primeiro_nascimento"
  | "nascimento"
  | "aniversario"
  | "fim";

export interface Evento {
  id: string;
  tick: number;
  tipo: TipoEvento;
  agentes: number[];
  x: number;
  y: number;
  importancia: number; // 0..10, usado pelo "diretor" e pela narração
  dados?: Record<string, number | string>;
}

export interface EstatDia {
  dia: number;
  vivos: number;
  fomeMedia: number;
  sedeMedia: number;
  comidaTotal: number;
  doentes: number;
  roubos: number;
  partilhas: number;
  mortes: number;
  seguranca: number; // 0..100
  grupos: number;
  abrigos: number;
  nascimentos: number;
  mortesTotal: number;
  nascimentosTotal: number;
  rocas: number;
}

export interface ResultadoRun {
  seed: number;
  sobreviventes: number;
  mortes: number;
  roubos: number;
  partilhas: number;
  grupos: number;
  abrigos: number;
  diaPrimeiraMorte: number | null;
  maiorGrupo: string | null;
  nascimentos: number;
  /** Todos os vivos no fim, incluindo quem nasceu na ilha. */
  populacao: number;
}

export interface Replay {
  versao: 3;
  cenario: Cenario;
  seed: number;
  ticksPorDia: number;
  totalTicks: number;
  mapa: { tamanho: number; tiles: number[] };
  objetos: Objeto[];
  sitios: Sitio[];
  construcoes: Construcao[];
  grupos: Grupo[];
  /** Por dia (índice = dia - 1): grupo de cada agente (-1 = nenhum). */
  gruposPorDia: number[][];
  /** Por dia: líder de cada grupo { idGrupo: idAgente }. */
  lideresPorDia: Record<number, number>[];
  agentes: AgenteInfo[];
  /** Quadros amostrados: [x, y, estado] para cada agente, em sequência. */
  quadros: number[][];
  /** Tick de cada quadro (crescente). Perto das falas há um quadro por tick; no resto, um a cada poucas horas. */
  quadroTicks: number[];
  baloes: Balao[];
  dias: EstatDia[];
  eventos: Evento[];
  resultado: ResultadoRun;
}

export interface Resumo {
  cenario: Cenario;
  runs: ResultadoRun[];
  media: Omit<ResultadoRun, "seed" | "maiorGrupo" | "diaPrimeiraMorte">;
  /** Média por dia, entre as N execuções, de quantos estão vivos. */
  vivosPorDia?: number[];
  representativa: number;
}

