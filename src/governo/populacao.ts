// Gera a cidade do cenário: pessoas, famílias, casas, empresas, servidores, renda e quem conhece quem.
// As empresas, os servidores e os salários vêm do bloco "municipio" do cenário (um município real, na escala
// que você escolher). A cidade é a mesma em todas as seeds e nas duas gêmeas.

import { CasaG, CenarioGoverno, FirmaG, LugarG, MunicipioModelo, OcupacaoG, PessoaG, Setor } from "../shared/governo";
import { Rng } from "../sim/rng";
import { SOBRENOMES, nomesDaGeracao } from "../cidade/nomes";

export interface CidadeG {
  pessoas: PessoaG[];
  casas: CasaG[];
  lugares: LugarG[];
  firmas: FirmaG[];
  /** contatos de cada pessoa (ids), com quem conversa sobre a cidade */
  contatos: number[][];
  /** casas de parentes */
  parentes: [number, number][];
}

/** Os oito setores que o cenário tem de precificar em `municipio.salarioSetor`. */
export const SETORES: Setor[] = ["industria", "comercio", "servicos", "transporte", "alimentacao", "construcao", "educacao", "saude"];

/**
 * O município-modelo vem do cenário, no bloco `"municipio"`: as empresas (setor, nome, empregos contando o dono,
 * dono de fora?, salário em SM), os servidores por área, o salário do servidor em SM e o salário médio de cada
 * setor. Tire os números de um município real (Cempre/SIDRA para empresas e salários, Siconfi para a folha da
 * prefeitura) e divida pela escala do cenário. O formato está em `cenarios/LEIAME.md`.
 */
export function municipioDe(c: CenarioGoverno): Required<Pick<MunicipioModelo, "firmas" | "servidores" | "salarioServidorSM">> & { salarioSetor: Record<Setor, number>; personagens: Record<string, string>; firmaTransferencia?: string } {
  const m = c.municipio;
  if (!m) throw new Error('O cenário precisa do bloco "municipio" (firmas, servidores, salarioServidorSM, salarioSetor): veja cenarios/LEIAME.md.');
  if (!m.firmas?.length) throw new Error('"municipio.firmas" está vazio: liste as empresas da cidade (setor, nome, empregos).');
  if (!m.servidores?.length) throw new Error('"municipio.servidores" está vazio: liste quantos servidores cada área da prefeitura tem.');
  const semSalario = SETORES.filter((s) => typeof m.salarioSetor?.[s] !== "number");
  if (semSalario.length) throw new Error(`"municipio.salarioSetor" precisa do salário médio (em salários mínimos) de cada setor; faltam: ${semSalario.join(", ")}.`);
  return {
    firmas: m.firmas,
    servidores: m.servidores,
    salarioServidorSM: m.salarioServidorSM,
    salarioSetor: m.salarioSetor as Record<Setor, number>,
    personagens: { ...((m.personagens ?? {}) as Record<string, string>) },
    firmaTransferencia: m.firmaTransferencia,
  };
}

/** Personagens: o perfil que cada um precisa ter. */
export const PERSONAGENS = {
  rosa: { nome: "Rosa", descricao: "enfermeira do posto, servidora" },
  tais: { nome: "Taís", descricao: "professora da escola municipal" },
  anderson: { nome: "Anderson", descricao: "dono de fábrica" },
  joana: { nome: "Joana", descricao: "dona da mercearia do bairro" },
  edson: { nome: "Edson", descricao: "desempregado, procura serviço" },
  nair: { nome: "Dona Nair", descricao: "aposentada, mora sozinha" },
  carlos: { nome: "Carlos", descricao: "trabalha na maior indústria da cidade" },
  marcio: { nome: "Márcio", descricao: "dono da Casa de Material, candidato da oposição" },
} as const;
export type PapelG = keyof typeof PERSONAGENS;

const PUBLICOS: [LugarG["tipo"], string][] = [
  ["prefeitura", "Prefeitura"],
  ["camara", "Câmara Municipal"],
  ["escola", "Escola Municipal"],
  ["escola", "Creche Municipal"],
  ["posto", "Posto de Saúde da Família"],
  ["posto", "UBS Central"],
  ["hospital", "Hospital e Maternidade"],
  ["praca", "Praça da Matriz"],
  ["igreja", "Igreja Matriz"],
  ["igreja_ev", "Igreja Evangélica"],
  ["campo", "Campo de Futebol"],
  ["roca", "Sítio Boa Vista"],
  ["roca", "Sítio Santa Luzia"],
  ["roca", "Fazenda Água Limpa"],
  ["fora", "Presidente Prudente"],
];

/** Mulheres em cada setor (Censo/RAIS: proporções típicas do interior paulista; só define quem ocupa a vaga). */
const PREF_F: Record<string, number> = {
  industria: 0.3, comercio: 0.5, servicos: 0.5, transporte: 0.12, alimentacao: 0.6, construcao: 0.08, educacao: 0.8, saude: 0.78,
  escola: 0.85, administracao: 0.6, urbano: 0.15, fora: 0.4, informal: 0.4, desempregado: 0.5, lar: 0.93,
};

export function gerarCidadeG(c: CenarioGoverno, rng: Rng): CidadeG {
  const SM = c.salarioMinimo;
  const M = municipioDe(c);

  // ---------- Idades e sexo (Censo 2022, SIDRA 9514) ----------
  const soma = c.faixasIdade.reduce((s, v) => s + v, 0);
  const idades: number[] = [];
  c.faixasIdade.forEach((v, i) => {
    const q = Math.round((v / soma) * c.populacao);
    for (let k = 0; k < q; k++) idades.push(i * 5 + rng.int(0, 4));
  });
  while (idades.length < c.populacao) idades.push(rng.int(20, 59));
  idades.length = c.populacao;
  rng.shuffle(idades);

  const pessoas: PessoaG[] = idades.map((idade, id) => {
    // proporção de mulheres do Censo (um pouco acima de 50%); mais mulheres entre os idosos
    const pF = idade >= 70 ? 0.58 : idade >= 40 ? 0.52 : 0.49;
    const sexo = rng.chance(pF) ? "F" : "M";
    const v = rng.next();
    return {
      id,
      nome: rng.pick(nomesDaGeracao(idade, sexo)),
      sobrenome: "",
      idade,
      sexo,
      casa: -1,
      ocupacao: "crianca",
      firma: null,
      renda: 0,
      empreendedor: rng.traco(0.35, 0.22),
      sociabilidade: rng.traco(0.5, 0.2),
      descrenca: rng.traco(0.5, 0.2),
      religiao: v < 0.57 ? "catolica" : v < 0.87 ? "evangelica" : "nenhuma",
    } satisfies PessoaG;
  });

  // ---------- Famílias e casas (mesma lógica do motor da cidade) ----------
  const { casas, parentes } = familias(pessoas, rng);

  // ---------- Lugares e empresas ----------
  const lugares: LugarG[] = PUBLICOS.map(([tipo, nome], id) => ({ id, tipo, nome }));
  const firmas: FirmaG[] = M.firmas.map(([setor, nome, empregos], id) => {
    const lugar = lugares.length;
    lugares.push({ id: lugar, tipo: "firma", nome, firma: id });
    return { id, nome, setor, dono: null, empregos0: empregos, lugar, abertura: 0 };
  });

  // ---------- Ocupações ----------
  for (const p of pessoas) {
    if (p.idade < 6) p.ocupacao = "crianca";
    else if (p.idade < 16) p.ocupacao = "estudante";
    else if (p.idade < 18) p.ocupacao = rng.chance(0.85) ? "estudante" : "informal";
    else if (aposenta(p)) p.ocupacao = "aposentado";
    else if (p.idade <= 24 && rng.chance(0.22)) p.ocupacao = "estudante";
    else p.ocupacao = "lar"; // provisório: as vagas abaixo tiram daqui
  }
  const livres = () => pessoas.filter((p) => p.ocupacao === "lar" && p.idade >= 18);
  const escolher = (chave: string, filtro: (p: PessoaG) => boolean = () => true) => {
    const cands = livres().filter(filtro);
    if (!cands.length) return null;
    const pf = PREF_F[chave] ?? 0.5;
    const doSexo = cands.filter((p) => p.sexo === (rng.chance(pf) ? "F" : "M"));
    return rng.pick(doSexo.length ? doSexo : cands);
  };
  const faixa = (sm: number) => Math.max(SM, Math.round(sm * SM * Math.exp(rng.range(-0.3, 0.3))));

  // servidores
  for (const [area, n] of M.servidores)
    for (let k = 0; k < n; k++) {
      const p = escolher(area, (q) => q.idade >= 21);
      if (!p) break;
      p.ocupacao = "servidor";
      p.area = area;
      p.renda = faixa(M.salarioServidorSM);
    }
  // empresas: primeiro o dono, depois os empregados
  M.firmas.forEach(([setor, , empregos, donoDeFora, salarioSM], id) => {
    for (let k = 0; k < empregos; k++) {
      const dono = k === 0 && !donoDeFora;
      const p = escolher(setor, (q) => (dono ? q.idade >= 26 : true));
      if (!p) break;
      p.firma = id;
      if (dono) {
        p.ocupacao = "dono";
        firmas[id].dono = p.id;
        p.empreendedor = Math.max(p.empreendedor, 0.6);
        p.renda = 0; // o dono vive do lucro (o motor calcula)
      } else {
        p.ocupacao = "empregado";
        p.renda = faixa(salarioSM ?? M.salarioSetor[setor]);
      }
    }
  });
  // os salários do Cempre são de 2021 em SM de 2021; aqui o SM é o de 2023, então a proporção se mantém
  // trabalho fora (Presidente Prudente fica a 20 km), informal e desemprego (PNAD Contínua SP, 2º tri 2026:
  // desocupação 5,4%, informalidade 29,2% em 2025)
  const adultosForca = () => pessoas.filter((p) => p.idade >= 18 && !["aposentado", "estudante"].includes(p.ocupacao)).length;
  const metaFora = Math.round(c.populacao * 0.09);
  for (let k = 0; k < metaFora; k++) {
    const p = escolher("fora", (q) => q.idade <= 58);
    if (!p) break;
    p.ocupacao = "fora";
    p.renda = faixa(2.0);
  }
  const ocupadosAteAqui = pessoas.filter((p) => ["servidor", "empregado", "dono", "fora"].includes(p.ocupacao)).length;
  const metaInformal = Math.round((ocupadosAteAqui * 0.292) / (1 - 0.292));
  for (let k = 0; k < metaInformal; k++) {
    const p = escolher("informal");
    if (!p) break;
    p.ocupacao = "informal";
    p.renda = faixa(1.1);
  }
  const ocupados = pessoas.filter((p) => ["servidor", "empregado", "dono", "fora", "informal"].includes(p.ocupacao)).length;
  const metaDesemp = Math.round((ocupados * 0.054) / (1 - 0.054));
  for (let k = 0; k < metaDesemp; k++) {
    const p = escolher("desempregado", (q) => q.idade <= 60);
    if (!p) break;
    p.ocupacao = "desempregado";
  }
  void adultosForca;
  // aposentados: 70% com 1 salário mínimo (INSS: ~2/3 dos benefícios são de 1 SM)
  for (const p of pessoas) if (p.ocupacao === "aposentado") p.renda = rng.chance(0.7) ? SM : faixa(1.9);

  // ---------- Personagens ----------
  const usados = new Set<number>();
  const plantar = (papel: PapelG, perfil: (p: PessoaG) => boolean, extra: (p: PessoaG) => boolean = () => true) => {
    const base = pessoas.filter((p) => !usados.has(p.id) && perfil(p));
    const cands = base.filter(extra);
    // se o município do cenário não tem ninguém no perfil exato, vale qualquer adulto ainda livre
    const solta = () => pessoas.filter((p) => !usados.has(p.id) && p.idade >= 18);
    const p = rng.pick(cands.length ? cands : base.length ? base : solta());
    usados.add(p.id);
    p.papel = papel;
    p.nome = PERSONAGENS[papel].nome.replace("Dona ", "");
    p.descricao = PERSONAGENS[papel].descricao;
    return p;
  };
  const tam = (p: PessoaG) => casas[p.casa].moradores.length;
  plantar("rosa", (p) => p.ocupacao === "servidor" && p.area === "saude" && p.sexo === "F" && p.idade >= 30 && p.idade <= 45);
  plantar("tais", (p) => p.ocupacao === "servidor" && p.area === "escola" && p.sexo === "F" && p.idade >= 25 && p.idade <= 40);
  /** A empresa de cada personagem: o cenário pode nomeá-la em `municipio.personagens`; senão, vale o porte. */
  const porPorte = (setor: Setor | null, local: boolean, menor = false) => {
    let escolhida = -1;
    M.firmas.forEach((f, i) => {
      if (setor && f[0] !== setor) return;
      if (local && f[3]) return;
      if (escolhida < 0 || (menor ? f[2] < M.firmas[escolhida][2] : f[2] > M.firmas[escolhida][2])) escolhida = i;
    });
    return escolhida;
  };
  const primeira = (...opcoes: number[]) => opcoes.find((i) => i >= 0) ?? 0;
  const firmaDe = (papel: string) => {
    const nomeada = M.personagens[papel] ? M.firmas.findIndex((f) => f[1] === M.personagens[papel]) : -1;
    if (nomeada >= 0) return nomeada;
    if (papel === "anderson") return primeira(porPorte("industria", true), porPorte(null, true), porPorte(null, false));
    if (papel === "joana") return primeira(porPorte("comercio", true, true), porPorte(null, true, true));
    if (papel === "marcio") return primeira(porPorte("construcao", true), porPorte("comercio", true), porPorte(null, true));
    return primeira(porPorte(null, false));
  };
  plantar("anderson", (p) => p.ocupacao === "dono" && p.firma === firmaDe("anderson"));
  plantar("joana", (p) => p.ocupacao === "dono" && p.firma === firmaDe("joana"));
  plantar("edson", (p) => p.ocupacao === "desempregado" && p.sexo === "M" && p.idade >= 28 && p.idade <= 45, (p) => tam(p) >= 3);
  plantar("nair", (p) => p.ocupacao === "aposentado" && p.sexo === "F" && p.idade >= 70 && p.idade <= 78, (p) => tam(p) === 1);
  plantar("carlos", (p) => p.ocupacao === "empregado" && p.firma === firmaDe("carlos") && p.sexo === "M" && p.idade >= 25 && p.idade <= 50, (p) => tam(p) >= 3);
  plantar("marcio", (p) => p.ocupacao === "dono" && p.firma === firmaDe("marcio"));
  const nair = pessoas.find((p) => p.papel === "nair")!;
  nair.nome = "Nair";

  // ---------- Quem conversa com quem ----------
  const contatosSet: Set<number>[] = pessoas.map(() => new Set());
  const ligar = (a: number, b: number) => {
    if (a === b) return;
    contatosSet[a].add(b);
    contatosSet[b].add(a);
  };
  for (const k of casas) for (const a of k.moradores) for (const b of k.moradores) if (a < b) ligar(a, b);
  for (const [ka, kb] of parentes) for (const a of casas[ka].moradores) for (const b of casas[kb].moradores) ligar(a, b);
  const porRua = new Map<number, number[]>();
  for (const k of casas) for (const m of k.moradores) if (pessoas[m].idade >= 14) porRua.set(k.rua, [...(porRua.get(k.rua) ?? []), m]);
  for (const lista of porRua.values()) for (const a of lista) for (let j = 0; j < 3; j++) ligar(a, rng.pick(lista));
  const porTrabalho = new Map<string, number[]>();
  for (const p of pessoas) {
    const chave = p.firma !== null ? `f${p.firma}` : p.ocupacao === "servidor" ? `s${p.area}` : p.ocupacao === "fora" ? "fora" : "";
    if (chave) porTrabalho.set(chave, [...(porTrabalho.get(chave) ?? []), p.id]);
  }
  for (const lista of porTrabalho.values()) for (const a of lista) for (let j = 0; j < Math.min(5, lista.length - 1); j++) ligar(a, rng.pick(lista));
  for (const rel of ["catolica", "evangelica"] as const) {
    const fieis = pessoas.filter((p) => p.religiao === rel && p.idade >= 14).map((p) => p.id);
    for (const a of fieis) for (let j = 0; j < 3; j++) ligar(a, rng.pick(fieis));
  }
  const adultos = pessoas.filter((p) => p.idade >= 16).map((p) => p.id);
  for (const a of adultos) {
    const n = Math.round(2 + pessoas[a].sociabilidade * 8);
    for (let j = 0; j < n; j++) ligar(a, rng.pick(adultos));
  }
  const contatos = contatosSet.map((s) => [...s].sort((x, y) => x - y));

  return { pessoas, casas, lugares, firmas, contatos, parentes };
}

/** Aposentadoria: idade mínima da reforma de 2019 (65 homens, 62 mulheres); parte se aposenta antes (tempo de contribuição, rural). */
export function aposenta(p: Pick<PessoaG, "idade" | "sexo" | "id">): boolean {
  const min = p.sexo === "M" ? 65 : 62;
  if (p.idade >= min) return true;
  if (p.idade >= 58) return (p.id * 7919) % 100 < 40;
  return false;
}

export function familias(pessoas: PessoaG[], rng: Rng): { casas: CasaG[]; parentes: [number, number][] } {
  const N = pessoas.length;
  const conjuge = new Int32Array(N).fill(-1);
  const chanceCasada = (i: number) => (i < 20 ? 0 : i < 25 ? 0.25 : i < 30 ? 0.45 : i < 60 ? 0.62 : i < 70 ? 0.55 : 0.35);
  const homens = pessoas.filter((p) => p.sexo === "M" && p.idade >= 20);
  for (const m of rng.shuffle(pessoas.filter((p) => p.sexo === "F" && p.idade >= 20))) {
    if (!rng.chance(chanceCasada(m.idade))) continue;
    let cands = homens.filter((h) => conjuge[h.id] < 0 && h.idade >= m.idade - 2 && h.idade <= m.idade + 8);
    if (!cands.length) cands = homens.filter((h) => conjuge[h.id] < 0 && h.idade >= m.idade - 6 && h.idade <= m.idade + 14);
    if (!cands.length) continue;
    const h = rng.pick(cands);
    conjuge[m.id] = h.id;
    conjuge[h.id] = m.id;
  }
  const casas: CasaG[] = [];
  const parentes: [number, number][] = [];
  const morar = (p: number, casa: number) => {
    pessoas[p].casa = casa;
    casas[casa].moradores.push(p);
  };
  const novaCasa = (moradores: number[]) => {
    const casa: CasaG = { id: casas.length, bairro: "vila", rua: 0, aluguel: false, moradores: [] };
    casas.push(casa);
    for (const m of moradores) morar(m, casa.id);
    return casa;
  };
  for (const p of pessoas) if (p.sexo === "F" && conjuge[p.id] >= 0) novaCasa([p.id, conjuge[p.id]]);
  const filhosDe = new Map<number, number>();
  const mulheres = pessoas.filter((p) => p.sexo === "F" && p.idade >= 18);
  const escolherMae = (filho: PessoaG, preferirCasada: number) => {
    const cands = mulheres.filter((m) => m.idade - filho.idade >= 18 && m.idade - filho.idade <= 42 && (filhosDe.get(m.id) ?? 0) < 4 && m.id !== filho.id);
    if (!cands.length) return null;
    const casadas = cands.filter((m) => conjuge[m.id] >= 0);
    const m = casadas.length && rng.chance(preferirCasada) ? rng.pick(casadas) : rng.pick(cands);
    filhosDe.set(m.id, (filhosDe.get(m.id) ?? 0) + 1);
    return m;
  };
  const casaDaMae = (m: PessoaG) => (m.casa >= 0 ? m.casa : novaCasa([m.id]).id);
  for (const p of pessoas.filter((p) => p.idade < 18).sort((a, b) => b.idade - a.idade)) {
    const m = escolherMae(p, 0.8);
    if (m) morar(p.id, casaDaMae(m));
    else novaCasa([p.id]);
  }
  for (const p of pessoas.filter((p) => p.idade >= 18 && p.casa < 0 && p.idade < 60)) {
    const chanceComPais = p.idade < 30 ? 0.8 : p.idade < 45 ? 0.35 : 0.15;
    const m = rng.chance(chanceComPais) ? escolherMae(p, 0.85) : null;
    if (m) morar(p.id, casaDaMae(m));
    else {
      const casa = novaCasa([p.id]);
      const mae = escolherMae(p, 0.5);
      if (mae && mae.casa >= 0) parentes.push([casa.id, mae.casa]);
    }
  }
  for (const p of pessoas.filter((p) => p.idade >= 60 && p.casa < 0)) {
    const filhos = pessoas.filter((f) => f.casa >= 0 && p.idade - f.idade >= 18 && p.idade - f.idade <= 42);
    if (filhos.length && rng.chance(0.45)) morar(p.id, rng.pick(filhos).casa);
    else {
      const casa = novaCasa([p.id]);
      if (filhos.length) parentes.push([casa.id, rng.pick(filhos).casa]);
    }
  }
  for (const casa of casas.filter((k) => k.moradores.length && k.moradores.every((m) => pessoas[m].idade < 18))) {
    const avos = casas.filter((k) => k.moradores.some((m) => pessoas[m].idade >= 45));
    const destino = rng.pick(avos);
    for (const m of casa.moradores) {
      pessoas[m].casa = destino.id;
      destino.moradores.push(m);
    }
    casa.moradores = [];
  }
  const cheias = casas.filter((k) => k.moradores.length > 0);
  const novoId = new Map(cheias.map((k, i) => [k.id, i]));
  rng.shuffle(cheias).forEach((k, i) => {
    novoId.set(k.id, i);
    k.id = i;
    for (const m of k.moradores) pessoas[m].casa = i;
  });
  const par = parentes
    .map(([a, b]) => [novoId.get(a), novoId.get(b)] as const)
    .filter((x): x is [number, number] => x[0] !== undefined && x[1] !== undefined && x[0] !== x[1]);
  const sobrenomeDaCasa = cheias.map(() => rng.pick(SOBRENOMES));
  for (const [a, b] of par) if (rng.chance(0.7)) sobrenomeDaCasa[a] = sobrenomeDaCasa[b];
  for (const p of pessoas) p.sobrenome = sobrenomeDaCasa[p.casa];
  cheias.forEach((k, i) => {
    k.bairro = i < cheias.length * 0.3 ? "centro" : i < cheias.length * 0.9 ? "vila" : "sitio";
    k.rua = Math.floor(i / 12);
    // Censo 2022 (SP): ~22% dos domicílios são alugados
    k.aluguel = k.bairro !== "sitio" && rng.chance(0.22);
  });
  return { casas: cheias, parentes: par };
}

export type { OcupacaoG };
