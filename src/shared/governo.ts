// Tipos do motor da prefeitura: duas cidades gêmeas, iguais em tudo menos no governo.
// Tipos do motor da prefeitura (src/governo/): cenário, cidade, pessoas, meses e resultado.

/** Quem governa a prefeitura num mandato. */
export type Governo = "eneas" | "comum";

/**
 * Causas de internação evitável (grupos da Portaria SAS/MS 221/2008), com o nome para a narração.
 * O índice desta lista é o 5º campo de `CidadeSimulada.internacoes`. As chances por idade ficam em
 * `P.causasEvitaveis` (src/governo/motor.ts).
 */
export const CAUSAS_EVITAVEIS = [
  { id: "pneumonia", nome: "pneumonia" },
  { id: "avc", nome: "AVC (derrame)" },
  { id: "insuficiencia_cardiaca", nome: "insuficiência cardíaca" },
  { id: "angina", nome: "angina (dor no peito)" },
  { id: "dpoc", nome: "doença pulmonar crônica (DPOC)" },
  { id: "diabetes", nome: "diabetes" },
  { id: "pressao_alta", nome: "pressão alta" },
  { id: "anemia", nome: "anemia" },
  { id: "asma", nome: "asma" },
  { id: "infeccao_urinaria", nome: "infecção urinária ou nos rins" },
  { id: "diarreia", nome: "diarreia e gastroenterite" },
  { id: "pele", nome: "infecção de pele (erisipela)" },
  { id: "epilepsia", nome: "epilepsia" },
  { id: "outra", nome: "outra condição da lista do SUS" },
] as const;

export type CausaEvitavel = (typeof CAUSAS_EVITAVEIS)[number]["id"];

export type OcupacaoG =
  | "crianca"
  | "estudante"
  | "aposentado"
  | "servidor" // funcionário da prefeitura (escola, saúde, administração, serviços urbanos)
  | "empregado" // trabalha numa empresa da cidade
  | "dono" // dono de empresa da cidade
  | "fora" // trabalha em Presidente Prudente ou outra cidade
  | "informal" // bico, roça por conta própria, autônomo sem carteira
  | "lar"
  | "desempregado";

export type Setor = "industria" | "comercio" | "servicos" | "transporte" | "alimentacao" | "construcao" | "educacao" | "saude";

export type AreaPrefeitura = "escola" | "saude" | "administracao" | "urbano";

export interface FirmaG {
  id: number;
  nome: string;
  setor: Setor;
  /** dono que mora na cidade (null: dono de fora, o lucro sai da cidade) */
  dono: number | null;
  /** empregos no começo (contando o dono) */
  empregos0: number;
  /** lugar no mapa */
  lugar: number;
  /** dia em que abriu (0 = já existia) */
  abertura: number;
}

export type TipoLugarG =
  | "prefeitura"
  | "camara"
  | "escola"
  | "posto"
  | "hospital"
  | "praca"
  | "igreja"
  | "igreja_ev"
  | "campo"
  | "firma"
  | "roca"
  | "fora";

export interface LugarG {
  id: number;
  tipo: TipoLugarG;
  nome: string;
  /** firma que funciona ali */
  firma?: number;
}

export interface CasaG {
  id: number;
  bairro: "centro" | "vila" | "sitio";
  rua: number;
  aluguel: boolean;
  moradores: number[];
}

export interface PessoaG {
  id: number;
  nome: string;
  sobrenome: string;
  /** idade no dia 1 */
  idade: number;
  sexo: "F" | "M";
  casa: number;
  ocupacao: OcupacaoG;
  /** firma onde trabalha (empregado ou dono) */
  firma: number | null;
  area?: AreaPrefeitura;
  /** salário, aposentadoria ou renda média do bico, em R$ de 2023 por mês */
  renda: number;
  /** vontade e jeito para abrir negócio (0..1) */
  empreendedor: number;
  sociabilidade: number;
  /** quanto a pessoa já desconfia de político, de qualquer lado (0..1) */
  descrenca: number;
  religiao: "catolica" | "evangelica" | "nenhuma";
  papel?: string;
  descricao?: string;
  /** nasceu durante a simulação (dia) */
  nasceu?: number;
}

/** O município-modelo do cenário: empresas, servidores e salários reais, na escala que você escolher. */
export interface MunicipioModelo {
  /** [setor, nome, empregos contando o dono, dono de fora?, salário em SM (opcional, senão o do setor)] */
  firmas: [Setor, string, number, boolean?, number?][];
  /** salário médio de cada setor, em salários mínimos (todos os oito) */
  salarioSetor: Record<Setor, number>;
  servidores: [AreaPrefeitura, number][];
  salarioServidorSM: number;
  /** papel -> nome da empresa (anderson, joana, marcio são donos; carlos é empregado) */
  personagens?: Partial<Record<string, string>>;
  /** empresa da cidade que recebe as transferências da prefeitura (ex.: a Santa Casa) */
  firmaTransferencia?: string;
}

export interface CenarioGoverno {
  id: string;
  experimento: number;
  titulo: string;
  subtitulo: string;
  cidade: string;
  modelo: string;
  populacao: number;
  /** quantos moradores reais cada boneco representa */
  escala: number;
  anos: number;
  /** ano da posse (o calendário dos dias da semana e da eleição) */
  anoPosse: number;
  simulacoes: number;
  /** salário mínimo do ano dos dados (R$) */
  salarioMinimo: number;
  /** pessoas por faixa de 5 anos (0-4, ..., 95+) no município-modelo */
  faixasIdade: number[];
  /** quem governa a cidade A e a B no primeiro mandato */
  governoA: Governo;
  governoB: Governo;
  /** todas as gêmeas (uma por governo) */
  governos?: Governo[];
  /** o município-modelo: empresas, servidores e salários reais, na escala do cenário (obrigatório) */
  municipio: MunicipioModelo;
  parametros?: Record<string, number>;
}

/** Retrato de uma cidade num mês. */
export interface MesCidade {
  mes: number;
  populacao: number;
  /** adultos procurando emprego / força de trabalho */
  desemprego: number;
  desempregados: number;
  empregosFormais: number;
  informais: number;
  /** renda média por pessoa nas casas (R$/mês) */
  rendaPorPessoa: number;
  empresas: number;
  aberturas: number;
  fechamentos: number;
  /** contratos do microcrédito municipal no mês e calotes acumulados */
  creditos: number;
  calotes: number;
  receita: number;
  despesa: number;
  caixa: number;
  divida: number;
  /** gasto com pessoal / receita corrente líquida, nos últimos 12 meses */
  pessoalRcl: number;
  salarioServidor: number;
  salarioAtrasado: boolean;
  /** parte das compras da prefeitura que ficou em empresas da cidade (0..1) */
  comprasLocais: number;
  fundoCredito: number;
  /** equipes de Saúde da Família e cobertura (0..1, já consolidada) */
  equipesSaude: number;
  cobertura: number;
  dividaBanco: number;
  jurosPagos: number;
  obras: number;
  internacoes: number;
  evitaveis: number;
  obitos: number;
  nascimentos: number;
  /** moradores com opinião boa da prefeitura (0..1, só eleitores) */
  aprovacao: number;
  governo: Governo;
  /** crianças de 0-3 anos na creche municipal nova e alunos de 6-10 anos em tempo integral (bonecos) */
  creche?: number;
  integral?: number;
  /** mães que saíram de casa para procurar trabalho (acumulado) */
  maesProcuram?: number;
}

export type TipoEventoG =
  | "posse"
  | "abre_empresa"
  | "fecha_empresa"
  | "contrata"
  | "demite"
  | "credito"
  | "calote"
  | "reajuste"
  | "salario_atrasado"
  | "corte"
  | "fundo_credito"
  | "divida_quitada"
  | "emprestimo_prefeitura"
  | "equipe_saude"
  | "compra_local"
  | "internacao"
  | "obito"
  | "nascimento"
  | "aposentadoria"
  | "eleicao"
  | "creche"
  | "escola_integral"
  | "exonera"
  | "recadastramento"
  | "mae_procura"
  | "fim";

export interface EventoG {
  dia: number;
  tipo: TipoEventoG;
  agentes: number[];
  importancia: number;
  dados?: Record<string, number | string>;
}

export interface ResultadoEleicao {
  dia: number;
  eleitores: number;
  votaram: number;
  prefeito: number;
  oposicao: number;
  brancosNulos: number;
  reeleito: boolean;
  /** quem governa do ano 5 em diante */
  governoDepois: Governo;
}

export interface CidadeSimulada {
  nome: string;
  governoInicial: Governo;
  meses: MesCidade[];
  eventos: EventoG[];
  eleicao: ResultadoEleicao;
  /** quem mudou de ocupação: [dia, pessoa, ocupação nova, firma nova] */
  trocas: [number, number, OcupacaoG, number | null][];
  /** firmas abertas durante a simulação (as do começo estão em ReplayGoverno.firmas) */
  firmasNovas: FirmaG[];
  /** dia em que cada firma fechou (-1: aberta) — índice = id da firma */
  fechou: number[];
  /** óbitos: [dia, pessoa]; nascimentos estão em pessoasNovas */
  obitos: [number, number][];
  pessoasNovas: PessoaG[];
  /** internações: [dia, pessoa, dias internado, evitável 0/1, causa (índice em CAUSAS_EVITAVEIS; -1 se não evitável)] */
  internacoes: [number, number, number, number, number][];
  /** opinião de cada personagem mês a mês (-1..1) */
  opiniao: Record<string, number[]>;
  /** renda da casa de cada personagem mês a mês */
  rendaCasa: Record<string, number[]>;
  resumo: ResumoCidade;
}

export interface ResumoCidade {
  /** médias dos anos 1–4 e 5–8 e o retrato do fim */
  desempregoAno4: number;
  desempregoAno8: number;
  rendaAno4: number;
  rendaAno8: number;
  empresasAno4: number;
  empresasAno8: number;
  aberturas: number;
  fechamentos: number;
  creditos: number;
  calotes: number;
  caixaAno8: number;
  dividaAno8: number;
  salarioServidorAno8: number;
  comprasLocais: number;
  internacoes: number;
  evitaveis: number;
  obitos: number;
  equipesSaudeAno8: number;
  jurosPagos: number;
  aprovacaoEleicao: number;
  votosPrefeito: number;
  reeleito: boolean;
}

export interface ReplayGoverno {
  versao: 1;
  cenario: CenarioGoverno;
  seed: number;
  dias: number;
  pessoas: PessoaG[];
  casas: CasaG[];
  lugares: LugarG[];
  firmas: FirmaG[];
  /** A: a cidade com o governo que você está testando; B: a gêmea de controle */
  A: CidadeSimulada;
  B: CidadeSimulada;
  /** uma cidade por governo (a ordem de `cenario.governos`) */
  cidades?: CidadeSimulada[];
}
