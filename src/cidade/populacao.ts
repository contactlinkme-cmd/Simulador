// Gera a cidade: pessoas, famílias, casas, empregos, renda e quem conhece quem.
// As proporções vêm do município-modelo do cenário (campo `faixasIdade`, do Censo do IBGE).

import { CasaCidade, CenarioCidade, LugarCidade, Ocupacao, PessoaCidade, TipoLugar, TracosCidade } from "../shared/cidade";
import { Rng } from "../sim/rng";
import { SOBRENOMES, nomesDaGeracao } from "./nomes";

export interface Cidade {
  pessoas: PessoaCidade[];
  casas: CasaCidade[];
  lugares: LugarCidade[];
  /** laços iniciais [a, b, afinidade] (valem nos dois sentidos) */
  lacos: [number, number, number][];
  /** casas de parentes (pais, filhos, irmãos) */
  parentes: [number, number][];
}

/** Os personagens principais e o perfil que cada um precisa ter. */
export const PERSONAGENS = {
  antonio: { nome: "Antônio", descricao: "aposentado, viúvo, mora sozinho" },
  cida: { nome: "Cida", descricao: "dona da mercearia" },
  lucas: { nome: "Lucas", descricao: "desempregado, mora com a mãe" },
  patricia: { nome: "Patrícia", descricao: "técnica de enfermagem do posto" },
  ze: { nome: "Zé Carlos", descricao: "tem roça e uma caminhonete" },
  marina: { nome: "Marina", descricao: "professora, solteira" },
  paulo: { nome: "Paulo", descricao: "vereador" },
  robson: { nome: "Robson", descricao: "vive de rolo" },
  lurdes: { nome: "Lurdes", descricao: "conhece todo mundo" },
  valdir: { nome: "Valdir", descricao: "prefeito" },
} as const;
export type Papel = keyof typeof PERSONAGENS;
export const PAPEIS_SIM: Papel[] = ["antonio", "cida", "lucas", "patricia", "ze", "marina", "paulo"];

const LUGARES: [TipoLugar, string][] = [
  ["prefeitura", "Prefeitura"],
  ["camara", "Câmara Municipal"],
  ["escola", "Escola Municipal"],
  ["posto", "Posto de Saúde"],
  ["mercearia", "Mercearia da Cida"],
  ["mercearia", "Mercado São José"],
  ["mercearia", "Mercadinho Bom Preço"],
  ["padaria", "Padaria Central"],
  ["bar", "Bar do Tião"],
  ["bar", "Bar da Praça"],
  ["loja", "Casa de Material"],
  ["loja", "Farmácia"],
  ["loja", "Loja de Roupas"],
  ["loja", "Açougue"],
  ["loja", "Oficina"],
  ["loja", "Salão"],
  ["loja", "Lanchonete"],
  ["igreja", "Igreja Matriz"],
  ["igreja_ev", "Igreja Evangélica"],
  ["igreja_ev", "Congregação"],
  ["praca", "Praça"],
  ["campo", "Campo de Futebol"],
  ["banco", "Lotérica"],
  ["roca", "Sítio Boa Vista"],
  ["roca", "Sítio Santa Luzia"],
  ["roca", "Fazenda Água Limpa"],
  ["roca", "Sítio Três Irmãos"],
  ["roca", "Fazenda São Pedro"],
  ["roca", "Sítio Recanto"],
  ["fora", "Cidade vizinha"],
];

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function gerarCidade(c: CenarioCidade, rng: Rng): Cidade {
  const SM = c.salarioMinimo;
  const lugares: LugarCidade[] = LUGARES.map(([tipo, nome], id) => ({ id, tipo, nome }));
  const lugaresDo = (t: TipoLugar) => lugares.filter((l) => l.tipo === t);

  // ---------- Idades e sexo ----------
  const somaFaixas = c.faixasIdade.reduce((s, v) => s + v, 0);
  const idades: number[] = [];
  c.faixasIdade.forEach((v, i) => {
    const q = Math.round((v / somaFaixas) * c.populacao);
    for (let k = 0; k < q; k++) idades.push(i * 5 + rng.int(0, 4));
  });
  while (idades.length < c.populacao) idades.push(rng.int(20, 59));
  idades.length = c.populacao;
  rng.shuffle(idades);

  const pessoas: PessoaCidade[] = idades.map((idade, id) => {
    const pF = idade >= 70 ? 0.57 : idade >= 40 ? 0.52 : 0.49;
    const sexo = rng.chance(pF) ? "F" : "M";
    return {
      id,
      nome: rng.pick(nomesDaGeracao(idade, sexo)),
      sobrenome: "",
      idade,
      sexo,
      casa: -1,
      ocupacao: "crianca",
      trabalho: null,
      grupo: "cidade",
      gemeo: null,
      tracos: tracos(rng, idade, sexo),
      renda: 0,
      veiculo: null,
      religiao: "nenhuma",
    } satisfies PessoaCidade;
  });

  // ---------- Casais ----------
  const conjuge = new Int32Array(c.populacao).fill(-1);
  const chanceCasada = (i: number) => (i < 20 ? 0 : i < 25 ? 0.25 : i < 30 ? 0.45 : i < 60 ? 0.62 : i < 70 ? 0.55 : 0.35);
  const homensLivres = pessoas.filter((p) => p.sexo === "M" && p.idade >= 20);
  for (const m of rng.shuffle(pessoas.filter((p) => p.sexo === "F" && p.idade >= 20))) {
    if (!rng.chance(chanceCasada(m.idade))) continue;
    let cands = homensLivres.filter((h) => conjuge[h.id] < 0 && h.idade >= m.idade - 2 && h.idade <= m.idade + 8);
    if (!cands.length) cands = homensLivres.filter((h) => conjuge[h.id] < 0 && h.idade >= m.idade - 6 && h.idade <= m.idade + 14);
    if (!cands.length) continue;
    const h = rng.pick(cands);
    conjuge[m.id] = h.id;
    conjuge[h.id] = m.id;
  }

  // ---------- Casas ----------
  const casas: CasaCidade[] = [];
  const parentes: [number, number][] = [];
  const novaCasa = (moradores: number[]) => {
    const casa: CasaCidade = { id: casas.length, rua: 0, bairro: "vila", aluguel: false, moradores: [] };
    casas.push(casa);
    for (const m of moradores) morar(m, casa.id);
    return casa;
  };
  const morar = (p: number, casa: number) => {
    pessoas[p].casa = casa;
    casas[casa].moradores.push(p);
  };
  for (const p of pessoas) if (p.sexo === "F" && conjuge[p.id] >= 0) novaCasa([p.id, conjuge[p.id]]);

  // mães possíveis: mulheres com idade entre 18 e 42 anos a mais que o filho
  const filhosDe = new Map<number, number>();
  const maeDe = new Map<number, number>();
  const mulheres = pessoas.filter((p) => p.sexo === "F" && p.idade >= 18);
  const escolherMae = (filho: PessoaCidade, preferirCasada: number) => {
    const cands = mulheres.filter((m) => m.idade - filho.idade >= 18 && m.idade - filho.idade <= 42 && (filhosDe.get(m.id) ?? 0) < 4 && m.id !== filho.id);
    if (!cands.length) return null;
    const casadas = cands.filter((m) => conjuge[m.id] >= 0);
    const m = casadas.length && rng.chance(preferirCasada) ? rng.pick(casadas) : rng.pick(cands);
    filhosDe.set(m.id, (filhosDe.get(m.id) ?? 0) + 1);
    maeDe.set(filho.id, m.id);
    return m;
  };
  const casaDaMae = (m: PessoaCidade) => (m.casa >= 0 ? m.casa : novaCasa([m.id]).id);

  // crianças e adolescentes moram com a mãe
  for (const p of pessoas.filter((p) => p.idade < 18).sort((a, b) => b.idade - a.idade)) {
    const m = escolherMae(p, 0.8);
    if (m) morar(p.id, casaDaMae(m));
    else novaCasa([p.id]); // raro: vira "mora com os avós" logo abaixo
  }
  // adultos solteiros: muitos jovens ainda moram com os pais
  for (const p of pessoas.filter((p) => p.idade >= 18 && p.casa < 0 && p.idade < 60)) {
    const chanceComPais = p.idade < 30 ? 0.85 : p.idade < 45 ? 0.4 : 0.2;
    const m = rng.chance(chanceComPais) ? escolherMae(p, 0.85) : null;
    if (m) morar(p.id, casaDaMae(m));
    else {
      const casa = novaCasa([p.id]);
      const mae = escolherMae(p, 0.5); // a família existe, mas em outra casa
      if (mae && mae.casa >= 0) parentes.push([casa.id, mae.casa]);
    }
  }
  // idosos sem cônjuge: a maioria mora sozinha, perto dos filhos
  for (const p of pessoas.filter((p) => p.idade >= 60 && p.casa < 0)) {
    const filhos = pessoas.filter((f) => f.casa >= 0 && p.idade - f.idade >= 18 && p.idade - f.idade <= 42);
    if (filhos.length && rng.chance(0.5)) morar(p.id, rng.pick(filhos).casa);
    else {
      const casa = novaCasa([p.id]);
      if (filhos.length) parentes.push([casa.id, rng.pick(filhos).casa]);
    }
  }
  // crianças que ficaram sem mãe possível moram com os avós
  for (const casa of casas.filter((k) => k.moradores.every((m) => pessoas[m].idade < 18))) {
    const avos = casas.filter((k) => k.moradores.some((m) => pessoas[m].idade >= 45));
    const destino = rng.pick(avos);
    for (const m of casa.moradores) {
      pessoas[m].casa = destino.id;
      destino.moradores.push(m);
    }
    casa.moradores = [];
  }
  // casas vazias saem; renumera
  const cheias = casas.filter((k) => k.moradores.length > 0);
  const novoId = new Map(cheias.map((k, i) => [k.id, i]));
  cheias.forEach((k, i) => {
    k.id = i;
    for (const m of k.moradores) pessoas[m].casa = i;
  });
  casas.length = 0;
  casas.push(...cheias);
  const parentesOk = parentes.map(([a, b]) => [novoId.get(a), novoId.get(b)] as const).filter((x): x is [number, number] => x[0] !== undefined && x[1] !== undefined && x[0] !== x[1]);

  // pais que moram com os filhos pequenos: mesma família, mesmo sobrenome
  rng.shuffle(casas).forEach((k, i) => {
    k.id = i;
    for (const m of k.moradores) pessoas[m].casa = i;
  });
  const sobrenomeDaCasa = casas.map(() => rng.pick(SOBRENOMES));
  for (const [a, b] of parentesOk) if (rng.chance(0.7)) sobrenomeDaCasa[a] = sobrenomeDaCasa[b];
  for (const p of pessoas) p.sobrenome = sobrenomeDaCasa[p.casa];

  // bairro, rua e aluguel
  casas.forEach((k, i) => {
    k.bairro = i < casas.length * 0.25 ? "centro" : i < casas.length * 0.85 ? "vila" : "sitio";
    k.rua = Math.floor(i / 12);
    k.aluguel = k.bairro !== "sitio" && rng.chance(0.25);
  });

  // ---------- Ocupações e renda ----------
  for (const p of pessoas) {
    if (p.idade < 6) p.ocupacao = "crianca";
    else if (p.idade < 16) p.ocupacao = "estudante";
    else if (p.idade < 18) p.ocupacao = rng.chance(0.2) ? "bico" : "estudante";
    else if (p.idade >= 60 || (p.sexo === "F" && p.idade >= 55 && rng.chance(0.15))) p.ocupacao = "aposentado";
    else p.ocupacao = "bico";
  }
  const preferenciaF: Partial<Record<Ocupacao, number>> = { roca: 0.25, lar: 0.92, prefeitura: 0.62, comercio: 0.55, comerciante: 0.45, fora: 0.4, desempregado: 0.5, estudante: 0.55 };
  const ordem: Ocupacao[] = ["prefeito", "estudante", "prefeitura", "comerciante", "comercio", "roca", "fora", "lar", "desempregado"];
  const livres = () => pessoas.filter((p) => p.ocupacao === "bico" && p.idade >= 18 && p.idade < 60);
  for (const oc of ordem) {
    const meta = oc === "prefeito" ? 1 : (c.ocupacoes[oc] ?? 0);
    for (let k = 0; k < meta; k++) {
      let cands = livres();
      if (oc === "estudante") cands = cands.filter((p) => p.idade <= 24);
      if (oc === "prefeito") cands = cands.filter((p) => p.sexo === "M" && p.idade >= 50);
      if (oc === "comerciante") cands = cands.filter((p) => p.idade >= 28);
      if (!cands.length) break;
      const pf = preferenciaF[oc] ?? 0.5;
      const doSexo = cands.filter((p) => p.sexo === (rng.chance(pf) ? "F" : "M"));
      rng.pick(doSexo.length ? doSexo : cands).ocupacao = oc;
    }
  }

  // locais de trabalho
  const negocios = lugares.filter((l) => ["mercearia", "padaria", "bar", "loja"].includes(l.tipo));
  rng.shuffle(pessoas.filter((p) => p.ocupacao === "comerciante")).forEach((p, i) => {
    if (i < negocios.length) {
      negocios[i].dono = p.id;
      p.trabalho = negocios[i].id;
    } else p.trabalho = rng.pick(negocios).id; // sócio ou pequeno negócio sem ponto no mapa
  });
  const sede = lugaresDo("prefeitura")[0].id, escola = lugaresDo("escola")[0].id, posto = lugaresDo("posto")[0].id;
  for (const p of pessoas) {
    if (p.ocupacao === "prefeitura") {
      const u = rng.next();
      p.trabalho = u < 0.4 ? escola : u < 0.6 ? posto : sede;
      p.estavel = rng.chance(0.8);
    } else if (p.ocupacao === "prefeito") p.trabalho = sede;
    else if (p.ocupacao === "comercio") p.trabalho = rng.pick(negocios).id;
    else if (p.ocupacao === "roca") p.trabalho = rng.pick(lugaresDo("roca")).id;
    else if (p.ocupacao === "fora") p.trabalho = lugaresDo("fora")[0].id;
  }

  // renda mensal (múltiplos do salário mínimo; ver a tabela de dados no LEIAME)
  const faixa = (a: number, b: number) => Math.round(SM * rng.range(a, b));
  for (const p of pessoas) {
    const r: Record<Ocupacao, () => number> = {
      crianca: () => 0,
      estudante: () => 0,
      lar: () => 0,
      desempregado: () => 0,
      aposentado: () => (rng.chance(0.7) ? SM : faixa(1.2, 3.5)),
      prefeitura: () => faixa(1.3, 2.9),
      comercio: () => faixa(1.0, 1.6),
      comerciante: () => faixa(1.5, 4.5),
      roca: () => faixa(1.0, 1.6),
      fora: () => faixa(1.3, 3.0),
      bico: () => faixa(0.4, 1.2),
      prefeito: () => SM * 8,
    };
    p.renda = r[p.ocupacao]();
  }
  // Câmara: 9 vereadores, com subsídio além do próprio trabalho
  for (const p of rng.shuffle(pessoas.filter((p) => p.idade >= 30 && p.idade <= 66 && p.ocupacao !== "prefeito")).slice(0, 9)) {
    p.vereador = true;
    p.renda += SM * 2;
  }

  // veículo (por casa, com o adulto de maior renda) e religião (por casa)
  for (const k of casas) {
    const adultos = k.moradores.map((m) => pessoas[m]).filter((p) => p.idade >= 18).sort((a, b) => b.renda - a.renda);
    const rendaCasa = adultos.reduce((s, p) => s + p.renda, 0);
    if (adultos.length) {
      const u = rng.next();
      const pCarro = rendaCasa > 3 * SM ? 0.7 : rendaCasa > 1.5 * SM ? 0.45 : 0.2;
      if (u < pCarro) adultos[0].veiculo = "carro";
      else if (u < pCarro + 0.25) adultos[0].veiculo = "moto";
    }
    const v = rng.next();
    const rel = v < 0.57 ? "catolica" : v < 0.87 ? "evangelica" : "nenhuma";
    for (const m of k.moradores) pessoas[m].religiao = rel;
  }

  // ---------- Personagens principais ----------
  const usados = new Set<number>();
  /** perfil: sexo e idade (obrigatórios); extra: o resto do perfil, relaxado se ninguém servir. */
  const plantar = (papel: Papel, perfil: (p: PessoaCidade) => boolean, extra: (p: PessoaCidade) => boolean, ajuste: (p: PessoaCidade) => void) => {
    const livresP = pessoas.filter((p) => !usados.has(p.id) && p.ocupacao !== "prefeito" && perfil(p));
    const cands = livresP.filter(extra);
    const p = rng.pick(cands.length ? cands : livresP);
    usados.add(p.id);
    p.papel = papel;
    p.nome = PERSONAGENS[papel].nome;
    p.descricao = PERSONAGENS[papel].descricao;
    ajuste(p);
    return p;
  };
  const tamanhoCasa = (p: PessoaCidade) => casas[p.casa].moradores.length;
  plantar("antonio", (p) => p.sexo === "M" && p.idade >= 66 && p.idade <= 70, (p) => tamanhoCasa(p) === 1, (p) => {
    p.ocupacao = "aposentado";
    p.renda = SM;
    p.tracos.generosidade = 0.7;
  });
  const mercearia = lugares.find((l) => l.nome === "Mercearia da Cida")!;
  plantar("cida", (p) => p.sexo === "F" && p.idade >= 50 && p.idade <= 58, () => true, (p) => {
    const antigo = mercearia.dono;
    if (antigo !== undefined && antigo !== p.id) {
      pessoas[antigo].trabalho = p.trabalho ?? rng.pick(negocios).id;
    }
    p.ocupacao = "comerciante";
    p.trabalho = mercearia.id;
    p.renda = faixa(2.2, 2.8);
    mercearia.dono = p.id;
  });
  plantar("lucas", (p) => p.sexo === "M" && p.idade >= 18 && p.idade <= 20, (p) => casas[p.casa].moradores.some((m) => pessoas[m].sexo === "F" && pessoas[m].idade >= 36), (p) => {
    p.ocupacao = "desempregado";
    p.trabalho = null;
    p.renda = 0;
  });
  plantar("patricia", (p) => p.sexo === "F" && p.idade >= 28 && p.idade <= 34, () => true, (p) => {
    p.ocupacao = "prefeitura";
    p.trabalho = posto;
    p.estavel = true;
    p.renda = faixa(1.9, 2.3);
  });
  plantar("ze", (p) => p.sexo === "M" && p.idade >= 40 && p.idade <= 45, () => true, (p) => {
    p.ocupacao = "roca";
    p.trabalho = lugaresDo("roca")[0].id;
    p.veiculo = "caminhonete";
    p.renda = faixa(1.8, 2.4);
  });
  plantar("marina", (p) => p.sexo === "F" && p.idade >= 24 && p.idade <= 28, (p) => conjuge[p.id] < 0, (p) => {
    p.ocupacao = "prefeitura";
    p.trabalho = escola;
    p.estavel = true;
    p.renda = faixa(2.0, 2.4);
  });
  plantar("paulo", (p) => p.sexo === "M" && p.idade >= 45 && p.idade <= 52, (p) => !!p.vereador, () => {});
  // Se ninguém do perfil era vereador, Paulo assume a vaga de um deles (a Câmara continua com 9).
  const paulo = pessoas.find((p) => p.papel === "paulo")!;
  if (!paulo.vereador) {
    paulo.vereador = true;
    paulo.renda += SM * 2;
    const sai = rng.pick(pessoas.filter((v) => v.vereador && v.id !== paulo.id));
    sai.vereador = false;
    sai.renda -= SM * 2;
  }
  plantar("robson", (p) => p.sexo === "M" && p.idade >= 33 && p.idade <= 37, () => true, (p) => {
    p.ocupacao = "bico";
    p.trabalho = null;
    p.renda = faixa(0.5, 0.8);
    Object.assign(p.tracos, { oportunismo: 0.95, honestidade: 0.12, curiosidade: 0.8, sociabilidade: 0.8 });
  });
  plantar("lurdes", (p) => p.sexo === "F" && p.idade >= 70 && p.idade <= 74, () => true, (p) => {
    p.ocupacao = "aposentado";
    Object.assign(p.tracos, { fofoca: 1, sociabilidade: 0.95, curiosidade: 0.9, oportunismo: 0.15 });
  });
  const prefeito = pessoas.find((p) => p.ocupacao === "prefeito");
  if (prefeito) {
    usados.add(prefeito.id);
    prefeito.papel = "valdir";
    prefeito.nome = PERSONAGENS.valdir.nome;
    prefeito.descricao = PERSONAGENS.valdir.descricao;
    Object.assign(prefeito.tracos, { oportunismo: 0.75, honestidade: 0.35, sociabilidade: 0.9, curiosidade: 0.6 });
  }

  // ---------- Grupos do experimento ----------
  const sim = pessoas.filter((p) => p.papel && (PAPEIS_SIM as string[]).includes(p.papel));
  const candSim = rng.shuffle(pessoas.filter((p) => !usados.has(p.id) && p.idade >= 18));
  for (const p of candSim) {
    if (sim.length >= c.grupoSim) break;
    sim.push(p);
  }
  for (const p of sim) p.grupo = "sim";
  // gêmeo: mesma ocupação e sexo, idade, renda e casa parecidas (os personagens escolhem primeiro)
  for (const p of sim) {
    const livre = (q: PessoaCidade) => q.grupo === "cidade" && !q.papel && q.sexo === p.sexo && q.idade >= 18;
    const niveis = [
      (q: PessoaCidade) => livre(q) && q.ocupacao === p.ocupacao && !!q.vereador === !!p.vereador,
      (q: PessoaCidade) => livre(q) && !!q.vereador === !!p.vereador,
      livre,
    ];
    let pool: PessoaCidade[] = [];
    for (const f of niveis) {
      pool = pessoas.filter(f);
      if (pool.length) break;
    }
    let melhor = pool[0], md = Infinity;
    for (const q of pool) {
      // a casa pesa tanto quanto a renda: aluguel e quantos dividem as contas mudam o fim do mês
      const kq = casas[q.casa], kp = casas[p.casa];
      const adultos = (k: CasaCidade) => k.moradores.filter((m) => pessoas[m].idade >= 16).length;
      const d = Math.abs(q.idade - p.idade) / 5 + Math.abs(q.renda - p.renda) / SM + (kq.aluguel === kp.aluguel ? 0 : 3) + Math.abs(adultos(kq) - adultos(kp)) * 0.8 + Math.abs(kq.moradores.length - kp.moradores.length) * 0.3;
      if (d < md) (md = d), (melhor = q);
    }
    // par formado: cara ou coroa decide quem do par segue a regra (os personagens são sempre SIM).
    // Assim o "mais parecido que sobrou" não cai sempre do mesmo lado, e a comparação fica justa.
    let s = p, g = melhor;
    if (!p.papel && rng.chance(0.5)) (s = melhor), (g = p);
    s.grupo = "sim";
    g.grupo = "controle";
    g.gemeo = s.id;
    s.gemeo = g.id;
  }
  // os personagens são criados com renda escolhida: o gêmeo de cada um passa a ganhar o mesmo (±5%),
  // senão a diferença de salário pesaria mais que a regra
  for (const p of pessoas) if (p.grupo === "sim" && p.papel && p.gemeo !== null) pessoas[p.gemeo].renda = Math.round(p.renda * rng.range(0.95, 1.05));
  // a gêmea da Cida também é dona de mercearia
  const cida = pessoas.find((p) => p.papel === "cida")!;
  const gCida = pessoas[cida.gemeo!];
  const outraMercearia = lugares.find((l) => l.tipo === "mercearia" && l.id !== mercearia.id)!;
  if (outraMercearia.dono !== undefined && outraMercearia.dono !== gCida.id) pessoas[outraMercearia.dono].trabalho = gCida.trabalho;
  outraMercearia.dono = gCida.id;
  gCida.ocupacao = "comerciante";
  gCida.trabalho = outraMercearia.id;
  gCida.renda = Math.round(cida.renda * rng.range(0.9, 1.1));

  // ---------- Quem conhece quem ----------
  const lacos: [number, number, number][] = [];
  const ligar = (a: number, b: number, v: number) => {
    if (a !== b) lacos.push([a, b, v]);
  };
  for (const k of casas) for (const a of k.moradores) for (const b of k.moradores) if (a < b) ligar(a, b, 0.8);
  for (const [ka, kb] of parentesOk) for (const a of casas[ka].moradores) for (const b of casas[kb].moradores) ligar(a, b, 0.55);
  const porRua = new Map<number, number[]>();
  for (const k of casas) for (const m of k.moradores) if (pessoas[m].idade >= 12) porRua.set(k.rua, [...(porRua.get(k.rua) ?? []), m]);
  for (const lista of porRua.values()) for (const a of lista) for (let j = 0; j < 4; j++) {
    const b = rng.pick(lista);
    if (pessoas[b].casa !== pessoas[a].casa) ligar(a, b, 0.3);
  }
  const porTrabalho = new Map<number, number[]>();
  for (const p of pessoas) if (p.trabalho !== null) porTrabalho.set(p.trabalho, [...(porTrabalho.get(p.trabalho) ?? []), p.id]);
  for (const lista of porTrabalho.values()) for (const a of lista) for (let j = 0; j < Math.min(8, lista.length - 1); j++) ligar(a, rng.pick(lista), 0.3);
  for (const rel of ["catolica", "evangelica"] as const) {
    const fieis = pessoas.filter((p) => p.religiao === rel && p.idade >= 12).map((p) => p.id);
    for (const a of fieis) for (let j = 0; j < 5; j++) ligar(a, rng.pick(fieis), 0.3);
  }
  const vereadoresIds = pessoas.filter((p) => p.vereador || p.ocupacao === "prefeito").map((p) => p.id);
  for (const a of vereadoresIds) for (const b of vereadoresIds) if (a < b) ligar(a, b, 0.35);
  const adultos = pessoas.filter((p) => p.idade >= 15).map((p) => p.id);
  for (const a of adultos) {
    const n = Math.round(8 + pessoas[a].tracos.sociabilidade * 20);
    for (let j = 0; j < n; j++) ligar(a, rng.pick(adultos), rng.range(0.1, 0.3));
  }

  return { pessoas, casas, lugares, lacos, parentes: parentesOk };
}

function tracos(rng: Rng, idade: number, sexo: "F" | "M"): TracosCidade {
  const idosa = idade >= 60;
  return {
    generosidade: rng.traco(0.5, 0.2),
    oportunismo: clamp(rng.traco(0.3, 0.2) * (rng.chance(0.08) ? 2.2 : 1), 0, 1),
    honestidade: rng.traco(0.68, 0.18),
    fofoca: rng.traco(idosa ? 0.55 : sexo === "F" ? 0.47 : 0.4, 0.22),
    sociabilidade: rng.traco(0.5, 0.2),
    curiosidade: rng.traco(0.4, 0.2),
  };
}
