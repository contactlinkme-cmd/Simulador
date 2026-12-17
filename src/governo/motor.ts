// Motor da prefeitura: duas cidades gêmeas, iguais em tudo menos no governo, ano a ano.
//
// Uma cidade por vez. As duas gêmeas usam a mesma sorte "por endereço" (sorte.ts): quem fica doente, quem nasce,
// o choque de vendas de cada loja, o voto de cada eleitor. A única diferença entre elas é a prefeitura.
// Passo: 1 dia (saúde, nascimentos e mortes); a economia e a prefeitura fecham o mês no dia 1.
// Dinheiro em R$ de 2023 (os dados do Siconfi e do Cempre), sem inflação. 1 boneco = 20 moradores.

import {
  CAUSAS_EVITAVEIS,
  CausaEvitavel,
  CenarioGoverno,
  CidadeSimulada,
  EventoG,
  FirmaG,
  Governo,
  MesCidade,
  OcupacaoG,
  PessoaG,
  ResultadoEleicao,
  Setor,
  TipoEventoG,
} from "../shared/governo";
import { CidadeG, aposenta, municipioDe } from "./populacao";
import { C, normal, sorte } from "./sorte";
import { nomesDaGeracao } from "../cidade/nomes";

// ---------- Parâmetros (cada número tem fonte na tabela "Dados reais" do LEIAME, ou está marcado como estimativa) ----------
export const PG = {
  // --- Prefeitura: R$ mi por ano do município real (Siconfi/DCA e RGF); o motor divide pela escala.
  //     Estes ficam em zero de propósito: são dados do SEU município e têm de vir em "parametros" do cenário
  //     (a simulação para com erro se faltar algum). A lista é ORCAMENTO_DO_CENARIO, logo abaixo. ---
  receitaLiquida: 0, // receita bruta - deduções para o Fundeb - outras deduções
  icmsLiquido: 0, // cota-parte do ICMS menos os 20% do Fundeb
  iss: 0,
  iptu: 0,
  /** parte do ICMS repartida pelo valor adicionado da cidade (CF art. 158, par. único, I, após a EC 108/2020) */
  icmsPorValorAdicionado: 0.65,
  /** o índice do ICMS usa o valor adicionado de 2 anos antes */
  defasagemIcmsMeses: 24,
  vencimentosPorServidor: 0,
  patronal: 0,
  auxilioAlimentacao: 0,
  aposentadoriasRpps: 0,
  compras: 0,
  /** as três partes das compras que viram lotes disputados (consumo, serviços PJ, obras e instalações) */
  comprasConsumo: 0,
  comprasServicos: 0,
  comprasObrasLote: 0,
  obras: 0,
  transferencias: 0,
  outrasDespesas: 0,
  servicoDivida: 0,
  divida: 0,
  caixa: 0,
  /** dívida com bancos (0 se o município não tem): juros ao ano e amortização de saldo/prazo por mês */
  dividaBanco: 0,
  jurosDividaBanco: 0.117,
  prazoDividaBancoMeses: 96,
  /** empréstimo novo por ano da prefeitura comum, gasto em obra (média real dos últimos anos), até o alerta da LRF */
  emprestimoAnual: 0,
  limiteDividaRcl: 1.08,
  /** regra de caixa: meses de despesa guardados; quanto o caixa pode ficar negativo (fornecedor esperando), em meses de receita */
  reservaMeses: 1,
  pisoCaixaMeses: 0,
  cortaComprasEneas: 0.5,
  cortaComprasComum: 0.8,
  /** limite prudencial de pessoal: 95% de 54% da RCL (LRF, arts. 20 e 22) */
  limitePrudencial: 0.513,
  /** compras que uma empresa da cidade consegue fornecer (estimativa: merenda, combustível, material, serviços simples) */
  compraLocalPossivel: { consumo: 0.7, servicos: 0.3, obras: 0.6 },
  /** preço da empresa local ÷ melhor preço de fora: log-normal (estimativa: média +5%, desvio 8%) */
  precoLocalMedia: 0.05,
  precoLocalDesvio: 0.08,
  /** margem de preferência para micro e pequena empresa local (LC 123/2006, art. 48, § 3º) */
  margemLocal: 0.1,
  lotesPorMes: 24,

  // --- Regras do prefeito-IA (trave as suas antes de rodar: mudar depois de ver o resultado é trapaça) ---
  /** corte em administração e eventos: 25% da parte não salarial de administração (8,89) e cultura/desporto (3,03) */
  corteAdmEventos: 1.58,
  reajusteMaxAno: 0.08,
  fundoInicial: 0.02, // fração da receita anual, no 1º ano
  fundoReforco: 0.01, // fração da receita, quando o desemprego passa do começo + 1,5 ponto
  dividaExtra: 1, // paga a mais, por ano, o mesmo que o cronograma (o dobro do ritmo)
  /** 1 equipe nova de Saúde da Família por ano até cobrir a cidade toda; custo líquido para a prefeitura (R$/mês) */
  expandeSaude: 1,
  custoEquipeMes: 9700,

  // --- Programas municipais que um prefeito-IA pode abrir (creche integral, escola em tempo integral, recadastro do IPTU) ---
  /** Fundeb: valor por aluno no ano (anos iniciais urbano, fator 1; ordem de grandeza de 2025) */
  vaaf: 7216,
  /** fatores de ponderação do Fundeb 2025 (FNDE): creche pública integral 1,55; fundamental integral 1,50 (contra 1,00) */
  fatorCreche: 1.55,
  fatorIntegralExtra: 0.5,
  /** custo de uma vaga de creche integral (R$/mês; GZH/Atricon: R$ 1,2 a 1,3 mil) */
  custoCrecheMes: 1250,
  /** crianças por funcionário na creche (CNE: 6 a 8 bebês por adulto até 2 anos, 15 aos 3; mais apoio) */
  criancasPorServidorCreche: 6,
  /** crianças de 0-3 anos que já vão à creche (PNAD 2023, Brasil: ~37%) */
  crecheBase: 0.37,
  /** alunos por professor a mais no tempo integral (uma turma no contraturno, mais apoio; estimativa) */
  alunosPorProfessorIntegral: 20,
  /** piso salarial do magistério 2025, 40 horas (MEC) */
  pisoMagisterio: 4867.77,
  /** refeições e material a mais por aluno integral (R$/mês; estimativa: 2 refeições a mais) */
  extraIntegralMes: 70,
  /** chance mensal de a mãe em casa sair para procurar trabalho quando o filho ganha vaga (calibrado: creche +10 pontos
   * no emprego das mães, Barros et al. 2011 e Attanasio et al. 2022, Rio de Janeiro; escola integral: metade, Chile) */
  maeProcuraCreche: 0.012,
  maeProcuraIntegral: 0.006,
  /** cargos só comissionados: 9,9% dos servidores municipais (IBGE, MUNIC 2025) */
  parteComissionados: 0.099,
  /** recadastramento imobiliário: IPTU a mais a partir do 2º ano (estimativa: 20%, o piso da faixa de 20-40%) */
  ganhoRecadastro: 0.2,

  // --- Crédito ---
  jurosFundoPJ: 0.0035, // Banco do Povo Paulista, pessoa jurídica (ao mês)
  jurosFundoPF: 0.01, // Banco do Povo Paulista, pessoa física
  tetoCredito: 21000, // Banco do Povo Paulista
  jurosBanco: 0.03, // BCB, juros para microempresa (série 26428): ~43% ao ano em 2023
  prazoMeses: 24,
  capitalAbertura: 8000, // estimativa: estoque e reforma para um negócio pequeno

  // --- Empresas ---
  /** parte do faturamento que vira valor adicionado (estimativa por setor: PAC, PIA e PAS do IBGE) */
  margem: { industria: 0.3, comercio: 0.28, servicos: 0.55, transporte: 0.45, alimentacao: 0.45, construcao: 0.45, educacao: 0.65, saude: 0.6 } as Record<Setor, number>,
  /** salários na divisão do valor adicionado (estimativa) */
  parteSalarios: 0.65,
  custoMensalSalario: 1.111, // 13º e 1/3 de férias distribuídos no mês
  retiradaDono: 0.85,
  /** choque de vendas de cada empresa: AR(1) mensal (calibrado para o fechamento de empresas do IBGE) */
  choquePersistencia: 0.9,
  choqueDesvio: 0.2,
  /** chance mensal de um morador com perfil abrir negócio (calibrado para a taxa de entrada do IBGE, 17,8%/ano) */
  chanceAbrir: 0.5,
  /** o dono desiste quando a retirada média de 6 meses fica abaixo disto (em salários mínimos; estimativa) */
  desisteAbaixo: 0.8,

  // --- Famílias ---
  consumo: 0.9, // POF: as famílias gastam ~90% da renda
  /** parte do consumo gasta dentro da cidade (estimativa; sem dado municipal; testada no teste de sensibilidade) */
  gastoLocal: 0.5,
  gastoSetor: { comercio: 0.68, alimentacao: 0.07, servicos: 0.12, saude: 0.05, educacao: 0.04, transporte: 0.04, industria: 0, construcao: 0 } as Record<Setor, number>,
  /** parte do gasto local que vai para o trabalho informal (estimativa) */
  gastoInformal: 0.12,
  bolsaLimite: 218,
  bolsaBase: 600,
  bolsaCrianca: 150,
  seguroMeses: 4,
  seguroTeto: 2230.97,

  // --- Emprego ---
  perdeFora: 0.01, // chance mensal de perder o emprego em outra cidade
  achaFora: 0.025,
  viraInformal: 0.08,
  /** chance mensal de quem vive de bico ficar sem nada e voltar a procurar emprego (calibrado: desocupação de 5,4%) */
  perdeInformal: 0.006,
  /** poupança inicial de cada casa, em meses de renda (estimativa) */
  poupancaMeses: 3,
  desocupacaoInicial: 0.054,

  // --- Saúde (SIH/SUS e Fiocruz/Proadess) ---
  /** internações por pessoa por ano, por idade (estimativa do perfil do SIH; média ~5,7%) */
  internacao: [
    [1, 0.2],
    [5, 0.05],
    [15, 0.025],
    [45, 0.04],
    [60, 0.05],
    [70, 0.09],
    [80, 0.14],
    [200, 0.22],
  ] as [number, number][],
  /** parte evitável pela atenção básica (ICSAP: 9,2 por mil em 2024 ÷ ~57 por mil = 16%) */
  evitavel: 0.16,
  /**
   * causa de cada internação evitável, por idade: peso (% das ICSAP) de cada grupo da Portaria 221/2008;
   * o que falta para 100% vira "outra". 60+: Knabben et al. 2022 (Brasil, 2018, idosos, peso de cada causa;
   * "outras ICSAP" 11,1% + 2,9% de uma linha sem nome no PDF). Menos de 60: Fiocruz/PROADESS, boletim nº 9
   * (Brasil, 2020, diagnósticos mais frequentes de cada faixa; diarreia = A09 + A04.9; urinária = N39 + O23 + N11).
   */
  causasEvitaveis: [
    [5, { diarreia: 15.0, infeccao_urinaria: 7.8, asma: 6.1, pneumonia: 5.2 }],
    [15, { diarreia: 15.7, asma: 10.2, infeccao_urinaria: 7.8, epilepsia: 5.1, pneumonia: 3.8 }],
    [30, { infeccao_urinaria: 24.1, diarreia: 5.0 }],
    [60, { insuficiencia_cardiaca: 8.3, infeccao_urinaria: 8.1, avc: 7.8, angina: 4.9, pele: 3.7 }],
    [200, { pneumonia: 25.09, avc: 14.68, insuficiencia_cardiaca: 14.13, angina: 9.15, dpoc: 7.6, diabetes: 6.78, pressao_alta: 4.15, anemia: 3.25, asma: 0.96 }],
  ] as [number, Partial<Record<CausaEvitavel, number>>][],
  /** redução das internações evitáveis com cobertura total da Saúde da Família (Macinko et al., 2010) */
  efeitoSaudeFamilia: 0.13,
  equipesSaudeFamilia: 7, // 6 ESF + 2 EAP (meia equipe cada), CNES
  pessoasPorEquipe: 3450,
  /** mortes por doença do coração e AVC com cobertura consolidada: RR ~0,8 (Rasella et al., BMJ 2014) */
  efeitoMorteSaude: 0.2,
  parteCirculatoria: 0.27,
  mesesConsolidar: 48,
  diasInternado: 5,
  /** ajuste para a taxa total bater ~57 internações por mil por ano (SIH/SUS), já contando os partos */
  ajusteInternacao: 0.8,
  /** mortalidade anual: Gompertz-Makeham ajustado à tábua do IBGE (q0 ~ 1,1%, q80 ~ 6%) */
  morteA: 0.000035,
  morteB: 0.093,
  morteC: 0.0004,
  /** fecundidade por idade da mãe (15-19 ... 45-49), taxa total ~1,5 (IBGE, SP) */
  fecundidade: [0.038, 0.064, 0.072, 0.068, 0.043, 0.013, 0.001],

  // --- Eleição ---
  abstencao: 0.2171, // TSE, 1º turno de 2024
  brancosNulos: 0.07, // estimativa (a conferir no TSE)
  /** voto: P(prefeito) = logística(base + peso × opinião + qualidade do adversário) */
  votoBase: 0.12,
  votoPeso: 3,
  adversarioDesvio: 0.25,
  memoria: 0.93,
  conversa: 0.15,
};
export type ParamG = typeof PG;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const logistica = (x: number) => 1 / (1 + Math.exp(-x));

interface EstadoFirma {
  ativa: boolean;
  caixa: number;
  peso: number;
  z: number;
  fora: number; // vendas para fora da cidade, por mês
  porEmpregado: number; // faturamento por empregado no começo
  vendas: number[]; // últimos meses
  lucros: number[];
  emprestimo: number;
  parcela: number;
  mesesFim: number;
  origem: "banco" | "fundo" | "";
  ganhouCompra: number;
  retiradas: number[];
}

/** O que cada prefeito-IA faz. Escreva um conjunto de alavancas por governo que o seu cenário usar. */
export interface PoliticaG {
  /** corte em administração e eventos, em múltiplos de P.corteAdmEventos */
  corteAdm: number;
  reajuste: boolean;
  fundo: boolean;
  dividaExtra: boolean;
  semEmprestimo: boolean;
  saude: boolean;
  margemLocal: boolean;
  coletaPropria: boolean;
  protegeCompras: boolean;
  /** cobertura-alvo da creche de 0-3 anos (0: não mexe) */
  creche: number;
  /** parte dos alunos de 6-10 anos em tempo integral (0: não mexe) */
  integral: number;
  /** parte dos comissionados exonerados no 1º mês */
  exoneraComissionados: number;
  /** não repõe quem sai da administração */
  naoRepoeAdm: boolean;
  recadastraIptu: boolean;
}
const NADA: PoliticaG = { corteAdm: 0, reajuste: false, fundo: false, dividaExtra: false, semEmprestimo: false, saude: false, margemLocal: false, coletaPropria: false, protegeCompras: false, creche: 0, integral: 0, exoneraComissionados: 0, naoRepoeAdm: false, recadastraIptu: false };
export const POLITICAS: Record<Governo, PoliticaG> = {
  comum: NADA,
  eneas: { ...NADA, corteAdm: 1, reajuste: true, fundo: true, dividaExtra: true, semEmprestimo: true, saude: true, margemLocal: true, coletaPropria: true, protegeCompras: true },
};

/** Servidores só comissionados no começo (os mesmos em todas as gêmeas): os da administração, pela ordem da sorte. */
export function comissionados(base: CidadeG, parte = PG.parteComissionados): number[] {
  const serv = base.pessoas.filter((p) => p.ocupacao === "servidor");
  const n = Math.round(serv.length * parte);
  return serv
    .filter((p) => p.area === "administracao")
    .sort((a, b) => sorte(0, C.comissionado, a.id, 0) - sorte(0, C.comissionado, b.id, 0))
    .slice(0, n)
    .map((p) => p.id);
}

export interface OpcoesCidade {
  nome: string;
  governo: Governo;
  seed: number;
}

/**
 * Os números da prefeitura do seu município (R$ mi por ano, Siconfi/DCA e RGF do ano dos dados). Não há padrão:
 * o cenário tem de trazer todos em `"parametros"`, senão a simulação para. Veja `cenarios/LEIAME.md`.
 */
export const ORCAMENTO_DO_CENARIO = [
  "receitaLiquida", "icmsLiquido", "iss", "iptu", "vencimentosPorServidor", "patronal", "auxilioAlimentacao",
  "aposentadoriasRpps", "compras", "comprasConsumo", "comprasServicos", "comprasObrasLote", "obras",
  "transferencias", "outrasDespesas", "servicoDivida", "divida", "caixa",
] as const;

export function simularUmaCidade(base: CidadeG, cen: CenarioGoverno, op: OpcoesCidade): CidadeSimulada {
  const dados = (cen.parametros ?? {}) as Record<string, number>;
  const semDado = ORCAMENTO_DO_CENARIO.filter((k) => typeof dados[k] !== "number");
  if (semDado.length)
    throw new Error(
      `O cenário precisa dos números da prefeitura em "parametros" (R$ mi por ano, do Siconfi do seu município): ` +
        `faltam ${semDado.join(", ")}. Veja cenarios/LEIAME.md.`,
    );
  const P: ParamG = { ...PG, ...((cen.parametros ?? {}) as Partial<ParamG>) };
  const { seed } = op;
  const E = cen.escala;
  const M = municipioDe(cen);
  const salarioFirma = (f: number) => (f < M.firmas.length ? M.firmas[f][4] : undefined) ?? M.salarioSetor[firmas[f].setor];
  const SM = cen.salarioMinimo;
  const anual = (v: number) => (v * 1e6) / E; // R$ mi da cidade real -> R$ por ano na amostra
  const D = Math.round(cen.anos * 365.25);
  const inicio = Date.UTC(cen.anoPosse, 0, 1);
  const dataDo = (d: number) => new Date(inicio + d * 86400000);
  // eleição: 1º domingo de outubro do ano 4
  let diaEleicao = 0;
  for (let d = 0; d < D; d++) {
    const dt = dataDo(d);
    if (dt.getUTCFullYear() === cen.anoPosse + 3 && dt.getUTCMonth() === 9 && dt.getUTCDay() === 0) {
      diaEleicao = d;
      break;
    }
  }

  // ---------- Pessoas (cópias: cada cidade vive a sua) ----------
  const pessoas: PessoaG[] = base.pessoas.map((p) => ({ ...p }));
  const contatos = base.contatos.map((c) => [...c]);
  const casaDe: number[] = pessoas.map((p) => p.casa);
  const moradores: number[][] = base.casas.map((k) => [...k.moradores]);
  const vivo: boolean[] = pessoas.map(() => true);
  const idade0: number[] = pessoas.map((p) => p.idade + (p.id % 12) / 12);
  const nascDia: number[] = pessoas.map(() => 0);
  const idadeEm = (i: number, d: number) => idade0[i] + (d - nascDia[i]) / 365.25;
  const ocup: OcupacaoG[] = pessoas.map((p) => p.ocupacao);
  const firmaDe: (number | null)[] = pessoas.map((p) => p.firma);
  const renda: number[] = pessoas.map((p) => p.renda);
  const seguro: number[] = pessoas.map(() => 0);
  const seguroValor: number[] = pessoas.map(() => 0);
  const opiniao: number[] = pessoas.map(() => 0);
  const sinal: number[] = pessoas.map(() => 0);
  const internadoAte: number[] = pessoas.map(() => -1);
  const poupanca: number[] = base.casas.map((k) => 1500 * k.moradores.length);
  const rendaCasaHist: number[][] = base.casas.map(() => []);
  const trocas: CidadeSimulada["trocas"] = [];
  const eventos: EventoG[] = [];
  const obitos: [number, number][] = [];
  const internacoes: [number, number, number, number, number][] = [];
  const pessoasNovas: PessoaG[] = [];
  const ev = (dia: number, tipo: TipoEventoG, agentes: number[], importancia: number, dados?: EventoG["dados"]) => eventos.push({ dia, tipo, agentes, importancia, dados });
  const mudar = (dia: number, i: number, o: OcupacaoG, f: number | null) => {
    ocup[i] = o;
    firmaDe[i] = f;
    trocas.push([dia, i, o, f]);
  };
  const papelDe = (i: number) => pessoas[i].papel;
  const imp = (i: number, n: number) => (papelDe(i) ? Math.max(n, 7) : n);

  // ---------- Empresas ----------
  const firmas: FirmaG[] = base.firmas.map((f) => ({ ...f }));
  const fechou: number[] = firmas.map(() => -1);
  const firmasNovas: FirmaG[] = [];
  const FORA_COLETA = firmas.findIndex((f) => f.nome.startsWith("Coleta"));
  const empregadosDe = (f: number) => {
    const r: number[] = [];
    for (let i = 0; i < pessoas.length; i++) if (vivo[i] && firmaDe[i] === f && ocup[i] === "empregado") r.push(i);
    return r;
  };
  const folha = (f: number) => empregadosDe(f).reduce((s, i) => s + renda[i], 0) * P.custoMensalSalario;
  const ef: EstadoFirma[] = firmas.map((f) => {
    const w = folha(f.id);
    // o Cempre conta o dono entre os ocupados, mas o salário dele não está na folha: o trabalho dele também gera valor
    const wDono = f.dono !== null ? salarioFirma(f.id) * SM * P.custoMensalSalario : 0;
    const va = (w + wDono) / P.parteSalarios;
    const fat = va / P.margem[f.setor];
    return { ativa: true, caixa: 2 * w, peso: f.empregos0, z: 0, fora: 0, porEmpregado: fat / f.empregos0, vendas: [fat, fat, fat], lucros: [va - w], emprestimo: 0, parcela: 0, mesesFim: 0, origem: "", ganhouCompra: 0, retiradas: [] };
  });

  // ---------- Prefeitura ----------
  let governo: Governo = op.governo;
  let caixa = anual(P.caixa);
  let divida = anual(P.divida);
  let dividaBanco = anual(P.dividaBanco);
  let jurosTot = 0;
  // equipes de Saúde da Família: [quantas, mês em que começaram] (as do começo já estão consolidadas)
  const equipes: [number, number][] = [[P.equipesSaudeFamilia, -999]];
  let fundo = 0;
  let calotes = 0;
  let salarioAtrasado = 0; // R$ devidos aos servidores
  const receitas12: number[] = [];
  const pessoal12: number[] = [];
  const vaHist: number[] = [];
  const servHist: number[] = [];
  let reajusteAcum = 1;
  let comprasLocaisAno = 0, comprasAno = 0;
  let comprasLocaisTotal = 0, comprasTotal = 0;
  const servidores = () => {
    const r: number[] = [];
    for (let i = 0; i < pessoas.length; i++) if (vivo[i] && ocup[i] === "servidor") r.push(i);
    return r;
  };
  const vagasServidor: { area: string; desde: number; prog?: "creche" | "integral" }[] = [];
  // programas: equipe contratada, alunos atendidos por mês, mães que foram procurar trabalho
  const equipeProg = { creche: 0, integral: 0 };
  const crecheHist: number[] = [];
  const integralHist: number[] = [];
  let custoProgMes = 0, comprasProg = 0, maesProcuram = 0;
  const comiss = new Set(comissionados(base));
  let coletaPropria = false;

  // ---------- Saúde ----------
  const taxaInternacao = (idade: number, sexo: "F" | "M") => {
    for (const [ate, t] of P.internacao) if (idade < ate) return t * P.ajusteInternacao * (sexo === "M" && idade >= 15 && idade < 45 ? 0.85 : 1);
    return 0.2;
  };
  /** índice em CAUSAS_EVITAVEIS para uma internação evitável (u: sorteio em [0, 1)) */
  const causaEvitavel = (idade: number, u: number): number => {
    const tab = (P.causasEvitaveis.find(([ate]) => idade < ate) ?? P.causasEvitaveis[P.causasEvitaveis.length - 1])[1];
    let acc = 0;
    for (const [k, w] of Object.entries(tab)) {
      acc += (w ?? 0) / 100;
      if (u < acc) return CAUSAS_EVITAVEIS.findIndex((c) => c.id === k);
    }
    return CAUSAS_EVITAVEIS.length - 1; // "outra"
  };
  const cobertura = (pop: number, mes: number) => {
    const n = equipes.reduce((s, [q, desde]) => s + q * clamp((mes - desde) / P.mesesConsolidar, 0, 1), 0);
    return Math.min(1, (n * P.pessoasPorEquipe) / (pop * E));
  };
  const cob0 = cobertura(pessoas.length, 0);
  const nEquipes = () => equipes.reduce((s, [q]) => s + q, 0);
  const morte = (idade: number, sexo: "F" | "M") => {
    if (idade < 1) return 0.011;
    const jovemHomem = sexo === "M" && idade >= 15 && idade < 40 ? 2.2 : 1;
    return Math.min(0.6, P.morteC * jovemHomem + P.morteA * Math.exp(P.morteB * idade));
  };

  // ---------- Calibração do começo: vendas para fora = faturamento - o que a cidade compra ----------
  const rendaCasa = (k: number, mes: number) => {
    let r = 0, criancas = 0;
    for (const i of moradores[k]) {
      if (!vivo[i]) continue;
      r += rendaPessoa(i, mes);
      if (idadeEm(i, mes * 30.44) < 7) criancas++;
    }
    const n = moradores[k].filter((i) => vivo[i]).length || 1;
    if (r / n < P.bolsaLimite) r += P.bolsaBase + P.bolsaCrianca * criancas;
    return r;
  };
  const lucroDono: number[] = pessoas.map(() => 0);
  const rendaInformal = { porPessoa: SM * 1.1 };
  function rendaPessoa(i: number, _mes: number): number {
    switch (ocup[i]) {
      case "servidor":
        return renda[i] + P.auxilioAlimentacao;
      case "empregado":
      case "fora":
      case "aposentado":
        return renda[i];
      case "dono":
        return lucroDono[i];
      case "informal":
        return rendaInformal.porPessoa * (renda[i] / (SM * 1.1));
      case "desempregado":
        return seguro[i] > 0 ? seguroValor[i] : 0;
      default:
        return 0;
    }
  }
  for (let f = 0; f < firmas.length; f++) {
    const dono = firmas[f].dono;
    if (dono !== null) lucroDono[dono] = Math.max(SM, ef[f].lucros[0] * P.retiradaDono);
  }
  const rendaTotal0 = base.casas.reduce((s, _k, k) => s + rendaCasa(k, 0), 0);
  for (let k = 0; k < poupanca.length; k++) poupanca[k] = P.poupancaMeses * rendaCasa(k, 0);
  const gastoLocal0 = rendaTotal0 * P.consumo * P.gastoLocal;
  const informais0 = ocup.filter((o) => o === "informal").length;
  const poolInformal0 = informais0 * SM * 1.1;
  // o informal vive em parte do gasto local e em parte do que vende para fora (roça, serviço em outra cidade)
  const localInformal0 = Math.min(poolInformal0, gastoLocal0 * P.gastoInformal);
  const fatorInformal = localInformal0 / (gastoLocal0 * P.gastoInformal);
  const foraInformal = poolInformal0 - localInformal0;
  // compras locais esperadas no regime comum, por setor
  const comprasMes = (v: number) => anual(v) / 12;
  const pLocalComum = 0.5 * (1 + erf((0 - P.precoLocalMedia) / (P.precoLocalDesvio * Math.SQRT2)));
  const compraLocal0: Record<Setor, number> = { comercio: 0, servicos: 0, construcao: 0, industria: 0, transporte: 0, alimentacao: 0, educacao: 0, saude: 0 };
  compraLocal0.comercio = comprasMes(P.comprasConsumo) * P.compraLocalPossivel.consumo * pLocalComum;
  compraLocal0.servicos = comprasMes(P.comprasServicos) * P.compraLocalPossivel.servicos * pLocalComum;
  compraLocal0.construcao = comprasMes(P.comprasObrasLote) * P.compraLocalPossivel.obras * pLocalComum;
  // a entidade que recebe as transferências da prefeitura (a Santa Casa) vive em parte delas
  const FIRMA_TRANSF = M.firmaTransferencia ? firmas.findIndex((f) => f.nome === M.firmaTransferencia) : -1;
  const transfMes = anual(P.transferencias) / 12;
  const setores = Object.keys(P.gastoSetor) as Setor[];
  for (const s of setores) {
    const fs = firmas.filter((f) => f.setor === s && f.id !== FORA_COLETA);
    const pesoS = fs.reduce((a, f) => a + ef[f.id].peso, 0);
    const demandaLocal = gastoLocal0 * (1 - P.gastoInformal) * P.gastoSetor[s] + compraLocal0[s];
    for (const f of fs) {
      const parte = (demandaLocal * ef[f.id].peso) / pesoS;
      ef[f.id].fora = Math.max(0, ef[f.id].vendas[0] - parte - (f.id === FIRMA_TRANSF ? transfMes : 0));
    }
  }
  // a coleta contratada vive só do contrato da prefeitura
  const contratoColeta = FORA_COLETA >= 0 ? ef[FORA_COLETA].vendas[0] : 0;
  if (FORA_COLETA >= 0) ef[FORA_COLETA].fora = 0;
  const va0 = ef.reduce((s, e, f) => s + e.vendas[0] * P.margem[firmas[f].setor], 0);
  const setoresIss: Setor[] = ["servicos", "transporte", "construcao", "educacao", "saude"];
  const serv0 = ef.reduce((s, e, f) => s + (setoresIss.includes(firmas[f].setor) ? e.vendas[0] : 0), 0);
  const desemp0 = P.desocupacaoInicial;

  // ---------- Séries ----------
  const meses: MesCidade[] = [];
  const opiniaoPapel: Record<string, number[]> = {};
  const rendaPapel: Record<string, number[]> = {};
  for (const p of pessoas) if (p.papel) (opiniaoPapel[p.papel] = []), (rendaPapel[p.papel] = []);
  let aberturasMes = 0, fechamentosMes = 0, creditosMes = 0, internMes = 0, evitMes = 0, obitosMes = 0, nascMes = 0;
  let aberturasTot = 0, fechamentosTot = 0, creditosTot = 0, internTot = 0, evitTot = 0, obitosTot = 0;
  const urna: { r: ResultadoEleicao | null } = { r: null };
  ev(0, "posse", [], 9, { governo });

  // ---------- Funções do mês ----------
  const fecharFirma = (dia: number, f: number, motivo: string) => {
    const e = ef[f];
    e.ativa = false;
    fechou[f] = dia;
    fechamentosMes++;
    fechamentosTot++;
    if (e.emprestimo > 1) {
      if (e.origem === "fundo") calotes += e.emprestimo;
      ev(dia, "calote", firmas[f].dono !== null ? [firmas[f].dono!] : [], 6, { firma: firmas[f].nome, valor: Math.round(e.emprestimo), origem: e.origem });
      e.emprestimo = 0;
    }
    const gente = empregadosDe(f);
    for (const i of gente) demitir(dia, i);
    const dono = firmas[f].dono;
    if (dono !== null && vivo[dono] && ocup[dono] === "dono") {
      mudar(dia, dono, "desempregado", null);
      lucroDono[dono] = 0;
      sinal[dono] -= 0.4;
    }
    ev(dia, "fecha_empresa", dono !== null ? [dono] : [], dono !== null && papelDe(dono) ? 9 : 6, { firma: firmas[f].nome, motivo, empregos: gente.length });
  };
  const demitir = (dia: number, i: number) => {
    const f = firmaDe[i];
    seguro[i] = P.seguroMeses;
    seguroValor[i] = Math.min(P.seguroTeto, Math.max(SM, 0.8 * renda[i]));
    mudar(dia, i, "desempregado", null);
    sinal[i] -= 0.3;
    if (papelDe(i)) ev(dia, "demite", [i], 8, { firma: f !== null ? firmas[f].nome : "" });
  };
  const contratar = (dia: number, mes: number, f: number | null, area: string | null, salario?: number): number | null => {
    // quem procura: desempregados primeiro, depois informais e quem está em casa (ordem sorteada por pessoa e mês)
    const cand: [number, number][] = [];
    for (let i = 0; i < pessoas.length; i++) {
      if (!vivo[i]) continue;
      const id = idadeEm(i, dia);
      if (id < 18 || id >= 64) continue;
      const o = ocup[i];
      const prio = o === "desempregado" ? 0 : o === "informal" ? 1 : o === "lar" && id < 50 ? 2 : -1;
      if (prio < 0) continue;
      if (prio === 1 && sorte(seed, C.contratar, i, mes) > 0.5) continue;
      if (prio === 2 && sorte(seed, C.contratar, i, mes) > 0.1) continue;
      cand.push([i, prio + sorte(seed, C.ordemFila, i, mes)]);
    }
    if (!cand.length) return null;
    cand.sort((a, b) => a[1] - b[1]);
    const i = cand[0][0];
    const fator = Math.exp(0.15 * normal(seed, C.salarioNovo, i, mes));
    if (f !== null) {
      renda[i] = Math.max(SM, Math.round(salarioFirma(f) * SM * fator));
      mudar(dia, i, "empregado", f);
    } else {
      renda[i] = salario ? Math.round(salario * reajusteAcum) : Math.max(SM, Math.round(P.vencimentosPorServidor * reajusteAcum * fator * (area === "urbano" ? 0.6 : 1)));
      mudar(dia, i, "servidor", null);
      pessoas[i].area = (area ?? "administracao") as PessoaG["area"];
    }
    seguro[i] = 0;
    sinal[i] += 0.15;
    if (papelDe(i)) ev(dia, "contrata", [i], 8, { onde: f !== null ? firmas[f].nome : "Prefeitura" });
    return i;
  };
  const emprestar = (dia: number, f: number, valor: number, origem: "banco" | "fundo") => {
    const e = ef[f];
    const juros = origem === "fundo" ? P.jurosFundoPJ : P.jurosBanco;
    const n = P.prazoMeses;
    const pmt = (valor * juros) / (1 - Math.pow(1 + juros, -n));
    e.emprestimo += valor;
    e.parcela += pmt;
    e.caixa += valor;
    e.origem = origem;
    if (origem === "fundo") {
      fundo -= valor;
      creditosMes++;
      creditosTot++;
      const dono = firmas[f].dono;
      if (dono !== null) sinal[dono] += 0.2;
    }
    ev(dia, "credito", firmas[f].dono !== null ? [firmas[f].dono!] : [], firmas[f].dono !== null && papelDe(firmas[f].dono!) ? 8 : 4, { firma: firmas[f].nome, valor: Math.round(valor), origem });
  };

  // ---------- programas do prefeito-IA ----------
  let crecheAberta = false, integralAberta = false;
  const programas = (dia: number, mes: number, pol: PoliticaG) => {
    // exonera parte dos comissionados no 1º mês (comissionado não tem seguro-desemprego)
    if (mes === 0 && pol.exoneraComissionados > 0) {
      const lista = [...comiss].filter((i) => vivo[i] && ocup[i] === "servidor").sort((a, b) => sorte(0, C.comissionado, a, 1) - sorte(0, C.comissionado, b, 1));
      const sai = lista.slice(0, Math.round(lista.length * pol.exoneraComissionados));
      for (const i of sai) {
        seguro[i] = 0;
        mudar(dia, i, "desempregado", null);
        sinal[i] -= 0.3;
      }
      ev(dia, "exonera", sai.filter((i) => papelDe(i)), 8, { quantos: sai.length, comissionados: lista.length });
    }
    if (pol.recadastraIptu && (mes === 0 || mes === 12)) ev(dia, "recadastramento", [], 7, mes === 0 ? { inicio: 1 } : { ganho: Math.round((anual(P.iptu) / 12) * P.ganhoRecadastro * 12) });
    comprasProg = 0;
    custoProgMes = 0;
    let nCreche = 0, nIntegral = 0;
    if (pol.creche > 0 || pol.integral > 0) {
      const bebes: number[] = [], alunos: number[] = [];
      for (let i = 0; i < pessoas.length; i++) {
        if (!vivo[i]) continue;
        const id = idadeEm(i, dia);
        if (id < 4) bebes.push(i);
        else if (id >= 6 && id < 11) alunos.push(i);
      }
      const precisaC = pol.creche > 0 ? Math.ceil((bebes.length * (pol.creche - P.crecheBase)) / P.criancasPorServidorCreche) : 0;
      const precisaI = pol.integral > 0 ? Math.ceil((alunos.length * pol.integral) / P.alunosPorProfessorIntegral) : 0;
      const pend = (prog: "creche" | "integral") => vagasServidor.filter((v) => v.prog === prog).length;
      for (let k = equipeProg.creche + pend("creche"); k < precisaC; k++) vagasServidor.push({ area: "escola", desde: mes, prog: "creche" });
      for (let k = equipeProg.integral + pend("integral"); k < precisaI; k++) vagasServidor.push({ area: "escola", desde: mes, prog: "integral" });
      const alcC = precisaC ? Math.min(1, equipeProg.creche / precisaC) : 0;
      const alcI = precisaI ? Math.min(1, equipeProg.integral / precisaI) : 0;
      const casaC = new Set<number>(), casaI = new Set<number>();
      for (const i of bebes) {
        const u = sorte(0, C.maeProcura, i, 7);
        if (u >= P.crecheBase && u < P.crecheBase + (pol.creche - P.crecheBase) * alcC) (nCreche++, casaC.add(casaDe[i]));
      }
      for (const i of alunos) if (sorte(0, C.maeProcura, i, 8) < pol.integral * alcI) (nIntegral++, casaI.add(casaDe[i]));
      const custoServ = P.vencimentosPorServidor * reajusteAcum * P.custoMensalSalario * (1 + P.patronal);
      const custoProf = P.pisoMagisterio * reajusteAcum * P.custoMensalSalario * (1 + P.patronal);
      comprasProg = nCreche * Math.max(0, P.custoCrecheMes - custoServ / P.criancasPorServidorCreche) + nIntegral * P.extraIntegralMes;
      custoProgMes = comprasProg + equipeProg.creche * custoServ + equipeProg.integral * custoProf - (nCreche * P.fatorCreche + nIntegral * P.fatorIntegralExtra) * (P.vaaf / 12);
      if (mes === 0) {
        if (pol.creche > 0) ev(dia, "creche", [], 8, { meta: Math.round((pol.creche - P.crecheBase) * bebes.length), vagasEquipe: precisaC });
        if (pol.integral > 0) ev(dia, "escola_integral", [], 8, { meta: alunos.length, vagasEquipe: precisaI });
      }
      if (nCreche > 0 && !crecheAberta) (crecheAberta = true), ev(dia, "creche", [], 9, { abriu: 1, criancas: nCreche });
      if (nIntegral > 0 && !integralAberta) (integralAberta = true), ev(dia, "escola_integral", [], 9, { abriu: 1, alunos: nIntegral });
      // a mãe que estava em casa pode sair para procurar trabalho
      for (let i = 0; i < pessoas.length; i++) {
        if (!vivo[i] || ocup[i] !== "lar" || pessoas[i].sexo !== "F") continue;
        const id = idadeEm(i, dia);
        if (id < 18 || id >= 50) continue;
        const k = casaDe[i];
        const pm = casaC.has(k) ? P.maeProcuraCreche : casaI.has(k) ? P.maeProcuraIntegral : 0;
        if (pm > 0 && sorte(seed, C.maeProcura, i, mes) < pm) {
          mudar(dia, i, "desempregado", null);
          maesProcuram++;
          ev(dia, "mae_procura", [i], imp(i, 4), { programa: casaC.has(k) ? "creche" : "integral" });
        }
      }
    }
    crecheHist[mes] = nCreche;
    integralHist[mes] = nIntegral;
  };

  const fecharMes = (dia: number, mes: number) => {
    const ano = Math.floor(mes / 12);
    const pol = POLITICAS[governo];
    const planeja = pol.reajuste || pol.fundo || pol.dividaExtra || pol.saude;

    // ----- aposentadoria, escola, primeiro emprego -----
    for (let i = 0; i < pessoas.length; i++) {
      if (!vivo[i]) continue;
      const id = idadeEm(i, dia);
      const o = ocup[i];
      if (o === "crianca" && id >= 6) mudar(dia, i, "estudante", null);
      else if (o === "estudante" && id >= 18 && (id >= 22 || sorte(seed, C.saiEscola, i, Math.floor(id)) < 0.7)) mudar(dia, i, "desempregado", null);
      else if (["servidor", "empregado", "fora", "informal", "desempregado", "lar"].includes(o) && aposenta({ idade: Math.floor(id), sexo: pessoas[i].sexo, id: i })) {
        const antes = renda[i];
        renda[i] = antes >= 1.5 * SM && o !== "informal" && o !== "lar" && o !== "desempregado" ? Math.round(Math.min(antes * 0.8, 7786)) : SM;
        if (o === "servidor" && !(POLITICAS[governo].naoRepoeAdm && (pessoas[i].area ?? "administracao") === "administracao")) vagasServidor.push({ area: pessoas[i].area ?? "administracao", desde: mes });
        mudar(dia, i, "aposentado", null);
        if (papelDe(i)) ev(dia, "aposentadoria", [i], 7);
      }
    }

    // ----- trabalho fora e informal -----
    for (let i = 0; i < pessoas.length; i++) {
      if (!vivo[i]) continue;
      if (ocup[i] === "fora" && sorte(seed, C.foraPerde, i, mes) < P.perdeFora) {
        seguro[i] = P.seguroMeses;
        seguroValor[i] = Math.min(P.seguroTeto, Math.max(SM, 0.8 * renda[i]));
        mudar(dia, i, "desempregado", null);
        sinal[i] -= 0.3;
      } else if (ocup[i] === "informal" && idadeEm(i, dia) >= 18 && sorte(seed, C.perdeBico, i, mes) < P.perdeInformal) {
        mudar(dia, i, "desempregado", null);
      } else if (ocup[i] === "desempregado") {
        if (seguro[i] > 0) seguro[i]--;
        if (sorte(seed, C.foraAcha, i, mes) < P.achaFora) {
          renda[i] = Math.max(SM, Math.round(2.0 * SM * Math.exp(0.2 * normal(seed, C.salarioFora, i, mes))));
          mudar(dia, i, "fora", null);
          sinal[i] += 0.15;
        } else if (seguro[i] === 0 && sorte(seed, C.informalVira, i, mes) < P.viraInformal) {
          renda[i] = Math.round(SM * 1.1 * Math.exp(0.2 * normal(seed, C.informal, i, 0)));
          mudar(dia, i, "informal", null);
        }
      }
    }

    // ----- receita da prefeitura -----
    const vaAgora = vaHist.length ? vaHist[vaHist.length - 1] : va0;
    const vaDef = vaHist.length > P.defasagemIcmsMeses ? vaHist[vaHist.length - 1 - P.defasagemIcmsMeses] : va0;
    void vaAgora;
    const servAgora = servHist.length ? servHist[servHist.length - 1] : serv0;
    const fixo = anual(P.receitaLiquida - P.icmsLiquido - P.iss - P.iptu) / 12;
    const icms = (anual(P.icmsLiquido) / 12) * (1 - P.icmsPorValorAdicionado + (P.icmsPorValorAdicionado * vaDef) / va0);
    const iss = (anual(P.iss) / 12) * (servAgora / serv0);
    const iptu = anual(P.iptu) / 12;
    // Fundeb a mais pelas matrículas novas (conta as do ano anterior, como o Censo Escolar)
    const fundebProg = mes >= 12 ? ((crecheHist[mes - 12] ?? 0) * P.fatorCreche + (integralHist[mes - 12] ?? 0) * P.fatorIntegralExtra) * (P.vaaf / 12) : 0;
    const iptuRecad = pol.recadastraIptu && mes >= 12 ? iptu * P.ganhoRecadastro : 0;
    const receita = fixo + icms + iss + iptu + fundebProg + iptuRecad;
    caixa += receita;
    receitas12.push(receita);
    if (receitas12.length > 12) receitas12.shift();
    const rcl = (receitas12.reduce((a, b) => a + b, 0) * 12) / receitas12.length;

    // ----- decisões de janeiro -----
    let comprasCorte = 0;
    if (mes % 12 === 0 && planeja) {
      const serv = servidores();
      const folhaAno = serv.reduce((s, i) => s + renda[i], 0) * 13.33 * (1 + P.patronal) + anual(P.aposentadoriasRpps);
      const folga = P.limitePrudencial * rcl - folhaAno;
      // dinheiro livre no ano: receita - gastos fixos do plano (o que sobra de caixa acima de 2 meses também conta, metade)
      const servicoBancoAno = dividaBanco * (P.jurosDividaBanco + 12 / P.prazoDividaBancoMeses);
      const gastosPlano = folhaAno + serv.length * P.auxilioAlimentacao * 12 + anual(P.compras - P.corteAdmEventos * pol.corteAdm + P.obras + P.transferencias + P.outrasDespesas) + (divida > 0 ? anual(P.servicoDivida) : 0) + servicoBancoAno + (nEquipes() - P.equipesSaudeFamilia) * P.custoEquipeMes * 12 / E;
      let livre = rcl - gastosPlano - custoProgMes * 12 + Math.max(0, caixa - 2 * (gastosPlano / 12)) / 2;
      // 0) saúde: 1 equipe nova de Saúde da Família por ano até cobrir a cidade (o custo líquido entra no plano)
      const popReal = pessoas.filter((_, i) => vivo[i]).length * E;
      if (pol.saude && P.expandeSaude && nEquipes() * P.pessoasPorEquipe < popReal) {
        equipes.push([1, mes]);
        livre -= (P.custoEquipeMes * 12) / E;
        ev(dia, "equipe_saude", [], 8, { equipes: nEquipes(), cobertura: Math.round(Math.min(1, (nEquipes() * P.pessoasPorEquipe) / popReal) * 100) });
      }
      // 1) salário dos servidores até o limite prudencial
      if (pol.reajuste && folga > 0 && livre > 0) {
        const r = Math.min(P.reajusteMaxAno, folga / folhaAno, livre / folhaAno);
        if (r > 0.002) {
          for (const i of serv) renda[i] = Math.round(renda[i] * (1 + r));
          reajusteAcum *= 1 + r;
          livre -= folhaAno * r;
          for (const i of serv) sinal[i] += 0.25 * (r / 0.05);
          ev(dia, "reajuste", serv.filter((i) => papelDe(i)), 8, { percentual: Math.round(r * 1000) / 10 });
        }
      }
      // 2) fundo de microcrédito
      const desempAgora = meses.length ? meses[meses.length - 1].desemprego : desemp0;
      // reforço só quando o desemprego subiu e o fundo já está emprestado (dinheiro parado não ajuda ninguém)
      const aporte = ano === 0 ? P.fundoInicial * rcl : desempAgora > desemp0 + 0.015 && fundo < 0.5 * P.fundoInicial * rcl ? P.fundoReforco * rcl : 0;
      if (pol.fundo && aporte > 0 && livre > 0) {
        const v = Math.min(aporte, livre);
        fundo += v;
        caixa -= v;
        livre -= v;
        ev(dia, "fundo_credito", [], 8, { valor: Math.round(v), fundo: Math.round(fundo) });
      }
      // 3) dívida mais depressa: primeiro a do banco (a que cobra juros), depois o resto
      if (pol.dividaExtra && dividaBanco > 0 && livre > 0) {
        const v = Math.min(dividaBanco, livre, servicoBancoAno * P.dividaExtra);
        dividaBanco -= v;
        caixa -= v;
        livre -= v;
        if (dividaBanco <= 1) (dividaBanco = 0), ev(dia, "divida_quitada", [], 9, { banco: 1 });
      }
      if (pol.dividaExtra && divida > 0 && livre > 0) {
        const v = Math.min(divida, livre, anual(P.servicoDivida) * P.dividaExtra);
        divida -= v;
        caixa -= v;
        if (divida <= 1) ev(dia, "divida_quitada", [], 9);
      }
    }
    if (pol.corteAdm) comprasCorte = anual(P.corteAdmEventos * pol.corteAdm) / 12;
    if (mes === 0 && pol.corteAdm) ev(dia, "corte", [], 7, { onde: "administração e eventos", valorAno: Math.round(anual(P.corteAdmEventos * pol.corteAdm)) });

    // ----- programas -----
    programas(dia, mes, pol);

    // ----- coleta própria (Enéas): o contrato acaba no 6º mês e a prefeitura contrata garis por concurso -----
    if (pol.coletaPropria && !coletaPropria && mes >= 6 && FORA_COLETA >= 0) {
      coletaPropria = true;
      if (ef[FORA_COLETA].ativa) fecharFirma(dia, FORA_COLETA, "contrato da coleta não renovado");
      for (let k = 0; k < 2; k++) vagasServidor.push({ area: "urbano", desde: mes - 6 });
    }

    // ----- despesas do mês -----
    const serv = servidores();
    const folhaMes = serv.reduce((s, i) => s + renda[i], 0) * P.custoMensalSalario * (1 + P.patronal) + anual(P.aposentadoriasRpps) / 12;
    const aux = serv.length * P.auxilioAlimentacao;
    const fixosBase = anual(P.transferencias + P.outrasDespesas) / 12;
    const custoSaude = ((nEquipes() - P.equipesSaudeFamilia) * P.custoEquipeMes) / E;
    const fixos = fixosBase + custoSaude;
    const parcelaOutras = divida > 0 ? Math.min(divida, anual(P.servicoDivida) / 12) : 0;
    // dívida do banco: juros sobre o saldo + saldo/prazo
    const jurosBanco = dividaBanco * (P.jurosDividaBanco / 12);
    const amortBanco = dividaBanco > 0 ? Math.min(dividaBanco, dividaBanco / P.prazoDividaBancoMeses) : 0;
    const parcelaDivida = parcelaOutras + jurosBanco + amortBanco;
    let compras = anual(P.compras) / 12 - comprasCorte - (coletaPropria ? contratoColeta : 0) + comprasProg;
    let obras = anual(P.obras) / 12;
    let obrasEmprestimo = 0;
    // a prefeitura comum pega empréstimo novo para obra (o Enéas não), enquanto a dívida não passa do alerta da LRF
    if (!pol.semEmprestimo && P.emprestimoAnual > 0 && (divida + dividaBanco) / rcl < P.limiteDividaRcl) {
      const novo = anual(P.emprestimoAnual) / 12;
      dividaBanco += novo;
      caixa += novo;
      obras += novo;
      obrasEmprestimo = novo;
      if (mes % 12 === 0) ev(dia, "emprestimo_prefeitura", [], 6, { valorAno: Math.round(novo * 12), dividaBanco: Math.round(dividaBanco) });
    }
    // regra de caixa (as duas cidades): guarda 1 mês de despesa; se faltar, corta obra, depois compras;
    // o Enéas nunca corta a parte de saúde e escola das compras (metade delas, pelo peso das duas funções)
    const piso = (P.pisoCaixaMeses * rcl) / 12;
    const reserva = (folhaMes + aux + fixos + compras + obras) * P.reservaMeses - piso;
    const reservaReal = (folhaMes + aux + fixos + compras + obras) * Math.max(1, P.reservaMeses);
    let falta = folhaMes + aux + fixos + parcelaDivida + compras + obras - (caixa - reserva);
    if (falta > 0) {
      // o dinheiro do empréstimo é carimbado para a obra: só a obra paga com receita própria pode ser cortada
      const cortaObra = Math.min(obras - obrasEmprestimo, falta);
      obras -= cortaObra;
      falta -= cortaObra;
      const podeCortar = compras * (pol.protegeCompras ? P.cortaComprasEneas : P.cortaComprasComum);
      const cortaCompra = Math.min(podeCortar, falta);
      compras -= cortaCompra;
      falta -= cortaCompra;
      if (cortaObra + cortaCompra > 0 && mes % 12 === 0) ev(dia, "corte", [], 5, { obras: Math.round(cortaObra), compras: Math.round(cortaCompra) });
    } else if (!pol.fundo && caixa - reservaReal > 3 * (folhaMes + compras)) {
      // a prefeitura comum gasta a sobra em obra (sobra de dinheiro de verdade: a conta a pagar atrasada não conta)
      obras += (caixa - reservaReal - 3 * (folhaMes + compras)) * 0.1;
    } else if (pol.fundo && caixa - reservaReal > 3 * (folhaMes + compras)) {
      const sobra = (caixa - reservaReal - 3 * (folhaMes + compras)) * 0.1;
      if (fundo < 0.5 * P.fundoInicial * rcl) {
        fundo += sobra * 0.5;
        caixa -= sobra * 0.5;
        obras += sobra * 0.5;
      } else obras += sobra;
    }
    // salários: se o caixa não cobre, atrasa (os dois governos)
    let pagoServidores = folhaMes + aux;
    const disponivel = caixa + piso - (fixos + parcelaDivida + compras + obras);
    let atrasouAgora = false;
    if (disponivel < pagoServidores + salarioAtrasado) {
      const paga = Math.max(0, disponivel);
      salarioAtrasado += pagoServidores - Math.min(paga, pagoServidores);
      pagoServidores = Math.min(paga, pagoServidores);
      atrasouAgora = salarioAtrasado > 1;
      if (atrasouAgora) {
        for (const i of serv) sinal[i] -= 0.4;
        ev(dia, "salario_atrasado", serv.filter((i) => papelDe(i)), 9, { devendo: Math.round(salarioAtrasado) });
      }
    } else if (salarioAtrasado > 0) {
      pagoServidores += salarioAtrasado;
      salarioAtrasado = 0;
    }
    caixa -= pagoServidores + fixos + parcelaDivida + compras + obras;
    divida -= parcelaOutras;
    dividaBanco -= amortBanco;
    jurosTot += jurosBanco;
    if (dividaBanco < 1) dividaBanco = 0;
    if (divida <= 1 && parcelaOutras > 0) {
      divida = 0;
      ev(dia, "divida_quitada", [], 8);
    }
    pessoal12.push(folhaMes);
    if (pessoal12.length > 12) pessoal12.shift();
    const pessoalRcl = (pessoal12.reduce((a, b) => a + b, 0) * 12) / pessoal12.length / rcl;

    // ----- compras: lotes disputados entre a melhor oferta de fora e a empresa da cidade -----
    const compraLocal: Record<Setor, number> = { comercio: 0, servicos: 0, construcao: 0, industria: 0, transporte: 0, alimentacao: 0, educacao: 0, saude: 0 };
    const fatorCompras = compras / (anual(P.compras) / 12);
    const fatorObras = obras / (anual(P.obras) / 12);
    const lotes: [Setor, number][] = [
      ["comercio", comprasMes(P.comprasConsumo) * P.compraLocalPossivel.consumo * fatorCompras],
      ["servicos", comprasMes(P.comprasServicos) * P.compraLocalPossivel.servicos * fatorCompras],
      ["construcao", comprasMes(P.comprasObrasLote) * P.compraLocalPossivel.obras * fatorObras],
    ];
    let gastoCompras = 0, gastoLocal = 0;
    lotes.forEach(([setor, total], s) => {
      const n = P.lotesPorMes / 3;
      for (let k = 0; k < n; k++) {
        const valor = total / n;
        const r = Math.exp(P.precoLocalMedia + P.precoLocalDesvio * normal(seed, C.lance, mes * 100 + s * 10 + k, 0));
        const limite = pol.margemLocal ? 1 + P.margemLocal : 1;
        gastoCompras += valor;
        if (r <= limite) {
          compraLocal[setor] += valor * r;
          gastoLocal += valor;
          caixa -= valor * (r - 1); // o que paga a mais (ou a menos)
        }
      }
    });
    const totalCompras = compras + obras;
    comprasLocaisAno += gastoLocal;
    comprasAno += totalCompras;
    comprasLocaisTotal += gastoLocal;
    comprasTotal += totalCompras;
    void gastoCompras;

    // ----- famílias: renda e gasto -----
    let rendaTotal = 0, pessoasTotal = 0, gastoLocalFamilias = 0;
    for (let k = 0; k < moradores.length; k++) {
      const vivos = moradores[k].filter((i) => vivo[i]);
      if (!vivos.length) continue;
      let r = 0;
      for (const i of vivos) {
        let ri = rendaPessoa(i, mes);
        if (ocup[i] === "servidor" && atrasouAgora) ri *= 0.3;
        r += ri;
      }
      let criancas = 0;
      for (const i of vivos) if (idadeEm(i, dia) < 7) criancas++;
      if (r / vivos.length < P.bolsaLimite) r += P.bolsaBase + P.bolsaCrianca * criancas;
      const hist = rendaCasaHist[k];
      hist.push(r);
      const ref = hist.slice(-12).reduce((a, b) => a + b, 0) / Math.min(12, hist.length);
      // gasta ~90% da renda; quando a renda cai, segura o padrão com a poupança (até ela acabar)
      let gasto = P.consumo * r;
      if (r < ref) gasto = Math.min(P.consumo * ref, gasto + Math.max(0, poupanca[k]));
      poupanca[k] += r - gasto;
      gastoLocalFamilias += gasto * P.gastoLocal;
      rendaTotal += r;
      pessoasTotal += vivos.length;
      // sinal econômico: renda por pessoa da casa contra 12 meses antes
      if (hist.length > 12) {
        const antes = hist[hist.length - 13];
        const g = clamp(Math.log((r + 200) / (antes + 200)), -0.3, 0.3);
        for (const i of vivos) sinal[i] += 1.5 * g / 12;
      }
    }
    // informal: parte do gasto local mais o que vende para fora (roça, serviços em outras cidades)
    const informaisAgora = ocup.filter((o, i) => vivo[i] && o === "informal").length || 1;
    rendaInformal.porPessoa = (gastoLocalFamilias * P.gastoInformal * fatorInformal + foraInformal) / informaisAgora;
    // servidores com salário atrasado contam como renda que não veio

    // ----- empresas: vendas, custos, crédito, emprego -----
    const demandaSetor: Record<Setor, number> = { comercio: 0, servicos: 0, construcao: 0, industria: 0, transporte: 0, alimentacao: 0, educacao: 0, saude: 0 };
    for (const s of setores) demandaSetor[s] = gastoLocalFamilias * (1 - P.gastoInformal) * P.gastoSetor[s];
    let vaMes = 0, servMes = 0;
    const pesoSetor: Record<string, number> = {};
    for (let f = 0; f < firmas.length; f++) {
      const e = ef[f];
      if (!e.ativa || f === FORA_COLETA) continue;
      e.z = P.choquePersistencia * e.z + P.choqueDesvio * normal(seed, C.choqueFirma, f, mes);
      pesoSetor[firmas[f].setor] = (pesoSetor[firmas[f].setor] ?? 0) + e.peso * Math.exp(e.z);
    }
    for (let f = 0; f < firmas.length; f++) {
      const e = ef[f];
      if (!e.ativa) continue;
      const setor = firmas[f].setor;
      const choque = Math.exp(e.z);
      let fat = (demandaSetor[setor] * e.peso * choque) / (pesoSetor[setor] || 1) + e.fora * choque;
      // compras da prefeitura: divididas entre as empresas do setor pelo tamanho
      if (compraLocal[setor] > 0 && pesoSetor[setor] && f !== FORA_COLETA) {
        const parte = (compraLocal[setor] * e.peso * choque) / pesoSetor[setor];
        fat += parte;
        if (parte > 0 && firmas[f].dono !== null && mes % 12 === 0 && pol.margemLocal) sinal[firmas[f].dono!] += 0.1;
        e.ganhouCompra += parte;
      }
      if (f === FORA_COLETA) fat = coletaPropria ? 0 : contratoColeta;
      if (f === FIRMA_TRANSF) fat += transfMes;
      const w = folha(f);
      const va = fat * P.margem[setor];
      const lucro = va - w - e.parcela;
      const dono = firmas[f].dono;
      const retirada = dono !== null ? Math.max(0, lucro * P.retiradaDono) : Math.max(0, lucro * P.retiradaDono);
      if (dono !== null) lucroDono[dono] = retirada;
      e.caixa += lucro - retirada;
      // parcela do empréstimo
      if (e.emprestimo > 0) {
        const juros = e.origem === "fundo" ? P.jurosFundoPJ : P.jurosBanco;
        const amort = Math.max(0, e.parcela - e.emprestimo * juros);
        e.emprestimo = Math.max(0, e.emprestimo - amort);
        if (e.origem === "fundo") fundo += e.parcela;
        if (e.emprestimo <= 1) (e.emprestimo = 0), (e.parcela = 0), (e.origem = "");
      }
      e.vendas.push(fat);
      if (e.vendas.length > 6) e.vendas.shift();
      e.lucros.push(lucro);
      if (e.lucros.length > 6) e.lucros.shift();
      vaMes += va;
      if (setoresIss.includes(setor)) servMes += fat;
      // caixa negativo: crédito, senão demite, senão fecha
      if (e.caixa < 0) {
        const precisa = -e.caixa + w;
        const lucroMedio = e.lucros.reduce((a, b) => a + b, 0) / e.lucros.length;
        if (pol.fundo && fundo >= precisa && e.emprestimo + precisa <= P.tetoCredito && lucroMedio > -0.5 * w) emprestar(dia, f, precisa, "fundo");
        else if (lucroMedio > 0 && e.emprestimo < 3 * w) emprestar(dia, f, precisa, "banco");
        else {
          const gente = empregadosDe(f);
          if (gente.length) demitir(dia, gente.sort((a, b) => sorte(seed, C.quemSai, a, mes) - sorte(seed, C.quemSai, b, mes))[0]);
          e.mesesFim++;
          if (e.caixa < -3 * Math.max(w, SM * 2) || (e.mesesFim >= 6 && !gente.length)) fecharFirma(dia, f, "sem caixa");
        }
      } else e.mesesFim = 0;
      if (!e.ativa) continue;
      // negócio que não paga nem o dono: ele fecha e vai procurar emprego
      if (dono !== null) {
        e.retiradas.push(lucroDono[dono]);
        if (e.retiradas.length > 6) e.retiradas.shift();
        const media6 = e.retiradas.reduce((a, b) => a + b, 0) / e.retiradas.length;
        if (e.retiradas.length >= 6 && media6 < P.desisteAbaixo * SM) {
          fecharFirma(dia, f, "não pagava nem o dono");
          continue;
        }
      }
      // emprego segue as vendas (média de 3 meses)
      const vendas3 = e.vendas.slice(-3).reduce((a, b) => a + b, 0) / Math.min(3, e.vendas.length);
      const alvo = vendas3 / e.porEmpregado;
      const agora = empregadosDe(f).length + (dono !== null ? 1 : 0);
      if (f !== FORA_COLETA && alvo > agora + 0.8 && e.caixa > w * 0.5) {
        contratar(dia, mes, f, null);
      } else if (alvo < agora - 1.2) {
        const gente = empregadosDe(f);
        if (gente.length) demitir(dia, gente.sort((a, b) => sorte(seed, C.quemSai, a, mes) - sorte(seed, C.quemSai, b, mes))[0]);
      }
    }
    vaHist.push(vaMes);
    servHist.push(servMes);

    // ----- abrir negócio -----
    const indiceDemanda = gastoLocalFamilias / gastoLocal0;
    for (let i = 0; i < pessoas.length; i++) {
      if (!vivo[i]) continue;
      const o = ocup[i];
      const id = idadeEm(i, dia);
      if (!["desempregado", "informal", "lar"].includes(o) || id < 22 || id > 60 || pessoas[i].empreendedor < 0.55) continue;
      const chance = P.chanceAbrir * ((pessoas[i].empreendedor - 0.5) / 0.5) * indiceDemanda;
      if (sorte(seed, C.abrir, i, mes) >= chance) continue;
      const k = casaDe[i];
      let viaFundo = false;
      if (poupanca[k] < P.capitalAbertura) {
        if (pol.fundo && fundo >= P.capitalAbertura) viaFundo = true;
        else continue;
      }
      const u = sorte(seed, C.setorNovo, i, mes);
      const setor: Setor = u < 0.6 ? "comercio" : u < 0.85 ? "servicos" : "alimentacao";
      const nomes: Record<string, string[]> = {
        comercio: ["Loja", "Mercadinho", "Bazar", "Loja de Variedades", "Hortifrúti"],
        servicos: ["Salão", "Conserto de Celular", "Costura", "Oficina de Motos", "Estética"],
        alimentacao: ["Lanchonete", "Doceria", "Marmitaria", "Pastelaria"],
      };
      const tipo = nomes[setor][Math.floor(sorte(seed, C.tipoNovo, i, mes) * nomes[setor].length)];
      const id2 = firmas.length;
      const nova: FirmaG = { id: id2, nome: `${tipo} ${pessoas[i].nome}`, setor, dono: i, empregos0: 1, lugar: -1, abertura: dia };
      firmas.push(nova);
      firmasNovas.push(nova);
      fechou.push(-1);
      const porEmp = (M.salarioSetor[setor] * SM * P.custoMensalSalario) / P.parteSalarios / P.margem[setor];
      ef.push({ ativa: true, caixa: 0, peso: 1, z: 0, fora: 0, porEmpregado: porEmp, vendas: [porEmp], lucros: [0], emprestimo: 0, parcela: 0, mesesFim: 0, origem: "", ganhouCompra: 0, retiradas: [] });
      if (viaFundo) {
        const pmt = (P.capitalAbertura * P.jurosFundoPF) / (1 - Math.pow(1 + P.jurosFundoPF, -P.prazoMeses));
        fundo -= P.capitalAbertura;
        ef[id2].emprestimo = P.capitalAbertura;
        ef[id2].parcela = pmt;
        ef[id2].origem = "fundo";
        creditosMes++;
        creditosTot++;
        ev(dia, "credito", [i], papelDe(i) ? 8 : 4, { firma: nova.nome, valor: P.capitalAbertura, origem: "fundo", abertura: 1 });
      } else poupanca[k] -= P.capitalAbertura;
      pessoas[i].firma = id2;
      mudar(dia, i, "dono", id2);
      lucroDono[i] = 0;
      aberturasMes++;
      aberturasTot++;
      sinal[i] += 0.1;
      ev(dia, "abre_empresa", [i], imp(i, 5), { firma: nova.nome, setor, fundo: viaFundo ? 1 : 0 });
    }

    // ----- vagas da prefeitura (concurso leva ~6 meses; só se couber no limite prudencial) -----
    for (let v = vagasServidor.length - 1; v >= 0; v--) {
      if (mes - vagasServidor[v].desde < 6) continue;
      if (pessoalRcl > P.limitePrudencial) continue;
      const vg = vagasServidor[v];
      const contratado = contratar(dia, mes, null, vg.area, vg.prog === "integral" ? P.pisoMagisterio : undefined);
      if (contratado !== null) {
        if (vg.prog) equipeProg[vg.prog]++;
        vagasServidor.splice(v, 1);
      }
    }

    // ----- opinião: o que viveu no mês + conversa -----
    const novo: number[] = opiniao.slice();
    for (let i = 0; i < pessoas.length; i++) {
      if (!vivo[i]) continue;
      novo[i] = clamp(P.memoria * opiniao[i] + sinal[i], -1, 1);
      sinal[i] = 0;
    }
    for (let i = 0; i < pessoas.length; i++) {
      if (!vivo[i] || idadeEm(i, dia) < 16) continue;
      const cs = contatos[i];
      let s = 0, n = 0;
      for (const j of cs) if (vivo[j]) (s += novo[j]), n++;
      if (n) opiniao[i] = clamp(novo[i] + P.conversa * (s / n - novo[i]), -1, 1);
      else opiniao[i] = novo[i];
    }

    // ----- retrato do mês -----
    let forca = 0, desempregados = 0, formais = 0, informais = 0, eleitores = 0, aprov = 0;
    for (let i = 0; i < pessoas.length; i++) {
      if (!vivo[i]) continue;
      const o = ocup[i];
      if (o === "desempregado") (desempregados++, forca++);
      else if (o === "informal" || o === "fora") (forca++, o === "informal" && informais++);
      else if (o === "servidor" || o === "empregado" || o === "dono") (forca++, formais++);
      if (idadeEm(i, dia) >= 16) {
        eleitores++;
        aprov += logistica(P.votoBase + P.votoPeso * opiniao[i]);
      }
    }
    const ativas = ef.filter((e) => e.ativa).length;
    meses.push({
      mes,
      populacao: vivo.filter(Boolean).length,
      desemprego: desempregados / forca,
      desempregados,
      empregosFormais: formais,
      informais,
      rendaPorPessoa: rendaTotal / pessoasTotal,
      empresas: ativas,
      aberturas: aberturasMes,
      fechamentos: fechamentosMes,
      creditos: creditosMes,
      calotes,
      receita,
      despesa: pagoServidores + fixos + parcelaDivida + compras + obras,
      caixa,
      divida: divida + dividaBanco,
      pessoalRcl,
      salarioServidor: P.vencimentosPorServidor * reajusteAcum,
      salarioAtrasado: atrasouAgora,
      comprasLocais: totalCompras > 0 ? gastoLocal / totalCompras : 0,
      fundoCredito: fundo,
      equipesSaude: nEquipes(),
      cobertura: cobertura(vivo.filter(Boolean).length, mes),
      dividaBanco,
      jurosPagos: jurosBanco,
      obras,
      internacoes: internMes,
      evitaveis: evitMes,
      obitos: obitosMes,
      nascimentos: nascMes,
      aprovacao: aprov / eleitores,
      governo,
      creche: crecheHist[mes] ?? 0,
      integral: integralHist[mes] ?? 0,
      maesProcuram,
    });
    for (const p of pessoas) if (p.papel) {
      opiniaoPapel[p.papel].push(Math.round(opiniao[p.id] * 1000) / 1000);
      rendaPapel[p.papel].push(Math.round(rendaCasaHist[casaDe[p.id]].at(-1) ?? 0));
    }
    aberturasMes = fechamentosMes = creditosMes = internMes = evitMes = obitosMes = nascMes = 0;
    if (mes % 12 === 11) (comprasLocaisAno = 0), (comprasAno = 0);
  };

  // ---------- Eleição ----------
  const votar = (dia: number) => {
    const q = P.adversarioDesvio * normal(seed, C.candidato, 0, 0);
    let eleitores = 0, votaram = 0, prefeito = 0, oposicao = 0, bn = 0;
    for (let i = 0; i < pessoas.length; i++) {
      if (!vivo[i]) continue;
      const id = idadeEm(i, dia);
      if (id < 16) continue;
      eleitores++;
      // voto facultativo de 16-17 e 70+ (abstenção maior); a média fica na do TSE
      const pAbst = id < 18 ? 0.55 : id >= 70 ? 0.45 : P.abstencao * 0.82;
      if (sorte(seed, C.absten, i, 0) < pAbst) continue;
      votaram++;
      if (sorte(seed, C.brancoNulo, i, 0) < P.brancosNulos) {
        bn++;
        continue;
      }
      const pPref = logistica(P.votoBase + P.votoPeso * opiniao[i] + q);
      if (sorte(seed, C.voto, i, 0) < pPref) prefeito++;
      else oposicao++;
    }
    const reeleito = prefeito >= oposicao;
    const depois: Governo = reeleito ? governo : "comum";
    urna.r = { dia, eleitores, votaram, prefeito, oposicao, brancosNulos: bn, reeleito, governoDepois: depois };
    ev(dia, "eleicao", pessoas.filter((p) => p.papel === "marcio").map((p) => p.id), 10, { prefeito, oposicao, brancosNulos: bn, reeleito: reeleito ? 1 : 0 });
  };

  // ---------- Laço dos dias ----------
  let mesAtual = -1;
  for (let d = 0; d < D; d++) {
    const dt = dataDo(d);
    const mes = (dt.getUTCFullYear() - cen.anoPosse) * 12 + dt.getUTCMonth();
    // saúde, nascimentos e mortes (sorte por pessoa e dia: igual nas duas cidades)
    const pop = vivo.filter(Boolean).length;
    const cobHoje = cobertura(pop, Math.max(0, mes));
    const multEvit = (1 - P.efeitoSaudeFamilia * cobHoje) / (1 - P.efeitoSaudeFamilia * cob0);
    // mortes do coração e AVC (adultos) caem com a cobertura consolidada
    const efM = P.efeitoMorteSaude * P.parteCirculatoria;
    const multMorte = (1 - efM * cobHoje) / (1 - efM * cob0);
    const n0 = pessoas.length;
    for (let i = 0; i < n0; i++) {
      if (!vivo[i]) continue;
      const id = idadeEm(i, d);
      const sexo = pessoas[i].sexo;
      if (sorte(seed, C.obito, i, d) < (morte(id, sexo) * (id >= 30 ? multMorte : 1)) / 365.25) {
        morrer(d, i);
        continue;
      }
      if (internadoAte[i] < d) {
        const t = taxaInternacao(id, sexo);
        const ev2 = id >= 60 || id < 5 ? P.evitavel * 1.4 : P.evitavel * 0.7;
        const pInt = (t * (1 - ev2) + t * ev2 * multEvit) / 365.25;
        if (sorte(seed, C.internacao, i, d) < pInt) {
          const evit = sorte(seed, C.evitavel, i, d) < (ev2 * multEvit) / (1 - ev2 + ev2 * multEvit) ? 1 : 0;
          const dias = Math.max(1, Math.round(-Math.log(Math.max(1e-9, sorte(seed, C.diasInternado, i, d))) * P.diasInternado));
          internadoAte[i] = d + dias;
          // causa: canal próprio, só lido quando a internação é evitável (não mexe em nenhum outro sorteio)
          const causa = evit ? causaEvitavel(id, sorte(seed, C.causaEvitavel, i, d)) : -1;
          internacoes.push([d, i, dias, evit, causa]);
          internMes++;
          internTot++;
          if (evit) (evitMes++, evitTot++);
          for (const j of moradores[casaDe[i]]) if (vivo[j]) sinal[j] -= 0.03;
          if (papelDe(i)) ev(d, "internacao", [i], 7, evit ? { dias, evitavel: evit, causa: CAUSAS_EVITAVEIS[causa].id } : { dias, evitavel: evit });
        }
      }
      if (sexo === "F" && id >= 15 && id < 50) {
        const f = P.fecundidade[Math.floor((id - 15) / 5)] ?? 0;
        if (sorte(seed, C.nascimento, i, d) < f / 365.25) nascer(d, i);
      }
    }
    if (mes !== mesAtual) {
      mesAtual = mes;
      fecharMes(d, mes);
      if (mes === 48 && urna.r) {
        const novoGov = urna.r.governoDepois;
        if (novoGov !== governo || !urna.r.reeleito) ev(d, "posse", [], 9, { governo: novoGov, novoPrefeito: 1 });
        else ev(d, "posse", [], 8, { governo: novoGov, reeleito: 1 });
        governo = novoGov;
      }
    }
    if (d === diaEleicao) votar(d);
  }
  ev(D - 1, "fim", [], 5);

  function morrer(d: number, i: number) {
    vivo[i] = false;
    obitos.push([d, i]);
    obitosMes++;
    obitosTot++;
    for (const j of moradores[casaDe[i]]) if (vivo[j]) sinal[j] -= 0.02;
    if (ocup[i] === "servidor" && !(POLITICAS[governo].naoRepoeAdm && (pessoas[i].area ?? "administracao") === "administracao")) vagasServidor.push({ area: pessoas[i].area ?? "administracao", desde: Math.floor(d / 30.44) });
    if (ocup[i] === "dono" && firmaDe[i] !== null && ef[firmaDe[i]!].ativa) fecharFirma(d, firmaDe[i]!, "o dono morreu");
    ev(d, "obito", [i], imp(i, 3), { idade: Math.floor(idadeEm(i, d)) });
  }
  function nascer(d: number, mae: number) {
    const id = pessoas.length;
    const sexo = sorte(seed, C.sexoBebe, mae, d) < 0.512 ? "M" : "F";
    const nomes = nomesDaGeracao(0, sexo);
    const k = casaDe[mae];
    const bebe: PessoaG = {
      id,
      nome: nomes[Math.floor(sorte(seed, C.nomeBebe, mae, d) * nomes.length)],
      sobrenome: pessoas[mae].sobrenome,
      idade: 0,
      sexo,
      casa: k,
      ocupacao: "crianca",
      firma: null,
      renda: 0,
      empreendedor: sorte(seed, C.tracoBebe, mae, d),
      sociabilidade: 0.5,
      descrenca: 0.5,
      religiao: pessoas[mae].religiao,
      nasceu: d,
    };
    pessoas.push(bebe);
    pessoasNovas.push(bebe);
    contatos.push([mae]);
    casaDe.push(k);
    moradores[k].push(id);
    vivo.push(true);
    idade0.push(0);
    nascDia.push(d);
    ocup.push("crianca");
    firmaDe.push(null);
    renda.push(0);
    seguro.push(0);
    seguroValor.push(0);
    opiniao.push(0);
    sinal.push(0);
    internadoAte.push(d + 2);
    lucroDono.push(0);
    nascMes++;
    internMes++;
    internTot++;
    internacoes.push([d, mae, 2, 0, -1]);
    ev(d, "nascimento", [mae, id], imp(mae, 3));
  }

  // ---------- Resumo ----------
  const mediaAno = (a: number, f: (m: MesCidade) => number) => {
    const ms = meses.slice(a * 12, a * 12 + 12);
    return ms.reduce((s, m) => s + f(m), 0) / ms.length;
  };
  const el: ResultadoEleicao = urna.r ?? { dia: diaEleicao, eleitores: 0, votaram: 0, prefeito: 0, oposicao: 0, brancosNulos: 0, reeleito: true, governoDepois: op.governo };
  const ultimo = meses[meses.length - 1];
  return {
    nome: op.nome,
    governoInicial: op.governo,
    meses,
    eventos,
    eleicao: el,
    trocas,
    firmasNovas,
    fechou,
    obitos,
    pessoasNovas,
    internacoes,
    opiniao: opiniaoPapel,
    rendaCasa: rendaPapel,
    resumo: {
      desempregoAno4: mediaAno(3, (m) => m.desemprego),
      desempregoAno8: mediaAno(cen.anos - 1, (m) => m.desemprego),
      rendaAno4: mediaAno(3, (m) => m.rendaPorPessoa),
      rendaAno8: mediaAno(cen.anos - 1, (m) => m.rendaPorPessoa),
      empresasAno4: mediaAno(3, (m) => m.empresas),
      empresasAno8: mediaAno(cen.anos - 1, (m) => m.empresas),
      aberturas: aberturasTot,
      fechamentos: fechamentosTot,
      creditos: creditosTot,
      calotes,
      caixaAno8: ultimo.caixa,
      dividaAno8: ultimo.divida,
      salarioServidorAno8: ultimo.salarioServidor,
      comprasLocais: comprasTotal > 0 ? comprasLocaisTotal / comprasTotal : 0,
      internacoes: internTot,
      evitaveis: evitTot,
      obitos: obitosTot,
      equipesSaudeAno8: ultimo.equipesSaude,
      jurosPagos: jurosTot,
      aprovacaoEleicao: meses[Math.min(meses.length - 1, 45)].aprovacao,
      votosPrefeito: el.votaram - el.brancosNulos > 0 ? el.prefeito / (el.votaram - el.brancosNulos) : 0,
      reeleito: el.reeleito,
    },
  };
}

/** Função erro (Abramowitz-Stegun), para a chance de a empresa local ganhar o lote. */
function erf(x: number): number {
  const s = Math.sign(x);
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return s * y;
}

