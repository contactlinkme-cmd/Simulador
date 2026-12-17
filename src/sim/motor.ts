import {
  AgenteInfo,
  Balao,
  Cenario,
  Construcao,
  EstatDia,
  Estado,
  Evento,
  Grupo,
  Icone,
  Item,
  Replay,
  TipoConstrucao,
  TipoEvento,
  TipoSitio,
  idadeEm,
} from "../shared/tipos";
import { CULTURAS, Cultura, ORDEM_CULTURAS, SACO_DE_SEMENTES } from "../shared/culturas";
import { TICKS_POR_DIA, diaDoTick, horaDoTick, tickDoDia } from "../shared/tempo";
import { Mapa, Ponto, andavel, caminho, gerarMapa, tileEm } from "./mapa";
import { CABELOS, CALCAS, NOMES_F, NOMES_M, PELES, ROUPAS } from "./nomes";
import { Rng } from "./rng";
import { TILE } from "../shared/tipos";

// ---------- Parâmetros do modelo (publique-os junto com o resultado) ----------
export const P = {
  passosPorTick: 2,
  fomeAcordado: 0.4,
  fomeDormindo: 0.2,
  sedeAcordado: 0.5,
  sedeDormindo: 0.2,
  fomeExtraMae: 0.1, // gravidez e amamentação pedem ~25% mais comida
  fomePorRefeicao: 45,
  comerAcimaDe: 50,
  // Sem comer (mas bebendo água) uma pessoa resiste de 4 a 8 semanas; aqui, ~4 semanas.
  perdaSaudeFome: 0.04,
  // Sem água, cerca de 3 a 4 dias.
  perdaSaudeSede: 0.9,
  perdaSaudeDoente: 0.05, // episódio típico de 3–4 dias tira ~17 de saúde: mata quem já está fraco
  recuperacaoSaude: 0.12,
  chancePeixeVara: 0.12,
  chancePeixeMao: 0.025,
  // Quem pesca sem vara aprende com o tempo (linha de fibra, arpão, armadilha).
  habilidadePescaMax: 0.06,
  ganhoHabilidadePesca: 0.0012,
  duracaoPesca: 12,
  frutosMax: 3,
  chanceFrutoPorDia: 0.25,
  cocosMax: 2,
  // Um coqueiro adulto dá de 50 a 80 cocos por ano.
  chanceCocoPorDia: 0.17,
  usosKit: 6,
  madeiraPorTick: 0.08,
  madeiraPorTickMachado: 0.22,
  madeiraAbrigo: 5,
  madeiraCerca: 1.5,
  madeiraFogueira: 1,
  pessoasPorAbrigo: 3,
  segmentosCerca: 14,
  chanceDoencaPeixeCru: 0.03, // intoxicação ou parasita por refeição de peixe cru
  contagio: 0.0012,
  curaNatural: 0.003,
  estragaComida: 0.1,
  estragaPeixe: 0.3,
  estragaGraos: 0.004, // feijão e milho secos duram meses
  afinidadeConversa: 0.02,
  afinidadeRouboVitima: -0.7,
  afinidadeRouboTestemunha: -0.25,
  afinidadePartilha: 0.25,
  raioTestemunha: 5,
  coesaoMinGrupo: 0.12,
  intervaloBalao: 6,
  // Estação seca
  fatorSecaFruta: 0.3,
  fatorSecaCoco: 0.75,
  fatorSecaRoca: 0.3, // roça que depende só da chuva
  fatorSecaRocaIrrigada: 0.85, // perto do lago dá para regar
  distanciaIrrigacao: 6,
  // Abrigos de palha e madeira duram de 8 a 18 meses sem reforma.
  vidaAbrigoMin: 240,
  vidaAbrigoMax: 540,
  // Casais, gravidez e mortalidade (populações sem medicina moderna)
  afinidadeCasal: 0.45,
  idadeCasalMin: 18,
  idadeCasalMax: 50,
  gestacaoDias: 270,
  amamentacaoDias: 365, // amamentando, a mulher quase não engravida
  lutoDias: 365, // viúvos só formam novo casal depois de ~1 ano de luto
  riscoMortePartoMae: 0.01,
  mortalidadeBebe1Ano: 0.15,
  mortalidadeBebe2Ano: 0.04,
};

/** Chance de engravidar por mês de tentativa, pela idade da mulher. */
export function fecundidadeMensal(idade: number): number {
  if (idade < 18 || idade > 45) return 0;
  if (idade <= 30) return 0.2;
  if (idade <= 35) return 0.15;
  if (idade <= 40) return 0.09;
  return 0.04;
}

/** Chance de morrer por ano de causas naturais e acidentes (curva de Gompertz). */
export function mortalidadeAnual(idade: number): number {
  return 0.002 + 0.0003 * Math.exp(0.1 * (idade - 20));
}

export interface SaidaSim {
  replay: Replay;
  /** Um quadro por tick ([x, y, estado] por agente), só quando gravar = true. */
  brutos: Int16Array[];
}

const PREFERENCIA: Record<Item, Partial<Record<TipoSitio, number>>> = {
  vara: { praia: 1, naufragio: 0.8, coqueiral: 0.6 },
  sementes: { fonte: 1, mata: 0.4, praia: 0.2 },
  machado: { mata: 1, pedra: 0.6 },
  faca: { coqueiral: 1, mata: 0.6 },
  pederneira: {},
  kit: { fonte: 0.5, naufragio: 0.5 },
};
const ATRATIVO: Partial<Record<TipoSitio, number>> = { fonte: 0.3, coqueiral: 0.2 };

const NOMES_GRUPO: Record<TipoSitio, string[]> = {
  naufragio: ["Gente do Barco", "Os do Naufrágio"],
  praia: ["Gente da Maré", "Clã da Areia"],
  fonte: ["Povo do Lago", "Guardiões da Fonte"],
  coqueiral: ["Gente dos Coqueiros", "Clã do Coco"],
  mata: ["Povo da Mata", "Clã das Árvores", "Gente do Bosque"],
  pedra: ["Gente da Montanha", "Clã da Pedra"],
};
const direcao = (p: Ponto, tamanho: number) => {
  const a = Math.atan2(p.y - tamanho / 2, p.x - tamanho / 2);
  return ["Leste", "Sul", "Oeste", "Norte"][Math.round(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 2)) % 4];
};
const CORES_GRUPO = ["#e05a4f", "#4f8be0", "#e8b847", "#5fbf6a", "#b56be0", "#4fc9c9", "#e08a4f", "#e06bb0"];

type TipoTarefa =
  | "dormir"
  | "abrigar"
  | "beber"
  | "pescar"
  | "coletar"
  | "coco"
  | "plantar"
  | "colher"
  | "cortar"
  | "abrigo"
  | "fogueira"
  | "cerca"
  | "curar"
  | "partilhar"
  | "roubar"
  | "conversar"
  | "repousar"
  | "vagar";

interface Tarefa {
  tipo: TipoTarefa;
  alvo: Ponto;
  duracao: number;
  timeout: number;
  alvoAgente?: number;
  alvoObjeto?: number;
  alvoConstrucao?: number;
}

interface Agente {
  info: AgenteInfo;
  x: number;
  y: number;
  vivo: boolean;
  fome: number;
  sede: number;
  social: number;
  saude: number;
  doente: boolean;
  comida: number;
  peixe: number;
  madeira: number;
  sementes: Record<Cultura, number>;
  graos: number;
  habPesca: number;
  kit: number;
  bebe: boolean;
  mae: number;
  cuidador: number;
  par: number;
  lutoAte: number; // tick até quando não forma novo casal
  gravidaDesde: number;
  paiDoBebe: number;
  ultimoParto: number;
  sitio: number;
  abrigo: number; // id da construção ou -1
  tarefa: Tarefa | null;
  rota: Ponto[];
  estado: Estado;
  ultimoBalao: number;
}

interface EstadoGrupo {
  grupo: Grupo;
  precisaCerca: boolean;
  segmentosCerca: number;
  lider: number;
}

const cheb = (a: Ponto, b: Ponto) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function simular(cenario: Cenario, seed: number, opcoes: { gravar?: boolean } = {}): SaidaSim {
  const gravar = opcoes.gravar ?? true;
  const rng = new Rng(seed * 7919 + 13);
  const n = cenario.populacao;
  const mapa: Mapa = gerarMapa(cenario.mapa.tamanho, cenario.mapa.raio, cenario.mapa.seed);
  const totalTicks = cenario.dias * TICKS_POR_DIA;
  const sitios = mapa.sitios;

  // ---------- Recursos do mapa ----------
  const frutos = new Map<number, number>();
  const cocos = new Map<number, number>();
  const idxFrutiferas: number[] = [];
  const idxCoqueiros: number[] = [];
  const idxArvores: number[] = [];
  mapa.objetos.forEach((o, i) => {
    if (o.tipo === "frutifera") {
      idxFrutiferas.push(i);
      frutos.set(i, rng.int(1, P.frutosMax));
    } else if (o.tipo === "coqueiro") {
      idxCoqueiros.push(i);
      cocos.set(i, rng.int(0, P.cocosMax));
    } else if (o.tipo === "arvore") idxArvores.push(i);
  });

  // ---------- População ----------
  const itens: Item[] = [];
  for (const [item, q] of Object.entries(cenario.itens) as [Item, number][]) for (let k = 0; k < q; k++) itens.push(item);
  const todos: Item[] = ["vara", "sementes", "machado", "pederneira", "faca", "kit"];
  while (itens.length < n) itens.push(rng.pick(todos));
  rng.shuffle(itens);

  const nomesLivres = { F: rng.shuffle([...NOMES_F]), M: rng.shuffle([...NOMES_M]) };
  const usados = new Map<string, number>();
  const novoNome = (sexo: "F" | "M") => {
    const nome = nomesLivres[sexo].shift();
    if (nome) return nome;
    const base = rng.pick(sexo === "F" ? NOMES_F : NOMES_M);
    const k = (usados.get(base) ?? 1) + 1;
    usados.set(base, k);
    return `${base} ${k}`;
  };
  const agentes: Agente[] = [];
  for (let i = 0; i < n; i++) {
    const item = itens[i];
    const sexo = rng.chance(0.5) ? "F" : "M";
    const info: AgenteInfo = {
      id: i,
      nome: novoNome(sexo),
      idade: rng.int(18, 70),
      sexo,
      item,
      tracos: { ambicao: rng.traco(), sociabilidade: rng.traco(), medo: rng.traco(), generosidade: rng.traco() },
      aparencia: {
        pele: rng.pick(PELES),
        cabelo: rng.pick(CABELOS),
        roupa: rng.pick(ROUPAS),
        calca: rng.pick(CALCAS),
        estiloCabelo: rng.int(0, 3),
      },
    };
    let p = mapa.naufragio;
    for (let k = 0; k < 30; k++) {
      const q = { x: mapa.naufragio.x + rng.int(-4, 4), y: mapa.naufragio.y + rng.int(-3, 0) };
      if (andavel(mapa, q.x, q.y)) {
        p = q;
        break;
      }
    }
    agentes.push({
      info,
      ...p,
      vivo: true,
      fome: rng.range(20, 50),
      sede: rng.range(30, 60),
      social: rng.range(20, 60),
      saude: rng.range(80, 100),
      doente: false,
      comida: rng.int(0, 2),
      peixe: 0,
      madeira: 0,
      sementes: item === "sementes" ? { ...SACO_DE_SEMENTES } : { rabanete: 0, feijao: 0, milho: 0 },
      graos: 0,
      habPesca: 0,
      kit: item === "kit" ? P.usosKit : 0,
      bebe: false,
      mae: -1,
      cuidador: -1,
      par: -1,
      lutoAte: 0,
      gravidaDesde: -1,
      paiDoBebe: -1,
      ultimoParto: -99999,
      sitio: 0,
      abrigo: -1,
      tarefa: null,
      rota: [],
      estado: Estado.Parado,
      ultimoBalao: -99,
    });
  }

  // Capacidade extra para quem nascer na ilha.
  const CAP = n + 150;
  const afinidade = new Float32Array(CAP * CAP);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) afinidade[i * CAP + j] = rng.range(-0.05, 0.1);
  const af = (i: number, j: number) => afinidade[i * CAP + j];
  const ajustarAfinidade = (i: number, j: number, d: number) => {
    afinidade[i * CAP + j] = clamp(afinidade[i * CAP + j] + d, -1, 1);
  };

  // ---------- Estado do mundo ----------
  const construcoes: Construcao[] = [];
  const ocupado = new Set<number>();
  const chave = (x: number, y: number) => y * mapa.tamanho + x;
  const estadosGrupo: EstadoGrupo[] = [];
  const grupoDoSitio = new Map<number, EstadoGrupo>();
  const gruposPorDia: number[][] = [];
  const lideresPorDia: Record<number, number>[] = [];
  const nomesUsados = new Set<string>();
  const eventos: Evento[] = [];
  const baloes: Balao[] = [];
  const dias: EstatDia[] = [];
  const contDia = { roubos: 0, partilhas: 0, mortes: 0 };
  const brutos: Int16Array[] = [];
  const total = { roubos: 0, partilhas: 0, mortes: 0, nascimentos: 0 };
  let nascimentosHoje = 0;
  const vidaAbrigo = new Map<number, number>();
  const roubosRecentes: number[] = [];
  const jaAconteceu = new Set<string>();
  let diaPrimeiraMorte: number | null = null;
  let seca = false;
  let tempestadeAte = -1;

  const evento = (tipo: TipoEvento, tick: number, ags: number[], pos: Ponto, importancia: number, dados?: Evento["dados"]) => {
    eventos.push({ id: "", tick, tipo, agentes: ags, x: pos.x, y: pos.y, importancia, dados });
  };
  const primeiraVez = (k: string) => (jaAconteceu.has(k) ? false : (jaAconteceu.add(k), true));
  const balao = (a: Agente, i: Icone, tick: number, forcar = false) => {
    if (!gravar) return;
    if (!forcar && tick - a.ultimoBalao < P.intervaloBalao) return;
    a.ultimoBalao = tick;
    baloes.push({ t: tick, a: a.info.id, i });
  };

  const novaConstrucao = (tipo: TipoConstrucao, p: Ponto, tick: number, extra: Partial<Construcao> = {}) => {
    const c: Construcao = { id: construcoes.length, tipo, x: p.x, y: p.y, desde: tick, ...extra };
    construcoes.push(c);
    if (tipo !== "tumulo") ocupado.add(chave(p.x, p.y));
    if (tipo === "abrigo") vidaAbrigo.set(c.id, tick + rng.int(P.vidaAbrigoMin, P.vidaAbrigoMax) * TICKS_POR_DIA);
    return c;
  };
  const ativa = (c: Construcao) => c.ate === undefined;

  const fogueiraDoSitio = (s: number) =>
    construcoes.find((c) => c.tipo === "fogueira" && ativa(c) && cheb(c, sitios[s]) <= 1);
  const pertoDeFogo = (p: Ponto) => construcoes.some((c) => c.tipo === "fogueira" && ativa(c) && cheb(c, p) <= 6);

  /** Primeiro tile livre num anel em volta do acampamento. */
  const vagaNoAnel = (s: number, raioMin: number, raioMax: number, aceita: (t: number) => boolean): Ponto | null => {
    const c = sitios[s];
    for (let r = raioMin; r <= raioMax; r++) {
      const passos = Math.max(6, Math.round(r * 6));
      for (let k = 0; k < passos; k++) {
        const a = (k / passos) * Math.PI * 2 + s;
        const p = { x: Math.round(c.x + Math.cos(a) * r), y: Math.round(c.y + Math.sin(a) * r) };
        if (!aceita(tileEm(mapa, p.x, p.y)) || ocupado.has(chave(p.x, p.y))) continue;
        return p;
      }
    }
    return null;
  };
  const terraFirme = (t: number) => t === TILE.GRAMA || t === TILE.AREIA || t === TILE.MATA;

  const pontoPerto = (c: Ponto, raio: number): Ponto => {
    for (let k = 0; k < 20; k++) {
      const p = { x: c.x + rng.int(-raio, raio), y: c.y + rng.int(-raio, raio) };
      if (andavel(mapa, p.x, p.y) && !ocupado.has(chave(p.x, p.y))) return p;
    }
    return c;
  };

  const maisProximo = (a: Agente, lista: number[], filtro: (i: number) => boolean, max = 30): number => {
    let melhor = -1;
    let d = max;
    for (const i of lista) {
      if (!filtro(i)) continue;
      const o = mapa.objetos[i];
      const dd = cheb(a, o) + rng.next() * 2;
      if (dd < d) {
        d = dd;
        melhor = i;
      }
    }
    return melhor;
  };

  const pontoMaisProximo = (a: Agente, lista: Ponto[]): Ponto => {
    let melhor = lista[0];
    let d = Infinity;
    for (const p of lista) {
      const dd = cheb(a, p) + rng.next() * 3;
      if (dd < d) {
        d = dd;
        melhor = p;
      }
    }
    return melhor;
  };

  const grupoDe = (a: Agente) => grupoDoSitio.get(a.sitio) ?? null;
  /** Adultos que vivem no acampamento (bebês acompanham quem cuida deles). */
  const membros = (s: number) => agentes.filter((b) => b.vivo && !b.bebe && b.sitio === s);
  const comidaDe = (a: Agente) => a.comida + a.peixe + a.graos;
  /** Disposição para trabalhar: cai com a saúde e com a fome. */
  const eficiencia = (a: Agente) => (0.4 + 0.6 * clamp(a.saude, 0, 100) / 100) * (a.fome >= 90 ? 0.75 : 1);
  const porcao = (a: Agente): "comida" | "peixe" | "graos" | null => (a.comida >= 1 ? "comida" : a.peixe >= 1 ? "peixe" : a.graos >= 1 ? "graos" : null);
  const transferir = (de: Agente, para: Agente, max: number) => {
    let q = 0;
    for (let k = porcao(de); k && q < max; k = porcao(de), q++) {
      de[k]--;
      para[k]++;
    }
    return q;
  };
  const cultivoAtual = (c: Construcao) => c.ciclos![c.ciclos!.length - 1];
  const sementeParaPlantar = (a: Agente): Cultura | null => {
    let melhor: Cultura | null = null;
    for (const c of ORDEM_CULTURAS) if (a.sementes[c] > 0 && (!melhor || a.sementes[c] > a.sementes[melhor])) melhor = c;
    return melhor;
  };

  // Estação seca: intervalos [início, fim) em ticks, a partir dos eventos programados.
  const intervalosSeca: [number, number][] = [];
  {
    let ini = -1;
    for (const ep of [...cenario.eventosProgramados].sort((x, y) => x.dia - y.dia)) {
      if (ep.tipo === "seca" && ini < 0) ini = tickDoDia(ep.dia);
      if (ep.tipo === "fim_seca" && ini >= 0) {
        intervalosSeca.push([ini, tickDoDia(ep.dia)]);
        ini = -1;
      }
    }
    if (ini >= 0) intervalosSeca.push([ini, Infinity]);
  }
  /** Fração do período [t0, t1) que caiu na estação seca. */
  const fracaoSeca = (t0: number, t1: number) => {
    let s = 0;
    for (const [x, y] of intervalosSeca) s += Math.max(0, Math.min(y, t1) - Math.max(x, t0));
    return t1 > t0 ? s / (t1 - t0) : 0;
  };
  const pertoDoLago = (p: Ponto) => mapa.margemLago.some((q) => cheb(p, q) <= P.distanciaIrrigacao);

  // ---------- Decisão (IA por utilidade) ----------
  const escolher = (a: Agente, tick: number): Tarefa => {
    const h = horaDoTick(tick);
    const t = a.info.tracos;
    const acamp = sitios[a.sitio];
    const tf = (tipo: TipoTarefa, alvo: Ponto, duracao: number, extra: Partial<Tarefa> = {}): Tarefa => ({
      tipo,
      alvo,
      duracao,
      timeout: 90,
      ...extra,
    });

    if (tick < tempestadeAte) return tf("abrigar", pontoPerto(acamp, 2), 8);
    if (h >= 21 || h < 6) {
      // Ninguém vai dormir (nem fica dormindo) morrendo de sede: antes, vai beber.
      if (a.sede > 80) return tf("beber", pontoMaisProximo(a, mapa.margemLago), 2);
      return tf("dormir", pontoPerto(acamp, 2), 999);
    }
    if (a.doente) {
      if (a.sede > 60) return tf("beber", pontoMaisProximo(a, mapa.margemLago), 2);
      return tf("repousar", pontoPerto(acamp, 2), 16);
    }

    const ops: { nota: number; t: Tarefa }[] = [];
    const add = (nota: number, t: Tarefa) => ops.push({ nota: nota + rng.range(0, 0.15), t });
    const falta = clamp((4 - comidaDe(a)) / 4, 0, 1);
    const g = grupoDe(a);

    // Água
    if (a.sede > 45) add((a.sede / 100) * 1.8, tf("beber", pontoMaisProximo(a, mapa.margemLago), 2));
    const coq = maisProximo(a, idxCoqueiros, (i) => (cocos.get(i) ?? 0) > 0, 14);
    if (coq >= 0) {
      const o = mapa.objetos[coq];
      add(0.25 + (a.sede / 100) * 0.9 + falta * 0.3 + (a.info.item === "faca" ? 0.2 : 0), tf("coco", { x: Math.round(o.x), y: Math.round(o.y) }, a.info.item === "faca" ? 3 : 6, { alvoObjeto: coq }));
    }

    // Comida
    const fr = maisProximo(a, idxFrutiferas, (i) => (frutos.get(i) ?? 0) > 0, 22);
    if (fr >= 0) {
      const o = mapa.objetos[fr];
      add(0.3 + falta * 0.8 + (a.info.item === "faca" ? 0.15 : 0), tf("coletar", { x: Math.round(o.x), y: Math.round(o.y) }, 4, { alvoObjeto: fr }));
    }
    if (tick >= tempestadeAte) {
      const vara = a.info.item === "vara";
      add(0.2 + (vara ? 0.55 : 0) + falta * (vara ? 0.8 : 0.35), tf("pescar", pontoMaisProximo(a, mapa.margemMar), P.duracaoPesca));
    }
    const madura = construcoes.find((c) => {
      if (c.tipo !== "roca" || !ativa(c) || cheb(c, acamp) > 9) return false;
      const ci = cultivoAtual(c);
      return ci[1] === -1 && tick - ci[0] >= CULTURAS[ORDEM_CULTURAS[ci[2]]].dias * TICKS_POR_DIA;
    });
    if (madura) add(1.2, tf("colher", madura, 4, { alvoConstrucao: madura.id }));
    if (sementeParaPlantar(a) && h < 17) {
      // Primeiro reaproveita um canteiro já colhido; senão abre um novo.
      const parado = construcoes.find((c) => c.tipo === "roca" && ativa(c) && cheb(c, acamp) <= 9 && cultivoAtual(c)[1] !== -1);
      const vaga = parado ? { x: parado.x, y: parado.y } : vagaNoAnel(a.sitio, 3, 8, (x) => x === TILE.GRAMA);
      if (vaga) add(0.45 + t.ambicao * 0.3 + (a.sitio === 0 ? -0.3 : 0), tf("plantar", vaga, 6, { alvoConstrucao: parado?.id }));
    }

    // Construção (só quem tem grupo constrói o acampamento)
    if (g) {
      const ms = membros(a.sitio).length;
      const abrigos = construcoes.filter((c) => c.tipo === "abrigo" && ativa(c) && c.grupo === g.grupo.id).length;
      const faltamAbrigos = Math.ceil(ms / P.pessoasPorAbrigo) - abrigos;
      // Só conta a obra que cabe em volta do acampamento (o do lago tem água de um lado).
      const vagaAbrigo = faltamAbrigos > 0 ? vagaNoAnel(a.sitio, 2, 4, terraFirme) : null;
      const vagaCerca = g.precisaCerca && g.segmentosCerca < P.segmentosCerca ? vagaNoAnel(a.sitio, 5, 7, terraFirme) : null;
      if (vagaAbrigo && a.madeira >= P.madeiraAbrigo) add(1.1, tf("abrigo", vagaAbrigo, a.info.item === "machado" ? 8 : 16));
      if (vagaCerca && a.madeira >= P.madeiraCerca) add(0.95 + t.medo * 0.3, tf("cerca", vagaCerca, 5));
      // Corta só o que falta para a próxima obra; ninguém junta lenha sem uso.
      const madeiraQueFalta = vagaAbrigo ? P.madeiraAbrigo : vagaCerca ? P.madeiraCerca : 0;
      if (a.madeira < madeiraQueFalta && comidaDe(a) >= 2 && h < 18) {
        const arv = maisProximo(a, idxArvores, () => true, 30);
        if (arv >= 0) {
          const o = mapa.objetos[arv];
          add(0.35 + (a.info.item === "machado" ? 0.45 : 0) + t.ambicao * 0.15, tf("cortar", { x: Math.round(o.x), y: Math.round(o.y) }, 12));
        }
      }
    }
    if (a.info.item === "pederneira" && !fogueiraDoSitio(a.sitio)) {
      if (a.madeira >= P.madeiraFogueira) add(1.3, tf("fogueira", acamp, 4));
      else {
        const arv = maisProximo(a, idxArvores, () => true, 30);
        if (arv >= 0) {
          const o = mapa.objetos[arv];
          add(0.8, tf("cortar", { x: Math.round(o.x), y: Math.round(o.y) }, 6));
        }
      }
    }

    // Cuidar dos outros
    if (a.kit > 0) {
      let alvo: Agente | null = null;
      for (const b of agentes)
        if (b.vivo && !b.bebe && b.doente && b !== a && cheb(a, b) < 25 && (b.sitio === a.sitio || t.generosidade > 0.6) && af(a.info.id, b.info.id) > -0.2) {
          alvo = b;
          break;
        }
      if (alvo) add(0.9 + t.generosidade * 0.8, tf("curar", alvo, 4, { alvoAgente: alvo.info.id }));
    }
    if (comidaDe(a) >= 4) {
      let alvo: Agente | null = null;
      for (const b of agentes)
        if (b.vivo && !b.bebe && b !== a && b.fome > 70 && comidaDe(b) < 1 && cheb(a, b) < 20 && (b.sitio === a.sitio || af(a.info.id, b.info.id) > 0.3)) {
          alvo = b;
          break;
        }
      if (alvo) add(t.generosidade * 1.3, tf("partilhar", alvo, 1, { alvoAgente: alvo.info.id }));
    }

    // Roubo
    if (cenario.regras.rouboPermitido && comidaDe(a) < 1 && a.fome > 65) {
      let vit: Agente | null = null;
      let d = 18;
      for (const b of agentes) {
        if (b === a || !b.vivo || b.bebe || b.estado === Estado.Oculto || comidaDe(b) < 2) continue;
        const dd = cheb(a, b) + (b.sitio === a.sitio ? 6 : 0);
        if (dd < d) {
          d = dd;
          vit = b;
        }
      }
      if (vit) {
        const nota = (a.fome / 100) * (1 - t.generosidade) * (0.6 + t.ambicao * 0.8) * (1 - t.medo * 0.6) * 1.8;
        add(nota, tf("roubar", vit, 1, { alvoAgente: vit.info.id, timeout: 30 }));
      }
    }

    // Convivência: fim de tarde em volta do acampamento
    const fimDeTarde = h >= 17.5;
    add((a.social / 100) * (0.3 + t.sociabilidade) + (fimDeTarde ? 0.6 : 0), tf("conversar", pontoPerto(acamp, 2), 8));
    add(0.1, tf("vagar", pontoPerto(a, 4), 3));

    ops.sort((p, q) => q.nota - p.nota);
    return ops[0].t;
  };

  // ---------- Movimento ----------
  const mover = (a: Agente) => {
    const passos = a.doente || a.saude < 35 ? 1 : P.passosPorTick;
    for (let k = 0; k < passos && a.rota.length; k++) {
      const p = a.rota.shift()!;
      a.x = p.x;
      a.y = p.y;
    }
  };

  const morrer = (a: Agente, tick: number, causa: string) => {
    a.vivo = false;
    a.estado = Estado.Morto;
    a.tarefa = null;
    contDia.mortes++;
    total.mortes++;
    if (diaPrimeiraMorte === null) diaPrimeiraMorte = diaDoTick(tick);
    if (a.par >= 0) {
      agentes[a.par].par = -1;
      agentes[a.par].lutoAte = tick + P.lutoDias * TICKS_POR_DIA;
    }
    novaConstrucao("tumulo", a, tick, { dono: a.info.id });
    const ags = a.bebe ? [a.info.id, a.mae] : [a.info.id];
    evento("morte", tick, ags, a, total.mortes === 1 ? 9 : a.bebe ? 7 : 6, {
      causa,
      numero: total.mortes,
      idade: Math.floor(idadeEm(a.info, tick)),
      bebe: a.bebe ? 1 : 0,
      ...(a.gravidaDesde >= 0 ? { gravida: 1 } : {}),
    });
  };

  const comer = (a: Agente, tick: number) => {
    if (a.comida >= 1) {
      a.comida -= 1;
      a.fome = Math.max(0, a.fome - P.fomePorRefeicao);
      balao(a, Icone.Comida, tick);
    } else if (a.peixe >= 1) {
      a.peixe -= 1;
      a.fome = Math.max(0, a.fome - P.fomePorRefeicao);
      if (pertoDeFogo(a)) balao(a, Icone.Fogo, tick);
      else {
        balao(a, Icone.Peixe, tick);
        if (!a.doente && rng.chance(P.chanceDoencaPeixeCru)) adoecer(a, tick, "peixe cru");
      }
    } else if (a.graos >= 1) {
      a.graos -= 1;
      a.fome = Math.max(0, a.fome - P.fomePorRefeicao);
      balao(a, Icone.Colheita, tick);
    }
  };

  const adoecer = (a: Agente, tick: number, causa: string) => {
    a.doente = true;
    a.tarefa = null;
    balao(a, Icone.Doente, tick, true);
    if (primeiraVez("doenca")) evento("primeira_doenca", tick, [a.info.id], a, 7, { causa });
  };

  // ---------- Execução ----------
  const executar = (a: Agente, tick: number) => {
    const tf = a.tarefa!;
    tf.timeout--;

    if (tf.alvoAgente !== undefined && (tf.tipo === "roubar" || tf.tipo === "curar" || tf.tipo === "partilhar")) {
      const b = agentes[tf.alvoAgente];
      if (!b.vivo || b.estado === Estado.Oculto) {
        a.tarefa = null;
        return;
      }
      if (cheb(tf.alvo, b) > 2) {
        tf.alvo = { x: b.x, y: b.y };
        a.rota = [];
      }
    }

    const alcance = tf.alvoAgente !== undefined || tf.tipo === "coletar" || tf.tipo === "coco" || tf.tipo === "cortar" ? 1 : 0;
    if (cheb(a, tf.alvo) > alcance) {
      if (!a.rota.length) {
        a.rota = caminho(mapa, a, tf.alvo);
        if (!a.rota.length) {
          a.tarefa = null;
          return;
        }
      }
      mover(a);
      a.estado = Estado.Andando;
      if (tf.timeout <= 0) a.tarefa = null;
      return;
    }
    a.rota = [];
    const id = a.info.id;

    switch (tf.tipo) {
      case "dormir":
      case "abrigar": {
        const abr = a.abrigo >= 0 ? construcoes[a.abrigo] : null;
        if (abr && ativa(abr) && cheb(a, abr) <= 2) a.estado = Estado.Oculto;
        else if (abr && ativa(abr)) {
          tf.alvo = { x: abr.x, y: abr.y + 1 };
          return;
        } else {
          a.estado = Estado.Dormindo;
          if (!pertoDeFogo(a)) a.saude -= tf.tipo === "abrigar" ? 0.06 : 0.015; // frio, chuva
        }
        const h = horaDoTick(tick);
        if (tf.tipo === "dormir" && h >= 6 && h < 21) a.tarefa = null;
        if (tf.tipo === "abrigar" && tick >= tempestadeAte) a.tarefa = null;
        return;
      }
      case "beber":
        a.estado = Estado.Bebendo;
        a.sede = 0;
        balao(a, Icone.Agua, tick);
        break;
      case "coco":
        a.estado = Estado.Coletando;
        if (tf.duracao <= 1) {
          const q = cocos.get(tf.alvoObjeto!) ?? 0;
          if (q > 0) {
            cocos.set(tf.alvoObjeto!, q - 1);
            a.sede = Math.max(0, a.sede - 45);
            a.comida += 0.5;
            balao(a, Icone.Coco, tick, true);
          }
        }
        break;
      case "coletar":
        a.estado = Estado.Coletando;
        if (tf.duracao <= 1) {
          const q = frutos.get(tf.alvoObjeto!) ?? 0;
          if (q > 0) {
            frutos.set(tf.alvoObjeto!, q - 1);
            a.comida += a.info.item === "faca" ? 1.5 : 1;
            balao(a, Icone.Fruta, tick, true);
          }
        }
        break;
      case "pescar": {
        a.estado = Estado.Pescando;
        const temVara = a.info.item === "vara";
        if (!temVara) a.habPesca = Math.min(P.habilidadePescaMax, a.habPesca + P.ganhoHabilidadePesca);
        if (rng.chance((temVara ? P.chancePeixeVara : P.chancePeixeMao + a.habPesca) * eficiencia(a))) {
          a.peixe += 1;
          balao(a, Icone.Peixe, tick, true);
          if (primeiraVez("peixe")) evento("primeiro_peixe", tick, [id], a, 5);
        }
        break;
      }
      case "plantar": {
        a.estado = Estado.Plantando;
        const cult = sementeParaPlantar(a);
        if (tf.duracao > 1 || !cult) break;
        const ic = ORDEM_CULTURAS.indexOf(cult);
        if (tf.alvoConstrucao !== undefined) {
          const roca = construcoes[tf.alvoConstrucao];
          if (ativa(roca) && cultivoAtual(roca)[1] !== -1) {
            a.sementes[cult]--;
            roca.ciclos!.push([tick, -1, ic]);
            balao(a, Icone.Semente, tick, true);
          }
        } else if (!ocupado.has(chave(tf.alvo.x, tf.alvo.y))) {
          a.sementes[cult]--;
          novaConstrucao("roca", tf.alvo, tick, { dono: id, grupo: grupoDe(a)?.grupo.id, ciclos: [[tick, -1, ic]] });
          balao(a, Icone.Semente, tick, true);
        }
        break;
      }
      case "colher": {
        a.estado = Estado.Colhendo;
        const roca = construcoes[tf.alvoConstrucao!];
        const ciclo = cultivoAtual(roca);
        if (tf.duracao <= 1 && ciclo[1] === -1) {
          ciclo[1] = tick;
          const cult = ORDEM_CULTURAS[ciclo[2]];
          const C = CULTURAS[cult];
          const fatorSeca = pertoDoLago(roca) ? P.fatorSecaRocaIrrigada : P.fatorSecaRoca;
          const q = C.rende * (1 - fracaoSeca(ciclo[0], tick) * (1 - fatorSeca));
          if (cult === "rabanete") a.comida += q;
          else a.graos += q;
          a.sementes[cult] += C.devolveSementes;
          balao(a, Icone.Colheita, tick, true);
          const primeira = primeiraVez("colheita");
          if (primeiraVez(`colheita_${cult}`))
            evento("primeira_colheita", tick, [id, roca.dono ?? id], a, primeira ? 8 : 6, {
              cultura: C.nome,
              dias: Math.round((tick - ciclo[0]) / TICKS_POR_DIA),
              diaPlantio: diaDoTick(ciclo[0]),
              porcoes: Math.round(q * 10) / 10,
              primeira: primeira ? 1 : 0,
            });
        }
        break;
      }
      case "cortar":
        a.estado = Estado.Cortando;
        a.madeira += (a.info.item === "machado" ? P.madeiraPorTickMachado : P.madeiraPorTick) * eficiencia(a);
        if (tf.duracao <= 1) balao(a, Icone.Madeira, tick);
        break;
      case "abrigo":
      case "cerca":
      case "fogueira": {
        a.estado = Estado.Construindo;
        if (tf.duracao > 1) break;
        const g = grupoDe(a);
        if (tf.tipo === "fogueira") {
          if (!fogueiraDoSitio(a.sitio) && a.madeira >= P.madeiraFogueira) {
            a.madeira -= P.madeiraFogueira;
            novaConstrucao("fogueira", sitios[a.sitio], tick, { dono: id, grupo: g?.grupo.id });
            balao(a, Icone.Fogo, tick, true);
            if (primeiraVez("fogo")) evento("primeira_fogueira", tick, [id], a, 7);
          }
        } else if (g && !ocupado.has(chave(tf.alvo.x, tf.alvo.y))) {
          if (tf.tipo === "abrigo" && a.madeira >= P.madeiraAbrigo) {
            a.madeira -= P.madeiraAbrigo;
            const c = novaConstrucao("abrigo", tf.alvo, tick, { dono: id, grupo: g.grupo.id, rot: Math.atan2(sitios[a.sitio].x - tf.alvo.x, sitios[a.sitio].y - tf.alvo.y) });
            a.abrigo = c.id;
            balao(a, Icone.Casa, tick, true);
            if (primeiraVez("abrigo")) evento("primeiro_abrigo", tick, [id], a, 7, { grupo: g.grupo.nome });
          } else if (tf.tipo === "cerca" && a.madeira >= P.madeiraCerca) {
            a.madeira -= P.madeiraCerca;
            const s = sitios[a.sitio];
            novaConstrucao("cerca", tf.alvo, tick, { dono: id, grupo: g.grupo.id, rot: Math.atan2(tf.alvo.y - s.y, tf.alvo.x - s.x) });
            if (g.segmentosCerca === 0) evento("cerca", tick, [id], a, 6, { grupo: g.grupo.nome });
            g.segmentosCerca++;
            balao(a, Icone.Madeira, tick, true);
          }
        }
        break;
      }
      case "curar": {
        a.estado = Estado.Curando;
        const b = agentes[tf.alvoAgente!];
        if (tf.duracao <= 1 && b.doente && a.kit > 0) {
          a.kit--;
          b.doente = false;
          b.saude = Math.min(100, b.saude + 25);
          ajustarAfinidade(b.info.id, id, 0.35);
          balao(b, Icone.Cura, tick, true);
          if (primeiraVez("cura")) evento("primeira_cura", tick, [id, b.info.id], a, 7);
        }
        break;
      }
      case "partilhar": {
        const b = agentes[tf.alvoAgente!];
        transferir(a, b, 2);
        ajustarAfinidade(b.info.id, id, P.afinidadePartilha);
        ajustarAfinidade(id, b.info.id, P.afinidadePartilha * 0.4);
        contDia.partilhas++;
        total.partilhas++;
        balao(a, Icone.Coracao, tick, true);
        balao(b, Icone.Comida, tick, true);
        if (primeiraVez("partilha")) evento("primeira_partilha", tick, [id, b.info.id], a, 6);
        a.tarefa = null;
        return;
      }
      case "roubar": {
        const v = agentes[tf.alvoAgente!];
        transferir(v, a, 2);
        a.estado = Estado.Roubando;
        contDia.roubos++;
        total.roubos++;
        roubosRecentes.push(tick);
        ajustarAfinidade(v.info.id, id, P.afinidadeRouboVitima);
        balao(v, Icone.Raiva, tick, true);
        let testemunhas = 0;
        for (const b of agentes) {
          if (b === a || b === v || !b.vivo || b.bebe || b.estado === Estado.Oculto || cheb(a, b) > P.raioTestemunha) continue;
          ajustarAfinidade(b.info.id, id, P.afinidadeRouboTestemunha);
          if (testemunhas++ < 2) balao(b, Icone.Alerta, tick, true);
        }
        const gv = grupoDe(v);
        if (gv) gv.precisaCerca = true;
        const primeiro = primeiraVez("roubo");
        evento(primeiro ? "primeiro_roubo" : "roubo", tick, [id, v.info.id], a, primeiro ? 8 : 4, {
          testemunhas,
          grupoVitima: gv?.grupo.nome ?? "",
        });
        a.tarefa = null;
        return;
      }
      case "conversar": {
        a.estado = Estado.Conversando;
        a.social = Math.max(0, a.social - 4);
        if (rng.chance(0.05)) balao(a, Icone.Fala, tick);
        for (const b of agentes) {
          if (b === a || !b.vivo || b.bebe || cheb(a, b) > 2) continue;
          if (b.estado !== Estado.Conversando && b.estado !== Estado.Parado) continue;
          const sim = 1 - 0.6 * Math.abs(a.info.tracos.generosidade - b.info.tracos.generosidade) - 0.4 * Math.abs(a.info.tracos.sociabilidade - b.info.tracos.sociabilidade);
          const antes = af(id, b.info.id);
          ajustarAfinidade(id, b.info.id, P.afinidadeConversa * (0.5 + a.info.tracos.sociabilidade) * sim);
          if (antes < 0.5 && af(id, b.info.id) >= 0.5) balao(a, Icone.Coracao, tick, true);
        }
        break;
      }
      case "repousar":
        a.estado = Estado.Doente;
        if (rng.chance(0.03)) balao(a, Icone.Doente, tick);
        break;
      case "vagar":
        a.estado = Estado.Parado;
        break;
    }
    tf.duracao--;
    if (tf.duracao <= 0 || tf.timeout <= 0) a.tarefa = null;
  };

  // ---------- Bebês ----------
  /** O bebê vai junto com quem cuida dele (a mãe; se ela morrer, outra pessoa do acampamento). */
  const acompanhar = (b: Agente) => {
    let c = agentes[b.cuidador];
    if (!c.vivo) {
      let melhor = -1;
      let nota = -Infinity;
      for (const x of agentes) {
        if (!x.vivo || x.bebe) continue;
        const v = af(x.info.id, b.mae) + (x.sitio === c.sitio ? 1 : 0) + (x.info.sexo === "F" ? 0.3 : 0);
        if (v > nota) {
          nota = v;
          melhor = x.info.id;
        }
      }
      if (melhor < 0) return;
      b.cuidador = melhor;
      c = agentes[melhor];
    }
    b.x = c.x;
    b.y = c.y;
    b.sitio = c.sitio;
    b.estado =
      c.estado === Estado.Oculto
        ? Estado.Oculto
        : c.estado === Estado.Dormindo || c.estado === Estado.Doente
          ? Estado.Dormindo
          : c.estado === Estado.Andando
            ? Estado.Andando
            : Estado.Parado;
  };

  const parto = (m: Agente, tick: number, manha: number) => {
    const id = agentes.length;
    m.gravidaDesde = -1;
    m.ultimoParto = tick;
    if (id >= CAP) return;
    const pai = agentes[m.paiDoBebe];
    const sexo = rng.chance(0.51) ? "M" : "F";
    const info: AgenteInfo = {
      id,
      nome: novoNome(sexo),
      idade: 0,
      sexo,
      item: null,
      nascimento: tick,
      mae: m.info.id,
      pai: pai.info.id,
      tracos: { ambicao: rng.traco(), sociabilidade: rng.traco(), medo: rng.traco(), generosidade: rng.traco() },
      aparencia: {
        pele: rng.pick([m.info.aparencia.pele, pai.info.aparencia.pele]),
        cabelo: rng.pick([m.info.aparencia.cabelo, pai.info.aparencia.cabelo]),
        roupa: "#f0e0b0",
        calca: "#f0e0b0",
        estiloCabelo: 0,
      },
    };
    agentes.push({
      info,
      x: m.x,
      y: m.y,
      vivo: true,
      fome: 0,
      sede: 0,
      social: 0,
      saude: 100,
      doente: false,
      comida: 0,
      peixe: 0,
      madeira: 0,
      sementes: { rabanete: 0, feijao: 0, milho: 0 },
      graos: 0,
      habPesca: 0,
      kit: 0,
      sitio: m.sitio,
      abrigo: -1,
      tarefa: null,
      rota: [],
      estado: Estado.Parado,
      ultimoBalao: -99,
      bebe: true,
      mae: m.info.id,
      cuidador: m.info.id,
      par: -1,
      lutoAte: 0,
      gravidaDesde: -1,
      paiDoBebe: -1,
      ultimoParto: -99999,
    });
    ajustarAfinidade(m.info.id, id, 0.9);
    ajustarAfinidade(pai.info.id, id, 0.7);
    ajustarAfinidade(id, m.info.id, 0.9);
    total.nascimentos++;
    nascimentosHoje++;
    const primeiro = total.nascimentos === 1;
    evento(primeiro ? "primeiro_nascimento" : "nascimento", manha, [id, m.info.id, pai.info.id], m, primeiro ? 9 : 5, {
      numero: total.nascimentos,
      sexo,
    });
    balao(m, Icone.Coracao, tick, true);
    if (rng.chance(P.riscoMortePartoMae)) morrer(m, tick, "complicações no parto");
  };

  // ---------- Fim de dia ----------
  const fecharDia = (tick: number) => {
    const vivos = agentes.filter((a) => a.vivo);
    const dia = diaDoTick(tick - 1);
    const manha = Math.min(totalTicks - 1, tick + 12);

    for (const a of vivos) {
      a.comida *= 1 - P.estragaComida;
      a.peixe *= 1 - P.estragaPeixe;
      a.graos *= 1 - P.estragaGraos;
    }
    const fatorFruta = seca ? P.fatorSecaFruta : 1;
    const fatorCoco = seca ? P.fatorSecaCoco : 1;
    for (const i of idxFrutiferas) if (rng.chance(P.chanceFrutoPorDia * fatorFruta)) frutos.set(i, Math.min(P.frutosMax, frutos.get(i)! + 1));
    for (const i of idxCoqueiros) if (rng.chance(P.chanceCocoPorDia * fatorCoco)) cocos.set(i, Math.min(P.cocosMax, cocos.get(i)! + 1));

    // Cada pessoa escolhe onde acampar: amigos + afinidade com o lugar + inércia.
    const porSitio = sitios.map((s) => membros(s.id));
    for (const a of vivos) {
      if (a.bebe) continue;
      let melhor = a.sitio;
      let nota = -Infinity;
      for (const s of sitios) {
        let amigos = 0;
        for (const b of porSitio[s.id]) if (b !== a) amigos += Math.max(0, af(a.info.id, b.info.id) - 0.15);
        const lotacao = Math.max(0, porSitio[s.id].length - 12) * 0.15;
        const v =
          amigos +
          1.2 * (a.info.item ? PREFERENCIA[a.info.item][s.tipo] ?? 0 : 0) +
          (ATRATIVO[s.tipo] ?? 0) +
          (s.id === a.sitio ? 0.6 : 0) -
          (s.id === 0 && dia > 1 ? 0.4 : 0) -
          lotacao +
          rng.range(0, 0.3);
        if (v > nota) {
          nota = v;
          melhor = s.id;
        }
      }
      if (melhor !== a.sitio) {
        const g = grupoDe(a);
        if (g && g.lider === a.info.id) {
          const destino = grupoDoSitio.get(melhor);
          evento("migracao_lider", manha, [a.info.id], sitios[melhor], 7, { de: g.grupo.nome, para: destino?.grupo.nome ?? "" });
        }
        a.sitio = melhor;
        a.abrigo = -1;
        a.tarefa = null;
      }
    }
    for (const a of vivos) if (a.bebe) a.sitio = agentes[a.cuidador].sitio;

    // Abrigos de palha apodrecem e caem; o grupo precisa reconstruir.
    for (const c of construcoes) {
      if (c.tipo !== "abrigo" || !ativa(c)) continue;
      if (tick >= (vidaAbrigo.get(c.id) ?? Infinity)) {
        c.ate = tick;
        ocupado.delete(chave(c.x, c.y));
      }
    }

    // Grupos: nascem quando um acampamento tem gente suficiente e coesa.
    for (const s of sitios) {
      const ms = membros(s.id);
      let soma = 0;
      let pares = 0;
      for (const a of ms)
        for (const b of ms)
          if (a !== b) {
            soma += af(a.info.id, b.info.id);
            pares++;
          }
      const coesao = pares ? soma / pares : 0;
      const atual = grupoDoSitio.get(s.id);
      if (!atual && ms.length >= 3 && coesao >= P.coesaoMinGrupo) {
        const nome =
          NOMES_GRUPO[s.tipo].find((x) => !nomesUsados.has(x)) ??
          [`${NOMES_GRUPO[s.tipo][0]} do ${direcao(s, mapa.tamanho)}`, `${NOMES_GRUPO[s.tipo][1]} do ${direcao(s, mapa.tamanho)}`].find((x) => !nomesUsados.has(x)) ??
          `${NOMES_GRUPO[s.tipo][0]} ${estadosGrupo.length + 1}`;
        nomesUsados.add(nome);
        const grupo: Grupo = { id: estadosGrupo.length, nome, cor: CORES_GRUPO[estadosGrupo.length % CORES_GRUPO.length], sitio: s.id, x: s.x, y: s.y, desde: manha };
        const eg: EstadoGrupo = { grupo, precisaCerca: false, segmentosCerca: 0, lider: -1 };
        estadosGrupo.push(eg);
        grupoDoSitio.set(s.id, eg);
        evento("grupo_formado", manha, [], s, estadosGrupo.length === 1 ? 8 : 6, { grupo: nome, membros: ms.length, tipo: s.tipo });
      } else if (atual && ms.length < 2) {
        atual.grupo.ate = manha;
        grupoDoSitio.delete(s.id);
        evento("grupo_desfeito", manha, [], s, 6, { grupo: atual.grupo.nome });
      }
    }

    // Líderes e abrigos
    const lideres: Record<number, number> = {};
    for (const [sid, g] of grupoDoSitio) {
      const ms = membros(sid);
      let melhor = -1;
      let rep = -Infinity;
      for (const a of ms) {
        let r = 0;
        for (const b of ms) if (b !== a) r += af(b.info.id, a.info.id);
        if (r > rep) {
          rep = r;
          melhor = a.info.id;
        }
      }
      g.lider = melhor;
      lideres[g.grupo.id] = melhor;
      const abrigos = construcoes.filter((c) => c.tipo === "abrigo" && ativa(c) && c.grupo === g.grupo.id);
      ms.forEach((a, k) => (a.abrigo = abrigos[Math.floor(k / P.pessoasPorAbrigo)]?.id ?? -1));
    }

    // ---------- Vida e morte ----------
    for (const a of agentes) {
      if (!a.vivo) continue;
      if (a.bebe) {
        const anos = idadeEm(a.info, tick);
        let q = anos < 1 ? P.mortalidadeBebe1Ano : P.mortalidadeBebe2Ano;
        const c = agentes[a.cuidador];
        if (a.cuidador !== a.mae && anos < 1) q *= 3; // sem leite materno
        if (c.fome > 80 || c.saude < 50) q *= 2;
        if (rng.chance(q / 365)) morrer(a, tick, anos < 1 ? "doença do recém-nascido" : "doença infantil");
        continue;
      }
      const idade = idadeEm(a.info, tick);
      const q = mortalidadeAnual(idade) * (1 + Math.max(0, 60 - a.saude) / 20);
      if (rng.chance(q / 365)) morrer(a, tick, idade >= 55 ? "causas naturais" : "acidente");
    }

    if (cenario.regras.nascimentos !== false) {
      // Casais: adultos que se gostam muito e vivem no mesmo acampamento.
      for (const a of agentes) {
        if (!a.vivo || a.bebe || a.par >= 0 || a.info.sexo !== "F" || tick < a.lutoAte) continue;
        const ia = idadeEm(a.info, tick);
        if (ia < P.idadeCasalMin || ia > P.idadeCasalMax) continue;
        let melhor: Agente | null = null;
        let nota = P.afinidadeCasal;
        for (const b of agentes) {
          if (!b.vivo || b.bebe || b.par >= 0 || b.info.sexo !== "M" || b.sitio !== a.sitio || tick < b.lutoAte) continue;
          const ib = idadeEm(b.info, tick);
          if (ib < P.idadeCasalMin || Math.abs(ib - ia) > 15) continue;
          const m = Math.min(af(a.info.id, b.info.id), af(b.info.id, a.info.id));
          if (m > nota) {
            nota = m;
            melhor = b;
          }
        }
        if (melhor) {
          a.par = melhor.info.id;
          melhor.par = a.info.id;
          if (primeiraVez("casal")) evento("primeiro_casal", manha, [a.info.id, melhor.info.id], a, 7);
        }
      }
      // Gravidez: chance mensal pela idade; a fome derruba a fertilidade.
      for (const a of agentes) {
        if (!a.vivo || a.bebe || a.info.sexo !== "F") continue;
        if (a.gravidaDesde >= 0) {
          if (a.saude < 30 && rng.chance(0.01)) a.gravidaDesde = -1; // aborto espontâneo por desnutrição
          continue;
        }
        if (a.par < 0 || tick - a.ultimoParto < P.amamentacaoDias * TICKS_POR_DIA) continue;
        const p = agentes[a.par];
        if (!p.vivo || p.sitio !== a.sitio) continue;
        let f = fecundidadeMensal(idadeEm(a.info, tick)) / 30;
        if (a.fome > 75 || a.saude < 60) f *= 0.3;
        if (rng.chance(f)) {
          a.gravidaDesde = tick;
          a.paiDoBebe = p.info.id;
          if (primeiraVez("gravidez")) evento("primeira_gravidez", manha, [a.info.id, p.info.id], a, 7);
        }
      }
      for (const a of [...agentes]) if (a.vivo && a.gravidaDesde >= 0 && tick - a.gravidaDesde >= P.gestacaoDias * TICKS_POR_DIA) parto(a, tick, manha);
    }

    lideresPorDia.push(lideres);
    gruposPorDia.push(agentes.map((a) => (a.vivo ? grupoDoSitio.get(a.sitio)?.grupo.id ?? -1 : -1)));

    const doentes = vivos.filter((a) => a.doente).length;
    if (doentes >= 5 && primeiraVez("surto")) evento("surto", manha, vivos.filter((a) => a.doente).map((a) => a.info.id).slice(0, 3), sitios[0], 8, { doentes });

    while (roubosRecentes.length && roubosRecentes[0] < tick - 3 * TICKS_POR_DIA) roubosRecentes.shift();
    const agora = agentes.filter((a) => a.vivo);
    const adultos = agora.filter((a) => !a.bebe);
    dias.push({
      dia,
      vivos: agora.length,
      fomeMedia: Math.round((adultos.reduce((s, a) => s + a.fome, 0) / Math.max(1, adultos.length)) * 10) / 10,
      sedeMedia: Math.round((adultos.reduce((s, a) => s + a.sede, 0) / Math.max(1, adultos.length)) * 10) / 10,
      comidaTotal: Math.round(adultos.reduce((s, a) => s + comidaDe(a), 0)),
      doentes,
      ...contDia,
      seguranca: Math.max(0, 100 - roubosRecentes.length * 12),
      grupos: grupoDoSitio.size,
      abrigos: construcoes.filter((c) => c.tipo === "abrigo" && ativa(c)).length,
      nascimentos: nascimentosHoje,
      mortesTotal: total.mortes,
      nascimentosTotal: total.nascimentos,
      rocas: construcoes.filter((c) => c.tipo === "roca" && ativa(c) && cultivoAtual(c)[1] === -1).length,
    });
    nascimentosHoje = 0;
    contDia.roubos = 0;
    contDia.partilhas = 0;
    contDia.mortes = 0;
  };

  // ---------- Eventos programados ----------
  const programado = (tick: number) => {
    for (const ep of cenario.eventosProgramados) {
      if (tick !== tickDoDia(ep.dia)) continue;
      if (ep.tipo === "seca") seca = true;
      if (ep.tipo === "fim_seca") seca = false;
      if (ep.tipo === "tempestade") {
        tempestadeAte = tick + TICKS_POR_DIA;
        let destruidos = 0;
        for (const c of construcoes) {
          if (!ativa(c)) continue;
          const chance = c.tipo === "abrigo" ? 0.35 : c.tipo === "cerca" ? 0.3 : c.tipo === "fogueira" ? 0.7 : 0;
          if (rng.chance(chance)) {
            c.ate = tick + rng.int(4, 40);
            ocupado.delete(chave(c.x, c.y));
            if (c.tipo === "abrigo") destruidos++;
          }
        }
        for (const g of estadosGrupo) g.segmentosCerca = construcoes.filter((c) => c.tipo === "cerca" && ativa(c) && c.grupo === g.grupo.id).length;
        for (const a of agentes) a.tarefa = null;
        evento("tempestade", tick, [], sitios[0], primeiraVez("ev_tempestade") ? 9 : 7, { abrigos: destruidos });
        continue;
      }
      evento(ep.tipo, tick, [], sitios[0], ep.tipo === "fim_seca" ? 5 : primeiraVez(`ev_${ep.tipo}`) ? 9 : 7);
    }
  };

  // ---------- Loop principal ----------
  evento("inicio", 0, [], mapa.naufragio, 10);
  for (let tick = 0; tick < totalTicks; tick++) {
    if (tick > 0 && tick % TICKS_POR_DIA === 0) fecharDia(tick);
    programado(tick);
    if (tick > 0 && tick % (TICKS_POR_DIA * 365) === 0)
      evento("aniversario", tick + 4, [], sitios[0], 10, {
        ano: tick / (TICKS_POR_DIA * 365),
        vivos: agentes.filter((a) => a.vivo).length,
        nascimentos: total.nascimentos,
        mortes: total.mortes,
        rocas: construcoes.filter((c) => c.tipo === "roca" && ativa(c) && cultivoAtual(c)[1] === -1).length,
      });

    for (const a of agentes) {
      if (!a.vivo) continue;
      if (a.bebe) {
        acompanhar(a);
        continue;
      }
      const dormindo = a.estado === Estado.Oculto || a.estado === Estado.Dormindo;
      const mae = a.gravidaDesde >= 0 || tick - a.ultimoParto < P.amamentacaoDias * TICKS_POR_DIA;
      a.fome = Math.min(100, a.fome + (dormindo ? P.fomeDormindo : P.fomeAcordado + (mae ? P.fomeExtraMae : 0)));
      a.sede = Math.min(100, a.sede + (dormindo ? P.sedeDormindo : P.sedeAcordado));
      if (!dormindo) a.social = Math.min(100, a.social + 0.3);
      if (a.fome >= 100) a.saude -= P.perdaSaudeFome;
      if (a.sede >= 100) a.saude -= P.perdaSaudeSede;
      if (a.doente) {
        a.saude -= P.perdaSaudeDoente;
        if (rng.chance(P.curaNatural)) a.doente = false;
      } else if (a.fome < 60 && a.sede < 70) a.saude = Math.min(100, a.saude + P.recuperacaoSaude);
      if (a.saude <= 0) {
        morrer(a, tick, a.doente ? "doença" : a.sede >= 100 ? "sede" : "fome");
        continue;
      }
      if (!dormindo && a.fome > P.comerAcimaDe) comer(a, tick);

      const h = horaDoTick(tick);
      if ((h >= 21.5 || h < 5) && a.tarefa && a.tarefa.tipo !== "dormir" && a.tarefa.tipo !== "roubar" && a.tarefa.tipo !== "beber") {
        a.tarefa = null;
        a.rota = [];
      }
      if (!a.tarefa) {
        a.tarefa = escolher(a, tick);
        a.rota = [];
      }
      executar(a, tick);
    }

    // Contágio
    for (const a of agentes) {
      if (!a.vivo || !a.doente) continue;
      for (const b of agentes) {
        if (b.vivo && !b.bebe && !b.doente && cheb(a, b) <= 1 && rng.chance(P.contagio)) adoecer(b, tick, "contágio");
      }
    }

    if (gravar) {
      const q = new Int16Array(agentes.length * 3);
      for (let i = 0; i < agentes.length; i++) {
        const a = agentes[i];
        q[i * 3] = a.x;
        q[i * 3 + 1] = a.y;
        q[i * 3 + 2] = a.estado;
      }
      brutos.push(q);
    }
  }
  fecharDia(totalTicks);
  evento("fim", totalTicks - 1, [], mapa.naufragio, 10);
  eventos.sort((a, b) => a.tick - b.tick);
  eventos.forEach((e, i) => (e.id = `e${i}`));

  const vivos = agentes.filter((a) => a.vivo);
  const ultimo = dias[dias.length - 1];
  const tamanhos = [...grupoDoSitio.values()].map((g) => ({ g, n: membros(g.grupo.sitio).length })).sort((a, b) => b.n - a.n);
  const replay: Replay = {
    versao: 3,
    cenario,
    seed,
    ticksPorDia: TICKS_POR_DIA,
    totalTicks,
    mapa: { tamanho: mapa.tamanho, tiles: mapa.tiles },
    objetos: mapa.objetos,
    sitios,
    construcoes,
    grupos: estadosGrupo.map((g) => g.grupo),
    gruposPorDia,
    lideresPorDia,
    agentes: agentes.map((a) => a.info),
    quadros: [],
    quadroTicks: [],
    baloes,
    dias,
    eventos,
    resultado: {
      seed,
      sobreviventes: vivos.filter((a) => !a.bebe).length,
      mortes: total.mortes,
      roubos: total.roubos,
      partilhas: total.partilhas,
      grupos: ultimo.grupos,
      abrigos: ultimo.abrigos,
      diaPrimeiraMorte,
      maiorGrupo: tamanhos[0]?.g.grupo.nome ?? null,
      nascimentos: total.nascimentos,
      populacao: vivos.length,
    },
  };
  return { replay, brutos };
}
