// Uso: npm run simular-governo -- cenarios/<seu-cenario>.json [--seeds 3] [--escolher 4] [--param chave=valor ...] [--pasta nome-em-saida]
//
// Roda as duas cidades gêmeas (A e B) em cada seed, compara e salva em saida/<id>/.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { CenarioGoverno, CidadeSimulada, ReplayGoverno, ResumoCidade } from "../shared/governo";
import { gerarCidadeG } from "../governo/populacao";
import { simularUmaCidade } from "../governo/motor";
import { Rng } from "../sim/rng";

const args = process.argv.slice(2);
const arquivo = args.find((a) => !a.startsWith("--") && a.endsWith(".json"));
if (!arquivo) {
  console.error("Uso: npm run simular-governo -- cenarios/<cenario>.json [--seeds N]");
  process.exit(1);
}
const cen: CenarioGoverno = JSON.parse(readFileSync(resolve(arquivo), "utf8").replace(/^﻿/, ""));
const iSeeds = args.indexOf("--seeds");
const nSeeds = iSeeds >= 0 ? Number(args[iSeeds + 1]) : cen.simulacoes;
const params: Record<string, number> = { ...(cen.parametros ?? {}) };
args.forEach((a, k) => {
  if (a === "--param") {
    const [c, v] = args[k + 1].split("=");
    params[c] = Number(v);
  }
});
cen.parametros = params;
const semSalvar = args.includes("--sem-salvar");
const iPasta = args.indexOf("--pasta");
const pasta = iPasta >= 0 ? resolve("saida", args[iPasta + 1]) : resolve("saida", cen.id + (args.includes("--param") ? "-teste" : ""));
if (!semSalvar) mkdirSync(pasta, { recursive: true });

const pad = (v: number | string, n: number) => String(v).padStart(n);
const reais = (v: number) => `R$ ${Math.round(v).toLocaleString("pt-BR")}`;
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

const cidade = gerarCidadeG(cen, new Rng(20263));
{
  const ps = cidade.pessoas;
  const cont = (f: (p: (typeof ps)[number]) => boolean) => ps.filter(f).length;
  console.log(`\n> ${cen.titulo}: ${cen.cidade} (${cen.modelo})`);
  console.log(`  ${ps.length} pessoas em ${cidade.casas.length} casas (${(ps.length / cidade.casas.length).toFixed(2)} por casa); ${cidade.firmas.length} empresas`);
  const ocs = new Map<string, number>();
  for (const p of ps) ocs.set(p.ocupacao, (ocs.get(p.ocupacao) ?? 0) + 1);
  console.log(`  ocupações: ${[...ocs].map(([k, v]) => `${k} ${v}`).join(", ")}`);
  console.log(`  0-14: ${cont((p) => p.idade < 15)}  15-29: ${cont((p) => p.idade >= 15 && p.idade < 30)}  30-59: ${cont((p) => p.idade >= 30 && p.idade < 60)}  60+: ${cont((p) => p.idade >= 60)}  mulheres: ${cont((p) => p.sexo === "F")}`);
  console.log("  Personagens:");
  for (const p of ps.filter((p) => p.papel)) console.log(`   ${(p.nome + " " + p.sobrenome).padEnd(22)} ${pad(p.idade, 2)} anos  ${p.ocupacao.padEnd(12)} ${reais(p.renda).padStart(9)}  casa de ${cidade.casas[p.casa].moradores.length}  ${p.descricao}`);
}

function calibrar(B: CidadeSimulada) {
  // teste de realismo: a cidade B (de controle) ano a ano. Compare cada coluna com o número real do SEU
  // município (PNAD, IBGE Demografia das Empresas, SIH/SUS, Censo): se a cidade de controle não parece com
  // a de verdade, o experimento não vale.
  console.log("\n  CALIBRAÇÃO (cidade B, seed 1)   compare com os números reais do seu município");
  console.log("  ano  desemprego  formais  informais  empresas  entrada  saída  internações/mil  óbitos/mil  nasc/mil  renda/pessoa  receita/ano     despesa/ano    caixa        pessoal/RCL");
  for (let a = 0; a < cen.anos; a++) {
    const ms = B.meses.slice(a * 12, a * 12 + 12);
    const soma = (f: (m: (typeof ms)[number]) => number) => ms.reduce((s, m) => s + f(m), 0);
    const pop = soma((m) => m.populacao) / 12;
    const emp0 = (a === 0 ? cidade.firmas.length : B.meses[a * 12 - 1].empresas);
    console.log(`  ${pad(a + 1, 3)}  ${pad(pct(soma((m) => m.desemprego) / 12), 9)}  ${pad((soma((m) => m.empregosFormais) / 12).toFixed(0), 7)}  ${pad((soma((m) => m.informais) / 12).toFixed(0), 9)}  ${pad(ms[11].empresas, 8)}  ${pad(pct(soma((m) => m.aberturas) / emp0), 7)}  ${pad(pct(soma((m) => m.fechamentos) / emp0), 5)}  ${pad(((soma((m) => m.internacoes) / pop) * 1000).toFixed(0), 15)}  ${pad(((soma((m) => m.obitos) / pop) * 1000).toFixed(1), 10)}  ${pad(((soma((m) => m.nascimentos) / pop) * 1000).toFixed(1), 8)}  ${reais(soma((m) => m.rendaPorPessoa) / 12).padStart(12)}  ${reais(soma((m) => m.receita)).padStart(12)}  ${reais(soma((m) => m.despesa)).padStart(12)}  ${reais(ms[11].caixa).padStart(11)}  ${pad(pct(ms[11].pessoalRcl), 8)}`);
  }
  process.exit(0);
}

if (args.includes("--calibrar")) {
  const B = simularUmaCidade(cidade, cen, { nome: "B", governo: cen.governoB, seed: 1 });
  calibrar(B);
}
console.log(`\n  ${nSeeds} seeds de ${cen.anos} anos.  A = ${cen.governoA}, B = ${cen.governoB}\n`);
console.log("  seed | desemprego ano 8  A / B | renda/pessoa ano 8   A / B | empresas ano 8 A / B | crédito  calote | salário serv. A / B | compras locais A / B | voto prefeito A / B | reeleito A / B");
const linhas: { seed: number; A: ResumoCidade; B: ResumoCidade }[] = [];
for (let seed = 1; seed <= nSeeds; seed++) {
  const t0 = performance.now();
  const A: CidadeSimulada = simularUmaCidade(cidade, cen, { nome: "A", governo: cen.governoA, seed });
  const B: CidadeSimulada = simularUmaCidade(cidade, cen, { nome: "B", governo: cen.governoB, seed });
  const a = A.resumo, b = B.resumo;
  linhas.push({ seed, A: a, B: b });
  if (!semSalvar) {
    const replay: ReplayGoverno = { versao: 1, cenario: cen, seed, dias: Math.round(cen.anos * 365.25), pessoas: cidade.pessoas, casas: cidade.casas, lugares: cidade.lugares, firmas: cidade.firmas, A, B };
    writeFileSync(join(pasta, `seed-${String(seed).padStart(2, "0")}.json`), JSON.stringify(replay));
  }
  const s = ((performance.now() - t0) / 1000).toFixed(1);
  console.log(
    `  ${pad(seed, 4)} | ${pad(pct(a.desempregoAno8), 6)} / ${pad(pct(b.desempregoAno8), 6)}     | ${reais(a.rendaAno8).padStart(9)} / ${reais(b.rendaAno8).padStart(9)} | ${pad(a.empresasAno8.toFixed(0), 5)} / ${pad(b.empresasAno8.toFixed(0), 4)}        | ${pad(a.creditos, 6)}  ${reais(a.calotes).padStart(8)} | ${reais(a.salarioServidorAno8).padStart(8)} / ${reais(b.salarioServidorAno8).padStart(8)} | ${pad(pct(a.comprasLocais), 6)} / ${pad(pct(b.comprasLocais), 6)}   | ${pad(pct(a.votosPrefeito), 6)} / ${pad(pct(b.votosPrefeito), 6)}  |  ${a.reeleito ? "sim" : "não"} / ${b.reeleito ? "sim" : "não"}   (${s} s)`,
  );
}

const media = (f: (r: ResumoCidade) => number, g: "A" | "B") => linhas.reduce((s, l) => s + f(l[g]), 0) / linhas.length;
const comp = (nome: string, f: (r: ResumoCidade) => number, fmt: (v: number) => string) =>
  console.log(`   ${nome.padEnd(34)} ${fmt(media(f, "A")).padStart(12)}  ${fmt(media(f, "B")).padStart(12)}   dif ${fmt(media(f, "A") - media(f, "B")).padStart(10)}`);
console.log("\n  MÉDIA DAS SEEDS                              A             B");
comp("desemprego, ano 4", (r) => r.desempregoAno4, pct);
comp("desemprego, ano 8", (r) => r.desempregoAno8, pct);
comp("renda por pessoa, ano 4", (r) => r.rendaAno4, reais);
comp("renda por pessoa, ano 8", (r) => r.rendaAno8, reais);
comp("empresas, ano 4", (r) => r.empresasAno4, (v) => v.toFixed(1));
comp("empresas, ano 8", (r) => r.empresasAno8, (v) => v.toFixed(1));
comp("empresas abertas (8 anos)", (r) => r.aberturas, (v) => v.toFixed(1));
comp("empresas fechadas (8 anos)", (r) => r.fechamentos, (v) => v.toFixed(1));
comp("microcréditos", (r) => r.creditos, (v) => v.toFixed(1));
comp("calotes no fundo", (r) => r.calotes, reais);
comp("salário médio do servidor, fim", (r) => r.salarioServidorAno8, reais);
comp("compras na cidade", (r) => r.comprasLocais, pct);
comp("caixa da prefeitura, fim", (r) => r.caixaAno8, reais);
comp("dívida, fim", (r) => r.dividaAno8, reais);
comp("internações", (r) => r.internacoes, (v) => v.toFixed(1));
comp("internações evitáveis", (r) => r.evitaveis, (v) => v.toFixed(1));
comp("óbitos", (r) => r.obitos, (v) => v.toFixed(1));
comp("aprovação na eleição", (r) => r.aprovacaoEleicao, pct);
comp("votos válidos do prefeito", (r) => r.votosPrefeito, pct);
console.log(`   reeleitos: A ${linhas.filter((l) => l.A.reeleito).length} de ${linhas.length}   B ${linhas.filter((l) => l.B.reeleito).length} de ${linhas.length}`);

if (!semSalvar) {
  // seed mais perto da média da diferença de renda e desemprego no ano 8
  const dif = (l: (typeof linhas)[number]) => [l.A.rendaAno8 - l.B.rendaAno8, l.A.desempregoAno8 - l.B.desempregoAno8];
  const m = [0, 1].map((k) => linhas.reduce((s, l) => s + dif(l)[k], 0) / linhas.length);
  const sd = [0, 1].map((k) => Math.sqrt(linhas.reduce((s, l) => s + (dif(l)[k] - m[k]) ** 2, 0) / linhas.length) || 1);
  const rep = [...linhas].sort((x, y) => dif(x).reduce((s, v, k) => s + ((v - m[k]) / sd[k]) ** 2, 0) - dif(y).reduce((s, v, k) => s + ((v - m[k]) / sd[k]) ** 2, 0))[0].seed;
  const iEsc = args.indexOf("--escolher");
  const escolhida = iEsc >= 0 ? Number(args[iEsc + 1]) : rep;
  writeFileSync(join(pasta, "resumo.json"), JSON.stringify({ cenario: cen, linhas, representativa: rep, escolhida }, null, 2));
  console.log(`\n  Mais perto da média: seed ${rep}.  Escolhida: ${escolhida}  (${pasta})`);
}
console.log("");
