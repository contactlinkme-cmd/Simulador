// Ficha de fatos de uma seed: personagens, eventos importantes, ano a ano.
// Uso: npx tsx ferramentas/governo/fatos.ts saida/<id>/seed-04.json
import { readFileSync } from "node:fs";
import { ReplayGoverno, CidadeSimulada } from "../../src/shared/governo";
const r = JSON.parse(readFileSync(process.argv[2], "utf8")) as ReplayGoverno;
const data = (d: number) => new Date(Date.UTC(r.cenario.anoPosse, 0, 1) + d * 864e5).toISOString().slice(0, 10);
const nome = (c: CidadeSimulada, i: number) => {
  const p = r.pessoas[i] ?? c.pessoasNovas.find((q) => q.id === i);
  return p ? `${p.nome}${p.papel ? "[" + p.papel + "]" : ""}` : `#${i}`;
};
console.log("Personagens:");
for (const p of r.pessoas.filter((p) => p.papel)) console.log(`  ${p.id} ${p.nome} ${p.sobrenome} ${p.idade}a ${p.papel}: ${p.descricao} (${p.ocupacao}, R$ ${p.renda})`);
for (const c of [r.A, r.B]) {
  console.log(`\n===== ${c.nome} (${c.governoInicial}) =====`);
  for (const e of c.eventos) {
    const papel = e.agentes.some((i) => r.pessoas[i]?.papel);
    if (e.importancia >= 8 || papel || ["corte", "fundo_credito", "emprestimo_prefeitura", "equipe_saude", "divida_quitada", "salario_atrasado"].includes(e.tipo))
      console.log(`  dia ${String(e.dia).padStart(4)} ${data(e.dia)} ${e.tipo.padEnd(22)} ${e.agentes.map((i) => nome(c, i)).join(",")} ${JSON.stringify(e.dados ?? {})}`);
  }
  console.log("  eleição:", JSON.stringify(c.eleicao));
  console.log("  opinião/renda da casa dos personagens no fim de cada ano:");
  for (const [papel, op] of Object.entries(c.opiniao)) {
    const rc = c.rendaCasa[papel];
    console.log(`   ${papel.padEnd(9)} op ${[11, 23, 35, 45, 59, 71, 83, 95].map((m) => (op[m] ?? NaN).toFixed(2)).join(" ")} | renda ${[0, 11, 23, 35, 45, 59, 71, 83, 95].map((m) => rc[m]).join(" ")}`);
  }
}
