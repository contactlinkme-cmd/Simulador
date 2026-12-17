// Motor do Experimento #2: uma cidade pequena onde 100 pessoas não podem dizer não.
// Passo de 1 hora (o tick do replay continua valendo 15 min, como no motor da ilha). Determinístico pela seed.
//
// Ninguém é programado para "atacar" os SIM: os pedidos nascem de necessidade (falta dinheiro,
// precisa de carona), de afeto (favores entre amigos) e de oportunismo (quem desconfia que a
// pessoa nunca diz não pede mais). A desconfiança nasce de sins surpreendentes e corre pela fofoca.

import {
  CasaCidade,
  CenarioCidade,
  EstatDiaCidade,
  EventoCidade,
  LugarCidade,
  Ocupacao,
  Medidas,
  PessoaCidade,
  ReplayCidade,
  ResultadoCidade,
  SeriePersonagem,
  TipoEventoCidade,
  TipoPedido,
  TIPOS_PEDIDO,
} from "../shared/cidade";
import { TICKS_POR_DIA, TICKS_POR_HORA } from "../shared/tempo";
import { Rng } from "../sim/rng";
import { gerarCidade } from "./populacao";
import { CASA, codificarAgenda, lugaresDaRotina, ondeEsta } from "./rotina";

// ---------- Parâmetros do modelo (publique-os junto com o resultado) ----------
export const PC = {
  // Custo de vida mensal de uma casa no interior (estimativa; a cesta básica da capital paulista
  // ficou entre R$ 906 e R$ 965 em 2026 segundo o DIEESE; no interior a comida é mais barata).
  comidaAdulto: 700,
  comidaCrianca: 350,
  contasCasa: 400, // luz, água, gás, internet
  aluguel: 650,
  // Bolsa Família: renda por pessoa até R$ 218 -> R$ 600 por casa + R$ 150 por criança até 6 anos.
  bolsaLimite: 218,
  bolsaBase: 600,
  bolsaCrianca: 150,
  // Banco: crédito pessoal em 12 parcelas (~3%/mês); consignado de aposentado até 35% do benefício.
  parcelaPessoal: 0.105,
  parcelaConsignado: 0.07, // 18 meses, juros menores
  margemConsignado: 0.35,
  limitePessoal: 3, // dívida pessoal até 3 rendas + R$ 500
  jurosAtraso: 0.08, // rotativo/cheque especial ao mês
  // Pedidos
  favoresPorDia: 0.12, // ~1 favor por semana por adulto
  chanceAjudaGrande: 0.2,
  chanceObjeto: 0.08,
  // Desconfiança ("essa pessoa nunca diz não")
  suspeita: 2.5, // a partir daqui a pessoa "acha" que o outro não diz não
  certeza: 9.5,
  pesoFofoca: 0.5,
  chancePerguntar: 0.25, // por conversa, vezes a curiosidade, quando já desconfia muito
  perguntarAcimaDe: 4,
  // Tempo livre por semana (horas) para favores antes de pesar no sono e no trabalho
  livreTrabalhador: 22,
  livreSemTrabalho: 45,
  livreEstudante: 25,
  // Estresse
  estressePorHoraExtra: 1.1,
  estresseDivida: 0.6,
  alivioDiario: 0.97,
  burnoutAcimaDe: 85,
  diasBurnout: 10,
  afastamento: 30,
  // Calote: empréstimo informal que passa disto sem pagar vira calote
  diasCalote: 90,
  // Oportunistas: só quem tem esse traço forte, e não todo dia para a mesma pessoa
  oportunistaAcimaDe: 0.55,
  pedidosPorDia: 6,
  // 1 = a regra vale; 0 = placebo (os mesmos 100 sorteados vivem normalmente: os grupos devem terminar iguais)
  regraSim: 1,
  pedidosPorDiaEscondido: 2,
  tetoOuvirDizer: 9,
  vezesQueConta: 8,
  esquecer: 0.998, // a desconfiança esfria se ninguém reforça
  intervaloOportunista: 12,
};

const BASE_SIM: Record<TipoPedido, number> = {
  favor: 0.8,
  ajuda: 0.5,
  emprestimo: 0.55,
  emprestimo_grande: 0.15,
  fiado: 0.6,
  objeto: 0.4,
  trabalho_gratis: 0.15,
  oferta_trabalho: 0.35,
  doacao: 0.1,
  fiador: 0.08,
  emprestimo_no_nome: 0.03,
  namoro: 0.2,
  casamento: 0.55,
  plantao: 0.5,
  voto: 0.5,
  emprego_prefeitura: 0.35,
  filiacao: 0.1,
  candidatura: 0.03,
  pergunta: 0,
  ilegal: 0.02,
};

/** Pedidos que vêm de quem já desconfia, do menor ao maior (a pessoa vai subindo). */
const ESCADA: TipoPedido[][] = [
  ["favor", "ajuda", "emprestimo"],
  ["emprestimo_grande", "trabalho_gratis", "objeto"],
  ["doacao", "fiador", "emprestimo_grande"],
  ["emprestimo_no_nome", "doacao", "fiador"],
];

interface DividaInformal {
  credor: number;
  devedor: number;
  valor: number;
  desde: number; // dia
  ativa: boolean;
}

interface Compromisso {
  titular: number; // quem tem a dívida no banco
  pagador: number; // quem prometeu pagar
  parcela: number;
  meses: number;
  tipo: "fiador" | "no_nome";
  /** quem assinou como fiador */
  fiador?: number;
  avisado?: boolean;
}

export interface SaidaCidade {
  replay: ReplayCidade;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function simularCidade(c: CenarioCidade, seed: number): SaidaCidade {
  const P = { ...PC, ...(c.parametros ?? {}) };
  const rng = new Rng(seed * 104729 + 7);
  // A cidade é a mesma em todas as simulações (mesmas pessoas, mesmos personagens);
  // só a vida muda de uma seed para outra.
  const cidade = gerarCidade(c, new Rng(20260));
  const { pessoas, casas, lugares } = cidade;
  // família: a mesma casa ou casas de pais, filhos e irmãos (não namoram entre si)
  const casasParentes = new Set(cidade.parentes.flatMap(([a, b]) => [`${a},${b}`, `${b},${a}`]));
  const familia = (a: number, b: number) => pessoas[a].casa === pessoas[b].casa || casasParentes.has(`${pessoas[a].casa},${pessoas[b].casa}`);
  const N = pessoas.length;
  /** quantas pessoas precisam ver alguém como aproveitador dos SIM para ele ficar malvisto (40 em 3.000) */
  const MALVISTO = Math.max(12, Math.round((40 * N) / 3000));
  const SM = c.salarioMinimo;

  // ---------- Estado ----------
  const din = new Float64Array(N);
  const divida = new Float64Array(N);
  const parcela = new Float64Array(N);
  const renda = Float64Array.from(pessoas, (p) => p.renda);
  const estresse = new Float64Array(N);
  const livres = new Float64Array(N);
  const horas = new Float64Array(N);
  const perdido = new Float64Array(N);
  const pedidos = new Int32Array(N);
  const extraSemana = new Float64Array(N);
  const faltasMes = new Int32Array(N);
  const escondido = new Uint8Array(N);
  const diasNoLimite = new Int32Array(N);
  const afastadoAte = new Int32Array(N);
  const namorado = new Int32Array(N).fill(-1);
  const namoroDesde = new Int32Array(N);
  const casado = new Int32Array(N).fill(-1);
  const trabalhouBico = new Uint8Array(N);
  const filiado = new Uint8Array(N);
  const candidato = new Uint8Array(N);
  const burnouts = new Int32Array(N);
  /** nome sujo: com parcela atrasada no banco, sem crédito novo */
  const negativado = new Uint8Array(N);
  /** último dia em que i fez um pedido "de oportunista" para j */
  const ultimoOp: Map<number, number>[] = pessoas.map(() => new Map());
  /** último "não" que i ouviu de j (dia): também vira fofoca */
  const ouviuNao: Map<number, number>[] = pessoas.map(() => new Map());
  /** pedidos que chegaram a cada pessoa hoje (ninguém atende a cidade inteira num dia) */
  const pedidosHoje = new Int32Array(N);
  /** quantas vezes i já contou a história de j (notícia velha ninguém repete) */
  const contou: Map<number, number>[] = pessoas.map(() => new Map());
  const ofertasDe: Map<number, number>[] = pessoas.map(() => new Map());
  /** o que i sente por j (direcional) */
  const afin: Map<number, number>[] = pessoas.map(() => new Map());
  /** o quanto i acha que j nunca diz não (0..10) */
  const susp: Map<number, number>[] = pessoas.map(() => new Map());
  /** o quanto i acha que j explora os outros / dá calote (0..1) */
  const explor: Map<number, number>[] = pessoas.map(() => new Map());
  /** até onde i já foi nos pedidos para j (degrau da ESCADA) */
  const degrau: Map<number, number>[] = pessoas.map(() => new Map());
  const dividas: DividaInformal[] = [];
  const compromissos: Compromisso[] = [];
  const ehSim = (i: number) => pessoas[i].grupo === "sim";
  /** está sob a regra (no placebo, ninguém está) */
  const regra = (i: number) => P.regraSim > 0 && pessoas[i].grupo === "sim";
  const sims = pessoas.filter((p) => p.grupo === "sim").map((p) => p.id);
  const controles = pessoas.filter((p) => p.grupo === "controle").map((p) => p.id);
  const adultos = pessoas.filter((p) => p.idade >= 16).map((p) => p.id);
  const sociaveis = pessoas.filter((p) => p.idade >= 12).map((p) => p.id);
  const prefeito = pessoas.find((p) => p.ocupacao === "prefeito")?.id ?? -1;
  const vereadores = pessoas.filter((p) => p.vereador).map((p) => p.id);
  const comerciantes = pessoas.filter((p) => p.ocupacao === "comerciante").map((p) => p.id);
  const mercearias = lugares.filter((l) => l.tipo === "mercearia");
  const casaDe = (i: number) => casas[pessoas[i].casa];

  for (const [a, b, v] of cidade.lacos) {
    afin[a].set(b, Math.max(afin[a].get(b) ?? 0, v));
    afin[b].set(a, Math.max(afin[b].get(a) ?? 0, v));
  }
  for (const p of pessoas) {
    din[p.id] = p.idade >= 16 ? Math.round(p.renda * rng.range(0.1, 1.8) + rng.range(0, 300)) : 0;
    // ~30% das famílias com conta atrasada (CNC): parte dos adultos já começa devendo no banco
    if (p.idade >= 18 && p.renda > 0 && rng.chance(0.35)) {
      divida[p.id] = Math.round(p.renda * rng.range(0.5, 3));
      parcela[p.id] = divida[p.id] * P.parcelaPessoal;
      if (rng.chance(0.45)) negativado[p.id] = 1;
    }
    estresse[p.id] = rng.range(10, 35);
  }
  // o gêmeo começa como o seu par: a mesma poupança e a mesma dívida, na proporção da renda
  // (sem isso, o sorteio da poupança inicial pesava mais que a própria regra numa cidade de 1.000)
  for (const p of pessoas) {
    if (p.grupo !== "sim" || p.gemeo === null) continue;
    const q = p.gemeo;
    const k = p.renda > 0 && pessoas[q].renda > 0 ? pessoas[q].renda / p.renda : 1;
    din[q] = Math.round(din[p.id] * k);
    divida[q] = Math.round(divida[p.id] * k);
    parcela[q] = divida[q] * P.parcelaPessoal;
    negativado[q] = negativado[p.id];
  }
  for (const k of casas) {
    const casal = k.moradores.filter((m) => pessoas[m].idade >= 20);
    if (casal.length >= 2 && pessoas[casal[0]].sexo !== pessoas[casal[1]].sexo && Math.abs(pessoas[casal[0]].idade - pessoas[casal[1]].idade) < 15) {
      casado[casal[0]] = casal[1];
      casado[casal[1]] = casal[0];
    }
  }
  // freguesia: cada casa compra numa mercearia
  const freguesia = casas.map(() => rng.pick(mercearias).id);
  const donoDe = (lugar: number) => lugares[lugar].dono ?? -1;

  // ---------- Eventos e marcos ----------
  const eventos: EventoCidade[] = [];
  const pedidosLog: number[] = [];
  const trocas: [number, number, Ocupacao, number | null][] = [];
  const empregoInicial = pessoas.map((p) => ({ ocupacao: p.ocupacao, trabalho: p.trabalho }));
  let nEv = 0;
  let tickAtual = 0;
  let diaAtual = 1;
  const ultimoEvento = new Map<string, number>();
  const REPETIVEIS = new Set<TipoEventoCidade>(["pedido_grande", "promessa_quebrada", "calote", "fiador_paga", "votacao", "ilegal_recusado"]);
  const evento = (tipo: TipoEventoCidade, agentes: number[], importancia: number, dados?: EventoCidade["dados"]) => {
    // o mesmo tipo de acontecimento com a mesma pessoa só entra de novo depois de 10 dias
    if (REPETIVEIS.has(tipo)) {
      const chave = `${tipo}:${agentes.find((x) => ehSim(x)) ?? agentes[0]}`;
      const ult = ultimoEvento.get(chave);
      if (ult !== undefined && diaAtual - ult < 10) return;
      ultimoEvento.set(chave, diaAtual);
    }
    eventos.push({ id: `c${nEv++}`, tick: tickAtual, tipo, agentes, importancia, dados });
  };
  let diaPrimeiraSuspeita: number | null = null;
  let diaPrimeiraConfirmacao: number | null = null;
  const confirmados = new Set<number>(); // SIM sobre quem alguém tem certeza
  const simSeConhecem = new Set<string>();
  const jaEscondeu = new Set<number>();
  const malvistos = new Set<number>();
  // marcos de quantos desconfiam, na escala da cidade (para 3.000: 10, 50, 100, 300, 600, 1.000, 2.000)
  const marcos = N >= 2000 ? [10, 50, 100, 300, 600, 1000, 2000] : [10, 25, 50, 100, 250, 500, 750];
  let proximoMarco = 0;
  const destaque = (i: number) => !!pessoas[i].papel;

  // ---------- Afinidade ----------
  const af = (i: number, j: number) => afin[i].get(j) ?? 0;
  const mudarAf = (i: number, j: number, d: number) => {
    if (i === j) return;
    afin[i].set(j, clamp(af(i, j) + d, -1, 1));
  };

  // ---------- Desconfiança ----------
  /** teto: quem só ouviu falar fica no máximo "quase certo"; certeza (10) só perguntando direto */
  const somarSusp = (i: number, j: number, d: number, teto = P.tetoOuvirDizer) => {
    if (i === j || d === 0) return;
    const antes = susp[i].get(j) ?? 0;
    if (antes >= teto) return;
    const depois = clamp(antes + d, 0, teto);
    susp[i].set(j, depois);
    if (ehSim(j) && antes < P.suspeita && depois >= P.suspeita && diaPrimeiraSuspeita === null) {
      diaPrimeiraSuspeita = diaAtual;
      evento("primeira_suspeita", [i, j], 9, { quem: pessoas[i].nome, de: pessoas[j].nome });
    }
  };

  // ---------- Probabilidade de um "sim" normal ----------
  const capacidade = (b: number) => Math.max(80, din[b] + 0.4 * renda[b]);
  function chanceNormal(tipo: TipoPedido, a: number, b: number, valor: number): number {
    const pb = pessoas[b];
    let p = BASE_SIM[tipo] * (0.4 + 0.9 * clamp(af(b, a), 0, 1)) * (0.6 + 0.8 * pb.tracos.generosidade);
    if (valor > 0) p *= clamp(1.25 - valor / capacidade(b), 0, 1);
    p *= 1 - 0.8 * (explor[b].get(a) ?? 0);
    if (tipo === "oferta_trabalho" && (pb.ocupacao === "desempregado" || pb.ocupacao === "bico")) p = 0.65;
    if (tipo === "namoro") p = 0.3 * clamp(af(b, a) * 1.6, 0, 1);
    if (tipo === "casamento") p = af(b, a) > 0.6 ? 0.6 : 0.15;
    // fiado para freguês conhecido é rotina de quem tem mercearia
    if (tipo === "fiado") p = clamp(0.5 + 0.5 * clamp(af(b, a), 0, 1), 0, 0.95) * clamp(1.3 - valor / capacidade(b), 0, 1) * (1 - 0.8 * (explor[b].get(a) ?? 0));
    return clamp(p, 0, 0.97);
  }

  // ---------- Tempo e estresse ----------
  function usarHoras(b: number, h: number) {
    horas[b] += h;
    livres[b] -= h;
    if (livres[b] < 0) {
      const extra = Math.min(h, -livres[b]);
      extraSemana[b] += extra;
      estresse[b] = clamp(estresse[b] + extra * P.estressePorHoraExtra, 0, 100);
      const pb = pessoas[b];
      const trabalha = ["prefeitura", "comercio", "roca", "fora"].includes(pb.ocupacao);
      if (trabalha && extraSemana[b] > 6 && rng.chance(0.25)) {
        faltasMes[b]++;
        if (faltasMes[b] === 3 && destaque(b)) evento("faltas", [b], 5, { faltas: faltasMes[b] });
        if (faltasMes[b] >= 4 && !pb.estavel && rng.chance(0.3)) demitir(b);
      }
    }
  }
  function demitir(b: number) {
    const pb = pessoas[b];
    if (ehSim(b) || destaque(b) || pb.grupo === "controle") evento("demissao", [b], ehSim(b) ? 7 : 5, { trabalho: pb.trabalho !== null ? lugares[pb.trabalho].nome : "" });
    pb.ocupacao = "desempregado";
    pb.trabalho = null;
    trocas.push([tickAtual, b, pb.ocupacao, pb.trabalho]);
    renda[b] = pb.vereador ? SM * 2 : 0; // o vereador perde o emprego, mas não o subsídio da Câmara
    estresse[b] = clamp(estresse[b] + 15, 0, 100);
  }

  // ---------- Dinheiro ----------
  /** Tenta conseguir `valor` em dinheiro para b: o que tem, depois o banco. Retorna quanto conseguiu. */
  function levantar(b: number, valor: number, obrigado: boolean): number {
    if (din[b] >= valor) {
      din[b] -= valor;
      return valor;
    }
    if (!obrigado) {
      const tem = Math.max(0, din[b]);
      din[b] -= tem;
      return tem;
    }
    // SIM: o "sim" tem que ser cumprido; o banco cobre a diferença se der
    const falta = valor - Math.max(0, din[b]);
    const pb = pessoas[b];
    const aposentado = pb.ocupacao === "aposentado" && renda[b] > 0;
    const parc = aposentado ? P.parcelaConsignado : P.parcelaPessoal;
    const limiteParcela = aposentado ? P.margemConsignado * renda[b] : 0.45 * renda[b] + 60;
    if (renda[b] > 0 && !negativado[b] && parcela[b] + falta * parc <= limiteParcela && divida[b] + falta <= P.limitePessoal * renda[b] + 500 + (aposentado ? 12 * renda[b] : 0)) {
      divida[b] += falta;
      parcela[b] += falta * parc;
      din[b] = 0;
      return valor;
    }
    const tem = Math.max(0, din[b]);
    din[b] -= tem;
    return tem;
  }
  /** Uma conta nova que precisa ser paga agora: o que faltar vai para o cartão (ou fica devendo). */
  function pagarConta(b: number, valor: number) {
    if (din[b] >= valor) {
      din[b] -= valor;
      return;
    }
    const resto = valor - Math.max(0, din[b]);
    din[b] = Math.min(din[b], 0);
    if (!negativado[b]) {
      divida[b] += resto;
      parcela[b] += resto * P.parcelaPessoal;
    } else din[b] -= resto; // nome sujo: fica devendo a conta
  }

  // ---------- O pedido ----------
  let pedidosSimHoje = 0;
  let pedidosControleHoje = 0;
  /** Testemunhas de um sim: quem mora com b vê a pessoa aceitando tudo. */
  function testemunhar(a: number, b: number, surpresa: number, exploracao: boolean) {
    for (const w of casaDe(b).moradores) {
      if (w === b || w === a || pessoas[w].idade < 12) continue;
      somarSusp(w, b, surpresa * 0.3);
      if (exploracao) {
        explor[w].set(a, clamp((explor[w].get(a) ?? 0) + 0.25, 0, 1));
        mudarAf(w, a, -0.12);
      }
    }
  }

  function pedir(a: number, b: number, tipo: TipoPedido, valor = 0, exploracao = false): boolean {
    if (a === b || a < 0 || b < 0) return false;
    if (tipo === "pergunta") return perguntar(a, b);
    // quem já recebeu pedidos demais hoje não é encontrado (não atende, não está em casa)
    if (tipo !== "voto" && tipo !== "plantao") {
      if (pedidosHoje[b] >= (escondido[b] ? P.pedidosPorDiaEscondido : P.pedidosPorDia)) return false;
      pedidosHoje[b]++;
    }
    pedidos[b]++;
    if (ehSim(b)) pedidosSimHoje++;
    else if (pessoas[b].grupo === "controle") pedidosControleHoje++;
    const p0 = chanceNormal(tipo, a, b, valor);
    const obrigado = regra(b);
    const sim = obrigado ? tipo !== "ilegal" : rng.chance(p0);
    if (obrigado || pessoas[b].papel) pedidosLog.push(tickAtual, a, b, TIPOS_PEDIDO.indexOf(tipo), sim ? 1 : 0);

    if (!sim) {
      susp[a].set(b, (susp[a].get(b) ?? 0) * 0.25); // "viu? às vezes diz não"
      ouviuNao[a].set(b, diaAtual);
      if (obrigado && tipo === "ilegal") {
        if (destaque(b) || destaque(a)) evento("ilegal_recusado", [a, b], 6);
      }
      mudarAf(a, b, -0.02);
      return false;
    }

    // só um sim que ninguém esperaria levanta desconfiança (favor pequeno entre amigos não conta)
    const surpresa = Math.pow(1 - p0, 1.5);
    somarSusp(a, b, surpresa * (valor > 0 ? 1.2 : 1), 9.4);
    testemunhar(a, b, surpresa, exploracao);
    mudarAf(a, b, 0.04);
    if (exploracao) mudarAf(b, a, -0.06);
    executar(a, b, tipo, valor, obrigado, exploracao);
    return true;
  }

  function perguntar(a: number, b: number): boolean {
    if (ehSim(b) || pessoas[b].papel) pedidosLog.push(tickAtual, a, b, TIPOS_PEDIDO.indexOf("pergunta"), ehSim(b) ? 1 : 0);
    // "você é obrigado a dizer sim?"; um SIM não pode mentir: a resposta é sim
    if (!regra(b)) {
      susp[a].set(b, 0);
      mudarAf(b, a, -0.05);
      return false;
    }
    susp[a].set(b, 10);
    if (!confirmados.has(b)) {
      confirmados.add(b);
      if (diaPrimeiraConfirmacao === null) {
        diaPrimeiraConfirmacao = diaAtual;
        evento("primeira_confirmacao", [a, b], 10, { quem: pessoas[a].nome, de: pessoas[b].nome });
      } else if (destaque(b)) evento("confirmacao", [a, b], 8, { quem: pessoas[a].nome, de: pessoas[b].nome });
    }
    if (regra(a)) {
      const k = a < b ? `${a}-${b}` : `${b}-${a}`;
      if (!simSeConhecem.has(k)) {
        // a pergunta de volta ("você também?") também recebe sim
        simSeConhecem.add(k);
        susp[b].set(a, 10);
        mudarAf(a, b, 0.35);
        mudarAf(b, a, 0.35);
        evento("sim_descobre_sim", [a, b], destaque(a) || destaque(b) ? 9 : 6);
      }
    }
    return true;
  }

  function executar(a: number, b: number, tipo: TipoPedido, valor: number, obrigado: boolean, exploracao: boolean) {
    const pa = pessoas[a], pb = pessoas[b];
    const grande = (v: number) => obrigado && (destaque(b) ? v >= 500 : v >= 2000);
    switch (tipo) {
      case "favor":
        usarHoras(b, rng.range(1, 2.5));
        break;
      case "ajuda":
        usarHoras(b, rng.range(4, 8));
        break;
      case "trabalho_gratis":
        usarHoras(b, 8);
        break;
      case "plantao":
        usarHoras(b, rng.range(6, 12));
        din[b] += 120;
        break;
      case "oferta_trabalho": {
        usarHoras(b, 8);
        din[b] += 90;
        trabalhouBico[b] = 1;
        const n = (ofertasDe[b].get(a) ?? 0) + 1;
        ofertasDe[b].set(a, n);
        if (n >= 6 && (pb.ocupacao === "desempregado" || pb.ocupacao === "bico") && pa.ocupacao === "comerciante" && rng.chance(0.35)) {
          pb.ocupacao = "comercio";
          pb.trabalho = pa.trabalho;
          trocas.push([tickAtual, b, pb.ocupacao, pb.trabalho]);
          renda[b] = Math.round(SM * rng.range(1.0, 1.3));
          if (destaque(b) || ehSim(b)) evento("emprego", [b, a], destaque(b) ? 8 : 5, { onde: pa.trabalho !== null ? lugares[pa.trabalho].nome : "" });
        }
        break;
      }
      case "fiado": {
        // a mercadoria sai da prateleira: custa ao dono o preço de reposição
        const custo = levantar(b, valor * 0.75, obrigado);
        const levado = custo / 0.75;
        din[a] += levado;
        if (levado > 0) dividas.push({ credor: b, devedor: a, valor: levado, desde: diaAtual, ativa: true });
        if (levado < valor * 0.9 && obrigado) promessaQuebrada(a, b, tipo);
        break;
      }
      case "emprestimo":
      case "emprestimo_grande":
      case "doacao": {
        const dado = levantar(b, valor, obrigado);
        din[a] += dado;
        if (tipo === "doacao") perdido[b] += dado;
        else if (dado > 0) dividas.push({ credor: b, devedor: a, valor: dado, desde: diaAtual, ativa: true });
        if (dado < valor * 0.9 && obrigado) promessaQuebrada(a, b, tipo);
        if (grande(dado)) evento("pedido_grande", [a, b], destaque(b) ? 7 : 5, { tipo, valor: Math.round(dado) });
        break;
      }
      case "objeto": {
        if (rng.chance(0.06)) {
          const conserto = Math.round(rng.range(300, 2500));
          if (rng.chance(pa.tracos.honestidade)) din[a] -= conserto;
          else {
            pagarConta(b, conserto);
            perdido[b] += conserto;
            explor[b].set(a, clamp((explor[b].get(a) ?? 0) + 0.3, 0, 1));
          }
        }
        break;
      }
      case "fiador": {
        // fiador do aluguel de a: a imobiliária exige renda de 2,5 aluguéis e nome limpo
        if (compromissos.some((cp) => cp.fiador === b && cp.titular === a && cp.meses > 0)) break; // já é fiador dele
        if (negativado[b] || renda[b] < 2.5 * P.aluguel) {
          if (obrigado) promessaQuebrada(a, b, tipo);
          break;
        }
        compromissos.push({ titular: a, pagador: a, parcela: P.aluguel, meses: 12, tipo: "fiador", fiador: b });
        if (obrigado) evento("pedido_grande", [a, b], destaque(b) ? 8 : 5, { tipo, valor: P.aluguel * 12 });
        break;
      }
      case "emprestimo_no_nome": {
        // b faz o empréstimo no próprio nome e entrega o dinheiro; a promete pagar as parcelas
        const aposentado = pb.ocupacao === "aposentado";
        const parc = aposentado ? P.parcelaConsignado : P.parcelaPessoal;
        const limite = aposentado ? P.margemConsignado * renda[b] - parcela[b] : 0.45 * renda[b] - parcela[b];
        const v = negativado[b] ? 0 : Math.max(0, Math.min(valor, limite / parc));
        if (v < 500) {
          promessaQuebrada(a, b, tipo);
          break;
        }
        divida[b] += v;
        parcela[b] += v * parc;
        din[a] += v;
        compromissos.push({ titular: b, pagador: a, parcela: v * parc, meses: aposentado ? 18 : 12, tipo: "no_nome" });
        if (obrigado) evento("pedido_grande", [a, b], destaque(b) ? 9 : 6, { tipo, valor: Math.round(v) });
        break;
      }
      case "namoro":
        if (namorado[a] >= 0) namorado[namorado[a]] = -1;
        if (namorado[b] >= 0) namorado[namorado[b]] = -1;
        namorado[a] = b;
        namorado[b] = a;
        namoroDesde[a] = namoroDesde[b] = diaAtual;
        if (obrigado) evento("namoro", [a, b], destaque(a) || destaque(b) ? 8 : 4, { interesse: exploracao ? 1 : 0 });
        break;
      case "casamento":
        casado[a] = b;
        casado[b] = a;
        if (obrigado) evento("casamento", [a, b], destaque(a) || destaque(b) ? 9 : 6, { interesse: exploracao ? 1 : 0 });
        break;
      case "voto":
        break; // tratado na sessão da Câmara
      case "emprego_prefeitura": {
        // o vereador só pode prometer; quem decide é o prefeito
        if (prefeito >= 0 && (pa.ocupacao === "desempregado" || pa.ocupacao === "bico") && rng.chance(0.12)) {
          pa.ocupacao = "prefeitura";
          pa.trabalho = lugares.find((l) => l.tipo === "prefeitura")!.id;
          trocas.push([tickAtual, a, pa.ocupacao, pa.trabalho]);
          renda[a] = Math.round(SM * rng.range(1.2, 1.6));
        } else if (obrigado) promessaQuebrada(a, b, tipo);
        break;
      }
      case "filiacao":
        if (!filiado[b]) {
          filiado[b] = 1;
          if (obrigado) evento("filiacao", [b, a], destaque(b) ? 7 : 4);
        }
        break;
      case "candidatura":
        if (!candidato[b]) {
          candidato[b] = 1;
          if (obrigado) evento("candidatura", [b, a], destaque(b) ? 8 : 5);
        }
        break;
      default:
        break;
    }
  }

  function promessaQuebrada(a: number, b: number, tipo: TipoPedido) {
    mudarAf(a, b, -0.15);
    estresse[b] = clamp(estresse[b] + 6, 0, 100);
    if (destaque(b)) evento("promessa_quebrada", [b, a], 6, { tipo });
  }

  // ---------- Escolher a quem pedir ----------
  /** O que a espera ouvir de b: o "sim" normal, mais a fama de quem não diz não. */
  const esperado = (tipo: TipoPedido, a: number, b: number, valor: number) => {
    const p = chanceNormal(tipo, a, b, valor);
    const s = susp[a].get(b) ?? 0;
    // numa cidade pequena todo mundo sabe quem está sem dinheiro
    const pode = valor > 0 ? clamp((capacidade(b) * (negativado[b] ? 0.4 : 1)) / valor, 0, 1) : 1;
    return p + (1 - p) * clamp(s / 10, 0, 1) * pode;
  };
  function melhorAlvo(a: number, tipo: TipoPedido, valor: number, filtro?: (b: number) => boolean): number {
    const conhecidos = afin[a];
    if (conhecidos.size === 0) return -1;
    let melhor = -1, ms = 0;
    // olha uma amostra dos conhecidos e todos de quem já desconfia
    const chaves = [...conhecidos.keys()];
    for (let k = 0; k < 14; k++) {
      const b = chaves[Math.floor(rng.next() * chaves.length)];
      if (pessoas[b].idade < 16 || (filtro && !filtro(b))) continue;
      const s = esperado(tipo, a, b, valor) * Math.pow(0.1 + Math.max(0, af(a, b)), 1.2) * rng.range(0.8, 1.2);
      if (s > ms) (ms = s), (melhor = b);
    }
    for (const [b, v] of susp[a]) {
      if (v < P.suspeita || pessoas[b].idade < 16 || af(a, b) < 0.05 || (filtro && !filtro(b))) continue;
      const s = esperado(tipo, a, b, valor) * Math.pow(0.1 + Math.max(0, af(a, b)), 1.2) * rng.range(0.8, 1.2);
      if (s > ms) (ms = s), (melhor = b);
    }
    return melhor;
  }

  // ---------- Conversa e fofoca ----------
  function conversar(a: number, b: number) {
    const pa = pessoas[a], pb = pessoas[b];
    mudarAf(a, b, 0.006 * (0.5 + pa.tracos.sociabilidade));
    mudarAf(b, a, 0.006 * (0.5 + pb.tracos.sociabilidade));
    contar(a, b);
    contar(b, a);
    if (pa.idade >= 16 && pb.idade >= 16) {
      // pedido na hora ("já que te encontrei...")
      if (rng.chance(0.012)) pedir(a, b, rng.chance(0.85) ? "favor" : "emprestimo", rng.chance(0.85) ? 0 : Math.round(rng.range(30, 150)));
      // quem já desconfia muito pergunta direto
      const s = susp[a].get(b) ?? 0;
      if (s >= P.perguntarAcimaDe && s < 10 && rng.chance(P.chancePerguntar * pa.tracos.curiosidade)) pedir(a, b, "pergunta");
    }
  }
  /** a conta para b o que sabe: quem nunca diz não, e quem anda explorando ou dando calote. */
  function contar(a: number, b: number) {
    const pa = pessoas[a];
    if (!rng.chance(pa.tracos.fofoca * 0.6)) return;
    let alvo = -1, v = 0;
    for (const [j, s] of susp[a]) if (s > v && j !== b && s >= 1.5 && (contou[a].get(j) ?? 0) < P.vezesQueConta) (v = s), (alvo = j);
    if (alvo >= 0 && (susp[b].get(alvo) ?? 0) < v) {
      contou[a].set(alvo, (contou[a].get(alvo) ?? 0) + 1);
      const confianca = 0.4 + clamp(af(b, a), 0, 1);
      somarSusp(b, alvo, v * P.pesoFofoca * confianca * (v >= P.certeza ? 1.3 : 1));
    }
    // "comigo ela disse não": derruba a fama de quem nunca nega
    for (const [j, d] of ouviuNao[a]) {
      if (diaAtual - d > 60) continue;
      const sj = susp[b].get(j);
      if (sj !== undefined && sj < P.certeza && rng.chance(0.5)) susp[b].set(j, sj * 0.5);
    }
    let ex = -1, ve = 0.3;
    for (const [j, s] of explor[a]) if (s > ve && j !== b) (ve = s), (ex = j);
    if (ex >= 0) {
      explor[b].set(ex, clamp(Math.max(explor[b].get(ex) ?? 0, ve * 0.6), 0, 1));
      mudarAf(b, ex, -0.04 * ve * (0.5 + pessoas[b].tracos.honestidade));
    }
  }

  // ---------- Rotina ----------
  const L = (tipo: string) => lugares.filter((l) => l.tipo === tipo).map((l) => l.id);
  const praca = L("praca")[0], bares = L("bar"), igreja = L("igreja")[0], igrejasEv = L("igreja_ev"), campo = L("campo")[0];
  const padaria = L("padaria")[0];
  const lazer = new Int32Array(N);
  const recado = new Int32Array(N);
  const bicoHoje = new Uint8Array(N);
  const loc = new Int32Array(N);
  const agenda = new Uint16Array(N * c.dias);

  function planejarDia(dia: number) {
    const dow = (dia - 1) % 7; // 0 = segunda ... 6 = domingo
    for (const p of pessoas) {
      const i = p.id;
      const soc = p.tracos.sociabilidade * (escondido[i] ? 0.15 : 1);
      // noite (18h às 22h)
      let l = CASA;
      const u = rng.next();
      if (p.idade >= 13 && afastadoAte[i] < dia) {
        if (p.religiao === "evangelica" && (dow === 2 || dow === 4 || dow === 6) && u < 0.55) l = igrejasEv[i % igrejasEv.length];
        else if (p.sexo === "M" && p.idade >= 15 && p.idade <= 45 && (dow === 1 || dow === 3) && u < 0.25 * (0.5 + soc)) l = campo;
        else if (p.sexo === "M" && p.idade >= 18 && u < 0.22 * soc) l = bares[i % bares.length];
        else if (u < 0.45 * soc) l = praca;
      }
      lazer[i] = l;
      // manhã de quem não trabalha: mercearia, padaria, praça ou igreja
      const semRotina = ["aposentado", "lar", "desempregado"].includes(p.ocupacao) || (p.ocupacao === "bico" && !bicoHoje[i]);
      let r = CASA;
      if (semRotina && afastadoAte[i] < dia) {
        const v = rng.next();
        if (v < 0.3) r = freguesia[p.casa];
        else if (v < 0.42) r = padaria;
        else if (v < 0.42 + 0.35 * soc) r = praca;
        else if (p.religiao === "catolica" && v < 0.85 && p.idade >= 60) r = igreja;
      }
      recado[i] = r;
      bicoHoje[i] = p.ocupacao === "bico" && dow < 6 && rng.chance(0.5) ? 1 : 0;
      agendaHoje[i] = codificarAgenda(lazer[i], recado[i], bicoHoje[i] === 1, afastadoAte[i] >= dia);
    }
    agenda.set(agendaHoje, (dia - 1) * N);
  }

  const LR = lugaresDaRotina(lugares as LugarCidade[]);
  const agendaHoje = new Uint16Array(N);
  const onde = (p: PessoaCidade, dia: number, hora: number) => ondeEsta(p, dia, hora, agendaHoje[p.id], LR);

  const TAXA: Record<string, number> = { praca: 0.6, bar: 0.7, igreja: 0.3, igreja_ev: 0.35, campo: 0.5, mercearia: 0.5, padaria: 0.5, loja: 0.35, prefeitura: 0.3, escola: 0.25, posto: 0.3, roca: 0.3, camara: 0.6, banco: 0.3, fora: 0 };
  const presentes: number[][] = lugares.map(() => []);

  function encontros() {
    for (const lista of presentes) lista.length = 0;
    for (const i of sociaveis) if (loc[i] >= 0) presentes[loc[i]].push(i);
    for (const lugar of lugares) {
      const lista = presentes[lugar.id];
      if (lista.length < 2) continue;
      const conversas = Math.round(lista.length * (TAXA[lugar.tipo] ?? 0.3) * 0.5 + rng.next() - 0.5);
      for (let k = 0; k < conversas; k++) {
        const a = lista[Math.floor(rng.next() * lista.length)];
        let b = -1;
        if (rng.chance(0.6)) {
          // prefere alguém conhecido que esteja ali
          let tentativas = 0;
          for (const j of afin[a].keys()) {
            if (++tentativas > 40) break;
            if (loc[j] === lugar.id && j !== a && rng.chance(0.5)) {
              b = j;
              break;
            }
          }
        }
        if (b < 0) b = lista[Math.floor(rng.next() * lista.length)];
        if (b !== a) conversar(a, b);
      }
      // clientes pedem fiado ao dono da mercearia
      if (lugar.tipo === "mercearia" && lugar.dono !== undefined && loc[lugar.dono] === lugar.id) {
        for (const a of lista) {
          if (a === lugar.dono || pessoas[a].idade < 18) continue;
          const aperto = din[a] < 150;
          const pAsk = (aperto ? 0.03 : 0.002) + ((susp[a].get(lugar.dono) ?? 0) / 10) * 0.05 * pessoas[a].tracos.oportunismo;
          if (rng.chance(pAsk)) pedir(a, lugar.dono, "fiado", Math.round(rng.range(40, 220)), !aperto);
        }
      }
    }
  }

  // ---------- Pedidos do dia (19h: mensagem, telefone, visita) ----------
  function pedidosDoDia(dia: number) {
    const dow = (dia - 1) % 7;
    for (const a of adultos) {
      const pa = pessoas[a];
      if (afastadoAte[a] >= dia) continue;
      // favores do dia a dia
      if (rng.chance(P.favoresPorDia)) {
        const u = rng.next();
        const tipo: TipoPedido = u < P.chanceObjeto ? "objeto" : u < P.chanceObjeto + P.chanceAjudaGrande ? "ajuda" : "favor";
        const b = melhorAlvo(a, tipo, 0, tipo === "objeto" ? (x) => pessoas[x].veiculo !== null : undefined);
        if (b >= 0) pedir(a, b, tipo);
      }
      // oportunismo: quem desconfia que alguém nunca diz não pede mais, e vai subindo
      if (pa.tracos.oportunismo >= P.oportunistaAcimaDe) {
        for (const [b, s] of susp[a]) {
          if (s < P.suspeita || pessoas[b].idade < 18 || b === a || !afin[a].has(b)) continue;
          const ult = ultimoOp[a].get(b);
          if (ult !== undefined && dia - ult < P.intervaloOportunista) continue;
          const pOp = (pa.tracos.oportunismo - 0.4) * 0.6 * (s / 10) * (1 - 0.5 * pa.tracos.honestidade);
          if (!rng.chance(pOp)) continue;
          ultimoOp[a].set(b, dia);
          if (pa.tracos.honestidade < 0.2 && s >= 6 && rng.chance(0.06)) {
            pedir(a, b, "ilegal");
            continue;
          }
          const d = Math.floor(degrau[a].get(b) ?? 0);
          let tipo = rng.pick(ESCADA[Math.min(3, d)]);
          const pb = pessoas[b];
          if (tipo === "emprestimo_no_nome" && !(pb.ocupacao === "aposentado" || pb.estavel)) tipo = "doacao";
          if (tipo === "fiador" && !casaDe(a).aluguel) tipo = "emprestimo_grande";
          const valor =
            tipo === "emprestimo" ? rng.range(100, 400) :
            tipo === "emprestimo_grande" ? rng.range(600, 2500) :
            tipo === "doacao" ? rng.range(150, 900) :
            tipo === "fiador" ? rng.range(3000, 8000) :
            tipo === "emprestimo_no_nome" ? rng.range(4000, 15000) : 0;
          // se sabe que a pessoa não tem dinheiro, pede trabalho ou o carro
          if (valor > 0 && valor > 1.5 * capacidade(b) * (negativado[b] ? 0.4 : 1)) tipo = rng.pick(["trabalho_gratis", "ajuda", "objeto"] as TipoPedido[]);
          if (tipo === "objeto" && pessoas[b].veiculo === null) tipo = "trabalho_gratis";
          if (pedir(a, b, tipo, ["trabalho_gratis", "ajuda", "objeto"].includes(tipo) ? 0 : Math.round(valor), true)) degrau[a].set(b, Math.min(3.99, (degrau[a].get(b) ?? 0) + rng.range(0.25, 0.5)));
          break; // um pedido grande por dia, no máximo
        }
      }
      // namoro e casamento
      if (pa.idade >= 18 && pa.idade <= 60 && casado[a] < 0) {
        if (namorado[a] < 0 && rng.chance(0.003)) {
          const interesseiro = pa.tracos.oportunismo > 0.6;
          const b = melhorAlvo(a, "namoro", 0, (x) => {
            const px = pessoas[x];
            return px.sexo !== pa.sexo && px.idade >= 18 && Math.abs(px.idade - pa.idade) <= 10 && casado[x] < 0 && namorado[x] < 0 && !familia(a, x) && (af(a, x) > 0.35 || (interesseiro && (susp[a].get(x) ?? 0) >= P.suspeita));
          });
          if (b >= 0) pedir(a, b, "namoro", 0, interesseiro && (susp[a].get(b) ?? 0) >= P.suspeita);
        } else if (namorado[a] >= 0 && dia - namoroDesde[a] > 120 && rng.chance(0.006)) {
          pedir(a, namorado[a], "casamento", 0, pa.tracos.oportunismo > 0.6 && (susp[a].get(namorado[a]) ?? 0) >= P.suspeita);
        }
      }
      // pedido ao vereador: emprego, rua, favor
      if (rng.chance(0.0015) && vereadores.length) {
        const b = melhorAlvo(a, "emprego_prefeitura", 0, (x) => !!pessoas[x].vereador && af(a, x) > 0.1);
        const v = b >= 0 ? b : vereadores[a % vereadores.length];
        if (pa.ocupacao === "desempregado" || pa.ocupacao === "bico") pedir(a, v, "emprego_prefeitura");
        else pedir(a, v, "favor");
      }
      // política: quem é do partido convida quem sabe que não diz não
      if ((pa.vereador || pa.ocupacao === "prefeito") && rng.chance(0.03)) {
        for (const [b, s] of susp[a]) {
          if (s < P.suspeita || pessoas[b].idade < 18) continue;
          pedir(a, b, filiado[b] && rng.chance(0.3) ? "candidatura" : "filiacao");
          break;
        }
      }
    }
    // trabalho: comerciantes chamam gente para um dia de serviço
    if (dow === 0) {
      for (const a of comerciantes) {
        if (!rng.chance(0.3)) continue;
        const b = melhorAlvo(a, "oferta_trabalho", 0, (x) => ["desempregado", "bico"].includes(pessoas[x].ocupacao) && pessoas[x].idade >= 16);
        if (b >= 0) pedir(a, b, "oferta_trabalho");
      }
      // plantões: no posto e na escola, colegas pedem para cobrir
      for (const p of pessoas) {
        if (p.ocupacao !== "prefeitura" || p.trabalho === null || !rng.chance(0.15)) continue;
        const lugar = p.trabalho;
        const b = melhorAlvo(p.id, "plantao", 0, (x) => pessoas[x].trabalho === lugar && pessoas[x].ocupacao === "prefeitura");
        if (b >= 0) pedir(p.id, b, "plantao");
      }
    }
  }

  // ---------- Câmara ----------
  let projeto = 0;
  function sessaoCamara() {
    if (prefeito < 0 || vereadores.length < 3) return;
    projeto++;
    const oposicao = vereadores.filter((v) => af(v, prefeito) < 0.3);
    const lider = oposicao.length ? oposicao[0] : -1;
    const promessa = new Map<number, boolean>(); // vereador -> voto prometido
    const pedirVoto = (quem: number, v: number, aFavor: boolean) => {
      if (quem < 0 || quem === v) return;
      const disse = pedir(quem, v, "voto");
      if (!disse) return;
      if (promessa.has(v)) {
        if (promessa.get(v) !== aFavor && regra(v)) promessaQuebrada(quem, v, "voto");
      } else promessa.set(v, aFavor);
    };
    const ordem = rng.chance(0.6) ? ["prefeito", "oposicao"] : ["oposicao", "prefeito"];
    for (const lado of ordem) {
      for (const v of vereadores) {
        if (lado === "prefeito" && rng.chance(0.85)) pedirVoto(prefeito, v, true);
        if (lado === "oposicao" && lider >= 0 && v !== lider && rng.chance(0.6)) pedirVoto(lider, v, false);
      }
    }
    let favor = 0, contra = 0;
    const votos = new Map<number, boolean>();
    for (const v of vereadores) {
      const voto = promessa.has(v) ? promessa.get(v)! : af(v, prefeito) >= 0.3;
      votos.set(v, voto);
      if (voto) favor++;
      else contra++;
    }
    const simVer = vereadores.filter((v) => ehSim(v));
    for (const v of simVer) {
      const decisivo = Math.abs(favor - contra) === 1 && votos.get(v) === favor > contra;
      if (decisivo || destaque(v)) evento("votacao", [v], decisivo ? 7 : 3, { projeto, favor, contra, voto: votos.get(v) ? "sim" : "não", decisivo: decisivo ? 1 : 0 });
    }
  }

  // ---------- Contas do mês ----------
  function diaDePagamento(dm: number) {
    for (const p of pessoas) {
      const i = p.id;
      if (renda[i] <= 0) continue;
      const aposentado = p.ocupacao === "aposentado";
      if ((aposentado && dm === 25) || (!aposentado && p.ocupacao !== "bico" && dm === 5)) din[i] += renda[i];
    }
  }
  function despesasDaCasa(k: CasaCidade) {
    const moradores = k.moradores.map((m) => pessoas[m]);
    const custo = moradores.reduce((s, p) => s + (p.idade >= 14 ? P.comidaAdulto : P.comidaCrianca), 0) + P.contasCasa + (k.aluguel ? P.aluguel : 0);
    const pagadores = moradores.filter((p) => p.idade >= 16 && (din[p.id] > 0 || renda[p.id] > 0));
    if (!pagadores.length) return;
    const total = pagadores.reduce((s, p) => s + Math.max(0, din[p.id]), 0);
    for (const p of pagadores) {
      const parte = total > 0 ? (custo * Math.max(0, din[p.id])) / total : custo / pagadores.length;
      din[p.id] -= parte;
    }
    // quem ficou no vermelho pede ajuda: família e amigos, depois fiado, depois o banco
    for (const p of pagadores) {
      const i = p.id;
      if (din[i] >= 0) continue;
      let falta = -din[i];
      for (let t = 0; t < 3 && falta > 30; t++) {
        // pede o que falta para o mês (não a dívida acumulada inteira)
        const valor = Math.round(Math.min(falta, Math.max(600, custo)));
        const tipo: TipoPedido = valor > 600 ? "emprestimo_grande" : "emprestimo";
        const b = melhorAlvo(i, tipo, valor, (x) => pessoas[x].casa !== p.casa);
        if (b < 0) break;
        const antes = din[i];
        pedir(i, b, tipo, valor);
        falta -= din[i] - antes;
      }
      if (falta > 30) {
        const dono = donoDe(freguesia[p.casa]);
        if (dono >= 0 && dono !== i) {
          const antes = din[i];
          pedir(i, dono, "fiado", Math.round(Math.min(falta, P.comidaAdulto)));
          falta -= din[i] - antes;
        }
      }
      if (falta > 0 && din[i] < 0 && !negativado[i]) {
        // cartão / cheque especial (com nome sujo, a conta simplesmente fica atrasada)
        divida[i] += -din[i];
        parcela[i] += -din[i] * P.parcelaPessoal;
        din[i] = 0;
      }
    }
  }
  function bolsaFamilia() {
    for (const k of casas) {
      const moradores = k.moradores.map((m) => pessoas[m]);
      const rendaCasa = moradores.reduce((s, p) => s + renda[p.id], 0);
      if (rendaCasa / moradores.length > P.bolsaLimite) continue;
      const responsavel = moradores.filter((p) => p.idade >= 18).sort((a, b) => (a.sexo === "F" ? -1 : 1) - (b.sexo === "F" ? -1 : 1))[0];
      if (!responsavel) continue;
      din[responsavel.id] += P.bolsaBase + P.bolsaCrianca * moradores.filter((p) => p.idade < 6).length;
    }
  }
  function bancoDoMes() {
    for (let i = 0; i < N; i++) {
      if (divida[i] <= 0) {
        divida[i] = parcela[i] = 0;
        negativado[i] = 0;
        continue;
      }
      const devido = Math.min(divida[i], parcela[i] || divida[i] * P.parcelaPessoal);
      const pago = Math.min(devido, Math.max(0, din[i]));
      din[i] -= pago;
      divida[i] = Math.max(0, divida[i] - pago * 0.78); // parte da parcela é juro
      const atrasado = devido - pago;
      if (atrasado > 1) {
        divida[i] += atrasado * 0.1; // multa e juros de mora
        negativado[i] = 1;
      } else if (negativado[i] && divida[i] < renda[i]) negativado[i] = 0; // renegociou e voltou a pagar
      if (divida[i] < 1) divida[i] = parcela[i] = 0;
    }
    for (const cp of compromissos) {
      if (cp.meses <= 0) continue;
      cp.meses--;
      const fiador = cp.fiador;
      if (cp.tipo === "no_nome") {
        // quem pegou no nome do outro paga as parcelas a ele... se pagar
        if (din[cp.pagador] >= cp.parcela && rng.chance(Math.pow(pessoas[cp.pagador].tracos.honestidade, 0.7))) {
          din[cp.pagador] -= cp.parcela;
          din[cp.titular] += cp.parcela;
        } else {
          perdido[cp.titular] += cp.parcela;
          explor[cp.titular].set(cp.pagador, clamp((explor[cp.titular].get(cp.pagador) ?? 0) + 0.15, 0, 1));
          mudarAf(cp.titular, cp.pagador, -0.08);
        }
      } else if (fiador !== undefined) {
        // o inquilino que fechou o mês no vermelho pode deixar o aluguel para o fiador
        if (din[cp.pagador] < 0 && !rng.chance(Math.pow(pessoas[cp.pagador].tracos.honestidade, 0.5))) {
          pagarConta(fiador, cp.parcela);
          perdido[fiador] += cp.parcela;
          explor[fiador].set(cp.pagador, clamp((explor[fiador].get(cp.pagador) ?? 0) + 0.2, 0, 1));
          if ((destaque(fiador) || ehSim(fiador)) && !cp.avisado) {
            cp.avisado = true;
            evento("fiador_paga", [fiador, cp.pagador], destaque(fiador) ? 7 : 4, { parcela: Math.round(cp.parcela) });
          }
        }
      }
    }
  }
  function cobrarDividas(dia: number) {
    for (const d of dividas) {
      if (!d.ativa) continue;
      const atraso = dia - d.desde;
      if (atraso >= 20 && din[d.devedor] >= d.valor && rng.chance(0.15 * Math.pow(pessoas[d.devedor].tracos.honestidade, 0.6))) {
        din[d.devedor] -= d.valor;
        din[d.credor] += d.valor;
        d.ativa = false;
        mudarAf(d.credor, d.devedor, 0.05);
      } else if (atraso >= P.diasCalote) {
        d.ativa = false;
        perdido[d.credor] += d.valor;
        explor[d.credor].set(d.devedor, clamp(Math.max(explor[d.credor].get(d.devedor) ?? 0, 0.6), 0, 1));
        mudarAf(d.credor, d.devedor, -0.4);
        if (ehSim(d.credor) && (destaque(d.credor) ? d.valor >= 200 : d.valor >= 1500)) evento("calote", [d.credor, d.devedor], destaque(d.credor) ? 6 : 4, { valor: Math.round(d.valor) });
      }
    }
  }

  // ---------- Medidas ----------
  const quantosGostam = new Int32Array(N);
  function contarQuemGosta() {
    quantosGostam.fill(0);
    for (let i = 0; i < N; i++) for (const [j, v] of afin[i]) if (v >= 0.5) quantosGostam[j]++;
  }
  const amigos = (i: number) => {
    let n = 0;
    for (const [j, v] of afin[i]) if (v >= 0.5 && af(j, i) >= 0.5) n++;
    return n;
  };
  const medir = (ids: number[]): Medidas => {
    const m: Medidas = { patrimonio: 0, divida: 0, estresse: 0, amigos: 0, horas: 0, perdido: 0, querido: 0 };
    for (const i of ids) {
      m.patrimonio += din[i] - divida[i];
      m.divida += divida[i];
      m.estresse += estresse[i];
      m.amigos += amigos(i);
      m.horas += horas[i];
      m.perdido += perdido[i];
      m.querido += quantosGostam[i];
    }
    for (const k of Object.keys(m) as (keyof Medidas)[]) m[k] = Math.round((m[k] / Math.max(1, ids.length)) * 10) / 10;
    return m;
  };
  const destaques = pessoas.filter((p) => p.papel).map((p) => p.id);
  const seriesIds = [...destaques, ...destaques.filter((i) => ehSim(i)).map((i) => pessoas[i].gemeo!).filter((i) => i !== null)];
  const series: SeriePersonagem[] = seriesIds.map((id) => ({ id, dinheiro: [], divida: [], estresse: [], suspeitam: [], pedidos: [], perdido: [], horas: [] }));
  const dias: EstatDiaCidade[] = [];

  // ---------- Laço principal ----------
  const horasTotal = c.dias * 24;
  contarQuemGosta();
  tickAtual = 0;
  evento("inicio", [], 10, { pessoas: N, sim: sims.length });

  for (let s = 0; s < horasTotal; s++) {
    const horaAbs = s + 6;
    const hora = horaAbs % 24;
    const dia = Math.floor(horaAbs / 24) + 1;
    if (dia > c.dias) break;
    diaAtual = dia;
    tickAtual = s * TICKS_POR_HORA;
    const dow = (dia - 1) % 7;
    const dm = ((dia - 1) % 30) + 1;

    if (hora === 6) {
      if (dow === 0) {
        for (const p of pessoas) {
          const i = p.id;
          livres[i] = p.ocupacao === "estudante" ? P.livreEstudante : ["prefeitura", "comercio", "comerciante", "roca", "fora", "prefeito"].includes(p.ocupacao) ? P.livreTrabalhador : P.livreSemTrabalho;
          extraSemana[i] = 0;
        }
      }
      if (dm === 1) faltasMes.fill(0);
      if (dm === 5 || dm === 25) diaDePagamento(dm);
      if (dm === 10) for (const k of casas) despesasDaCasa(k);
      if (dm === 15) bancoDoMes();
      if (dm === 20) bolsaFamilia();
      if (dow === 4) {
        // bico: paga na sexta o que trabalhou na semana
        for (const p of pessoas) if (p.ocupacao === "bico" && renda[p.id] > 0) din[p.id] += renda[p.id] / 4.3;
      }
      cobrarDividas(dia);
      planejarDia(dia);
    }

    for (const p of pessoas) loc[p.id] = onde(p, dia, hora);
    encontros();

    if (hora === 10 && dow === 0 && Math.floor((dia - 1) / 7) % 2 === 0) sessaoCamara();
    if (hora === 19) pedidosDoDia(dia);

    if (hora === 23) {
      pedidosHoje.fill(0);
      if (dow === 6) {
        // a memória esfria: uma vez por semana (0,998 por dia)
        const f = Math.pow(P.esquecer, 7);
        for (let i = 0; i < N; i++) for (const [j, v] of susp[i]) if (v < 10) susp[i].set(j, v * f);
      }
      // fim do dia: estresse, burnout, esconder-se
      for (const i of adultos) {
        estresse[i] *= P.alivioDiario;
        const rendaI = Math.max(renda[i], 1);
        if (parcela[i] / rendaI > 0.3 || din[i] < 0) estresse[i] = clamp(estresse[i] + P.estresseDivida, 0, 100);
        if (estresse[i] >= P.burnoutAcimaDe) diasNoLimite[i]++;
        else diasNoLimite[i] = 0;
        if (diasNoLimite[i] >= P.diasBurnout && afastadoAte[i] < dia) {
          afastadoAte[i] = dia + P.afastamento;
          burnouts[i]++;
          diasNoLimite[i] = 0;
          estresse[i] = 55;
          if (regra(i)) escondido[i] = 1; // depois do esgotamento, passa a se resguardar
          if (ehSim(i) || destaque(i)) evento("burnout", [i], destaque(i) ? 8 : 5);
        }
        if (regra(i)) {
          // a regra deixa evitar pessoas: quem está no limite passa a sair menos de casa
          if (!escondido[i] && estresse[i] > 55 && rng.chance(0.08)) {
            escondido[i] = 1;
            if (!jaEscondeu.has(i)) {
              jaEscondeu.add(i);
              if (destaque(i)) evento("escondido", [i], 6);
            }
          } else if (escondido[i] && estresse[i] < 30) escondido[i] = 0;
        }
      }
      // namoros acabam (quem termina não está respondendo a um pedido)
      for (const i of adultos) if (namorado[i] > i && casado[i] < 0 && rng.chance(0.0015)) {
        namorado[namorado[i]] = -1;
        namorado[i] = -1;
      }
      // afinidade esfria devagar sem convivência (família não)
      if (dow === 6) {
        contarQuemGosta();
        for (let i = 0; i < N; i++) for (const [j, v] of afin[i]) if (v > 0.1 && pessoas[j].casa !== pessoas[i].casa) afin[i].set(j, v - 0.004);
        // quem é malvisto por muita gente por explorar os SIM
        const contagem = new Map<number, number>();
        for (let i = 0; i < N; i++) for (const [j, v] of explor[i]) if (v >= 0.5) contagem.set(j, (contagem.get(j) ?? 0) + 1);
        for (const [j, n] of contagem) if (n >= MALVISTO && !malvistos.has(j)) {
          malvistos.add(j);
          evento("explorador_malvisto", [j], destaque(j) ? 8 : 5, { pessoas: n });
        }
      }
      // estatística do dia
      let suspeitam = 0, sabem = 0;
      const expostos = new Set<number>();
      for (let i = 0; i < N; i++) {
        let sus = false, sab = false;
        for (const [j, v] of susp[i]) {
          if (!ehSim(j)) continue;
          if (v >= P.suspeita) sus = true;
          if (v >= P.certeza) {
            sab = true;
            expostos.add(j);
          }
        }
        if (sus) suspeitam++;
        if (sab) sabem++;
      }
      while (proximoMarco < marcos.length && suspeitam >= marcos[proximoMarco]) {
        evento("marco_sabem", [], proximoMarco >= 3 ? 8 : 6, { pessoas: marcos[proximoMarco], sabem });
        proximoMarco++;
      }
      dias.push({ dia, suspeitam, sabem, simExpostos: expostos.size, pedidosSim: pedidosSimHoje, pedidosControle: pedidosControleHoje, sim: medir(sims), controle: medir(controles) });
      pedidosSimHoje = pedidosControleHoje = 0;
      for (const se of series) {
        let n = 0;
        for (let i = 0; i < N; i++) if ((susp[i].get(se.id) ?? 0) >= P.suspeita) n++;
        se.dinheiro.push(Math.round(din[se.id]));
        se.divida.push(Math.round(divida[se.id]));
        se.estresse.push(Math.round(estresse[se.id]));
        se.suspeitam.push(n);
        se.pedidos.push(pedidos[se.id]);
        se.perdido.push(Math.round(perdido[se.id]));
        se.horas.push(Math.round(horas[se.id]));
      }
    }
  }
  tickAtual = c.dias * TICKS_POR_DIA - 1;
  evento("fim", [], 10);

  // ---------- Resultado ----------
  const final = dias[dias.length - 1];
  const resultado: ResultadoCidade = {
    seed,
    sim: final.sim,
    controle: final.controle,
    diaPrimeiraSuspeita,
    diaPrimeiraConfirmacao,
    suspeitamNoFim: final.suspeitam,
    sabemNoFim: final.sabem,
    simExpostos: final.simExpostos,
    simSeDescobriram: simSeConhecem.size,
    namorosSim: eventos.filter((e) => e.tipo === "namoro").length,
    casamentosSim: eventos.filter((e) => e.tipo === "casamento").length,
    burnoutsSim: sims.reduce((s, i) => s + burnouts[i], 0),
    burnoutsControle: controles.reduce((s, i) => s + burnouts[i], 0),
    pedidosPorSim: Math.round((sims.reduce((s, i) => s + pedidos[i], 0) / sims.length) * 10) / 10,
    pedidosPorControle: Math.round((controles.reduce((s, i) => s + pedidos[i], 0) / controles.length) * 10) / 10,
  };

  const famaSim = sims.map((id) => {
    let su = 0, sa = 0;
    for (let i = 0; i < N; i++) {
      const v = susp[i].get(id) ?? 0;
      if (v >= P.suspeita) su++;
      if (v >= P.certeza) sa++;
    }
    return { id, suspeitam: su, sabem: sa, pedidos: pedidos[id] };
  }).sort((x, y) => y.suspeitam - x.suspeitam);
  const pessoasFinal = pessoas.map((p) => ({ ...p, ...empregoInicial[p.id], renda: Math.round(renda[p.id]) }));
  const replay: ReplayCidade = {
    versao: 1,
    cenario: c,
    seed,
    ticksPorDia: TICKS_POR_DIA,
    totalTicks: c.dias * TICKS_POR_DIA,
    pessoas: pessoasFinal,
    casas,
    lugares: lugares as LugarCidade[],
    eventos,
    dias,
    personagens: series,
    famaSim,
    resultado,
    agenda: Buffer.from(agenda.buffer).toString("base64"),
    pedidosLog,
    trocas,
  };
  return { replay };
}
