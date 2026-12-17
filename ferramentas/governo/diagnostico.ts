// Diagnóstico ano a ano das duas cidades gêmeas (A e B) de um cenário, numa seed.
// Uso: npx tsx ferramentas/governo/diagnostico.ts cenarios/<seu-cenario>.json [seed]
import { readFileSync } from "node:fs";
import { CenarioGoverno, CidadeSimulada } from "../../src/shared/governo";
import { gerarCidadeG } from "../../src/governo/populacao";
import { simularUmaCidade } from "../../src/governo/motor";
import { Rng } from "../../src/sim/rng";

const cen = JSON.parse(readFileSync(process.argv[2], "utf8")) as CenarioGoverno;
const seed = Number(process.argv[3] ?? 1);
const base = gerarCidadeG(cen, new Rng(20263));
const E = cen.escala;
const mi = (v: number) => ((v * E) / 1e6).toFixed(1).padStart(6);
for (const [nome, gov] of [["A", cen.governoA], ["B", cen.governoB]] as const) {
  const c: CidadeSimulada = simularUmaCidade(base, cen, { nome, governo: gov, seed });
  console.log(`\n${nome} (${gov})  R$ mi da cidade real`);
  console.log(" ano  receita despesa  obras   juros  caixa  dívida  banco  atraso  equipes cobert. evitáveis óbitos desemp. renda  empresas aprov. governo");
  for (let a = 0; a < cen.anos; a++) {
    const ms = c.meses.slice(a * 12, a * 12 + 12);
    const s = (f: (m: (typeof ms)[0]) => number) => ms.reduce((x, m) => x + f(m), 0);
    const u = ms[ms.length - 1];
    console.log(
      `  ${a + 1}  ${mi(s((m) => m.receita))}  ${mi(s((m) => m.despesa))} ${mi(s((m) => m.obras))} ${mi(s((m) => m.jurosPagos))} ${mi(u.caixa)} ${mi(u.divida)} ${mi(u.dividaBanco)}   ${String(ms.filter((m) => m.salarioAtrasado).length).padStart(2)}      ${u.equipesSaude.toFixed(1)}   ${(u.cobertura * 100).toFixed(0).padStart(3)}%     ${String(s((m) => m.evitaveis)).padStart(3)}     ${String(s((m) => m.obitos)).padStart(3)}   ${(s((m) => m.desemprego) / 12 * 100).toFixed(1)}%  ${(s((m) => m.rendaPorPessoa) / 12).toFixed(0)}   ${u.empresas}    ${(u.aprovacao * 100).toFixed(0)}%  ${u.governo}`,
    );
  }
  const fech = c.eventos.filter((e) => e.tipo === "fecha_empresa").map((e) => `${Math.floor(e.dia / 365.25) + 1}:${e.dados?.firma}(${e.dados?.motivo})`);
  console.log("  fechamentos:", fech.join("; "));
  console.log("  eleição:", JSON.stringify(c.eleicao));
}
