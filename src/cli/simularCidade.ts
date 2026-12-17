// Uso: npm run simular-cidade -- cenarios/<seu-cenario>.json [--seeds 3] [--escolher 9]
//
// Roda o experimento da cidade N vezes, compara SIM e controle em cada uma e na média,
// escolhe a execução mais próxima da média e salva tudo em saida/<id>/.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { CenarioCidade, Medidas, ResultadoCidade } from "../shared/cidade";
import { diaDoTick } from "../shared/tempo";
import { simularCidade } from "../cidade/motor";
import { gerarCidade } from "../cidade/populacao";
import { Rng } from "../sim/rng";

const args = process.argv.slice(2);
const arquivo = args.find((a) => !a.startsWith("--") && a.endsWith(".json"));
if (!arquivo) {
  console.error("Uso: npm run simular-cidade -- cenarios/<cenario>.json [--seeds N]");
  process.exit(1);
}
const lerJson = <T>(caminho: string): T => JSON.parse(readFileSync(caminho, "utf8").replace(/^﻿/, ""));
const cenario = lerJson<CenarioCidade>(resolve(arquivo));
const iSeeds = args.indexOf("--seeds");
const nSeeds = iSeeds >= 0 ? Number(args[iSeeds + 1]) : cenario.simulacoes;
const pasta = resolve("saida", cenario.id);
mkdirSync(pasta, { recursive: true });

const pad = (v: number | string, n: number) => String(v).padStart(n);
const reais = (v: number) => `R$ ${Math.round(v).toLocaleString("pt-BR")}`;

// ---------- A cidade (igual em todas as seeds) ----------
{
  const cid = gerarCidade(cenario, new Rng(20260));
  const ps = cid.pessoas;
  const contar = (f: (p: (typeof ps)[number]) => boolean) => ps.filter(f).length;
  console.log(`\n> ${cenario.titulo}: ${cenario.cidade} (dados de ${cenario.modelo})`);
  console.log(`  ${ps.length} pessoas em ${cid.casas.length} casas (${(ps.length / cid.casas.length).toFixed(2)} por casa)`);
  console.log(
    `  0-14: ${contar((p) => p.idade < 15)}   15-29: ${contar((p) => p.idade >= 15 && p.idade < 30)}   30-59: ${contar((p) => p.idade >= 30 && p.idade < 60)}   60+: ${contar((p) => p.idade >= 60)}   mulheres: ${contar((p) => p.sexo === "F")}`,
  );
  const ocs = new Map<string, number>();
  for (const p of ps) ocs.set(p.ocupacao, (ocs.get(p.ocupacao) ?? 0) + 1);
  console.log(`  ocupações: ${[...ocs].map(([k, v]) => `${k} ${v}`).join(", ")}`);
  console.log(`  emprego formal na cidade: ${contar((p) => ["prefeitura", "comercio", "comerciante", "prefeito"].includes(p.ocupacao))}   vereadores: ${contar((p) => !!p.vereador)}`);
  console.log("\n  Personagens:");
  for (const p of ps.filter((p) => p.papel)) {
    const g = p.gemeo !== null ? ps[p.gemeo] : null;
    console.log(
      `   ${p.grupo.padEnd(8)} ${(p.nome + " " + p.sobrenome).padEnd(24)} ${pad(p.idade, 2)} anos  ${p.ocupacao.padEnd(12)} ${reais(p.renda).padStart(9)}  casa de ${cid.casas[p.casa].moradores.length}` +
        (g ? `   gêmeo: ${g.nome} ${g.sobrenome}, ${g.idade}, ${g.ocupacao}, ${reais(g.renda)}` : ""),
    );
  }
}

// ---------- As simulações ----------
console.log(`\n  ${nSeeds} simulações de ${cenario.dias} dias\n`);
console.log("  seed   suspeitam  sabem  SIM expostos  SIM×SIM  pedidos SIM/ctrl   patrimônio SIM / ctrl       estresse     burnout   (tempo)");
const runs: ResultadoCidade[] = [];
for (let seed = 1; seed <= nSeeds; seed++) {
  const t0 = performance.now();
  const { replay } = simularCidade(cenario, seed);
  const r = replay.resultado;
  runs.push(r);
  writeFileSync(join(pasta, `seed-${String(seed).padStart(2, "0")}.json`), JSON.stringify(replay));
  const s = ((performance.now() - t0) / 1000).toFixed(1);
  console.log(
    `  ${pad(seed, 4)}   ${pad(r.suspeitamNoFim, 9)}  ${pad(r.sabemNoFim, 5)}  ${pad(r.simExpostos, 12)}  ${pad(r.simSeDescobriram, 7)}  ${pad(r.pedidosPorSim, 7)} / ${pad(r.pedidosPorControle, 6)}   ${reais(r.sim.patrimonio).padStart(10)} / ${reais(r.controle.patrimonio).padStart(10)}   ${pad(r.sim.estresse.toFixed(0), 4)} / ${pad(r.controle.estresse.toFixed(0), 3)}   ${pad(r.burnoutsSim, 3)} / ${pad(r.burnoutsControle, 2)}   (${s} s)`,
  );
}

const mediaDe = (f: (r: ResultadoCidade) => number) => runs.reduce((s, r) => s + f(r), 0) / runs.length;
const chavesM: (keyof Medidas)[] = ["patrimonio", "divida", "estresse", "amigos", "horas", "perdido", "querido"];
const media = (g: "sim" | "controle") => Object.fromEntries(chavesM.map((k) => [k, Math.round(mediaDe((r) => r[g][k]) * 10) / 10])) as unknown as Medidas;
const mSim = media("sim"), mCtrl = media("controle");
console.log("\n  MÉDIA DAS SIMULAÇÕES        SIM        controle");
const linha = (nome: string, a: number | string, b: number | string) => console.log(`   ${nome.padEnd(24)} ${String(a).padStart(10)}  ${String(b).padStart(10)}`);
linha("patrimônio (R$)", Math.round(mSim.patrimonio), Math.round(mCtrl.patrimonio));
linha("dívida no banco (R$)", Math.round(mSim.divida), Math.round(mCtrl.divida));
linha("dinheiro perdido (R$)", Math.round(mSim.perdido), Math.round(mCtrl.perdido));
linha("horas em favores", Math.round(mSim.horas), Math.round(mCtrl.horas));
linha("estresse (0-100)", mSim.estresse.toFixed(1), mCtrl.estresse.toFixed(1));
linha("amigos", mSim.amigos.toFixed(1), mCtrl.amigos.toFixed(1));
linha("pessoas que gostam dele", mSim.querido.toFixed(1), mCtrl.querido.toFixed(1));
linha("pedidos recebidos", mediaDe((r) => r.pedidosPorSim).toFixed(0), mediaDe((r) => r.pedidosPorControle).toFixed(0));
linha("burnouts", mediaDe((r) => r.burnoutsSim).toFixed(1), mediaDe((r) => r.burnoutsControle).toFixed(1));
console.log(`   1ª suspeita: dia ${mediaDe((r) => r.diaPrimeiraSuspeita ?? cenario.dias).toFixed(0)}   1ª confirmação: dia ${mediaDe((r) => r.diaPrimeiraConfirmacao ?? cenario.dias).toFixed(0)}   suspeitam no fim: ${mediaDe((r) => r.suspeitamNoFim).toFixed(0)}   sabem: ${mediaDe((r) => r.sabemNoFim).toFixed(0)}`);

// execução representativa: a mais próxima da média
const chavesR = ["suspeitamNoFim", "sabemNoFim", "simExpostos", "pedidosPorSim", "burnoutsSim"] as const;
const desvio = (k: (typeof chavesR)[number]) => Math.sqrt(mediaDe((r) => (r[k] - mediaDe((x) => x[k])) ** 2)) || 1;
const dist = (r: ResultadoCidade) => chavesR.reduce((s, k) => s + ((r[k] - mediaDe((x) => x[k])) / desvio(k)) ** 2, 0) + ((r.sim.patrimonio - mSim.patrimonio) / (Math.abs(mSim.patrimonio) + 500)) ** 2;
const representativa = [...runs].sort((a, b) => dist(a) - dist(b))[0].seed;
// --escolher N: a seed que você vai usar, quando ela não é a mais próxima da média (a escolha fica registrada)
const iEsc = args.indexOf("--escolher");
const rep = iEsc >= 0 ? Number(args[iEsc + 1]) : representativa;
writeFileSync(join(pasta, "resumo.json"), JSON.stringify({ cenario, runs, media: { sim: mSim, controle: mCtrl }, representativa, escolhida: rep }, null, 2));
console.log(`\n  Mais próxima da média: seed ${representativa}.  Escolhida: seed ${rep}  (saida/${cenario.id}/seed-${String(rep).padStart(2, "0")}.json)`);

// eventos da representativa
const escolhido = lerJson<import("../shared/cidade").ReplayCidade>(join(pasta, `seed-${String(rep).padStart(2, "0")}.json`));
const nome = (i: number) => {
  const p = escolhido.pessoas[i];
  return `${p.nome}${p.papel ? "" : " " + p.sobrenome}${p.grupo === "sim" ? "*" : ""}`;
};
console.log("\n  Mês a mês:  desconfiam  sabem  SIM expostos   patrimônio SIM / controle   estresse SIM / controle");
for (let m = 0; m < 12; m++) {
  const d = escolhido.dias[Math.min(escolhido.dias.length - 1, m * 30 + 29)];
  console.log(`   ${pad(m + 1, 3)}       ${pad(d.suspeitam, 9)}  ${pad(d.sabem, 5)}  ${pad(d.simExpostos, 12)}   ${reais(d.sim.patrimonio).padStart(10)} / ${reais(d.controle.patrimonio).padStart(10)}     ${pad(d.sim.estresse.toFixed(1), 5)} / ${d.controle.estresse.toFixed(1)}`);
}
console.log("\n  Eventos (importância >= 7; * = SIM):");
for (const e of escolhido.eventos.filter((e) => e.importancia >= 7)) {
  const extra = e.dados ? `  ${JSON.stringify(e.dados)}` : "";
  console.log(`   dia ${pad(diaDoTick(e.tick), 3)}  ${e.tipo.padEnd(20)} ${e.agentes.map(nome).join(", ")}${extra}`);
}
console.log("\n  SIM mais conhecidos no fim do ano:");
for (const f of escolhido.famaSim.slice(0, 8)) {
  const p = escolhido.pessoas[f.id];
  console.log(`   ${nome(f.id).padEnd(26)} ${pad(p.idade, 2)} anos  ${(p.ocupacao + (p.vereador ? ", vereador" : "")).padEnd(22)} desconfiam ${pad(f.suspeitam, 4)}  sabem ${pad(f.sabem, 3)}  pedidos ${pad(f.pedidos, 4)}`);
}
console.log("\n  Personagens no fim do ano:");
for (const se of escolhido.personagens) {
  const p = escolhido.pessoas[se.id];
  const u = se.dinheiro.length - 1;
  console.log(
    `   ${nome(se.id).padEnd(26)} ${p.grupo.padEnd(8)} dinheiro ${reais(se.dinheiro[u]).padStart(10)}  dívida ${reais(se.divida[u]).padStart(10)}  estresse ${pad(se.estresse[u], 3)}  desconfiam ${pad(se.suspeitam[u], 4)}  pedidos ${pad(se.pedidos[u], 4)}`,
  );
}
console.log("");
