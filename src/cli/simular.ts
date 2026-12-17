// Uso: npm run simular -- cenarios/<cenario>.json
//
// 1. Roda o cenário N vezes (seeds 1..N).
// 2. Salva um resumo com as médias em saida/<id>/.
// 3. Escolhe a execução mais próxima da média e roda de novo gravando os quadros
//    (o motor é determinístico: mesma seed, mesmo resultado).

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Cenario, Resumo, ResultadoRun } from "../shared/tipos";
import { diaDoTick } from "../shared/tempo";
import { simular } from "../sim/motor";
import { compactar } from "../sim/compactar";

const args = process.argv.slice(2);
const arquivo = args.find((a) => !a.startsWith("--"));
if (!arquivo) {
  console.error("Uso: npm run simular -- cenarios/<cenario>.json");
  process.exit(1);
}
const lerJson = <T>(caminho: string): T => JSON.parse(readFileSync(caminho, "utf8").replace(/^﻿/, ""));
const cenario = lerJson<Cenario>(resolve(arquivo));
const pastaSaida = resolve("saida", cenario.id);
mkdirSync(pastaSaida, { recursive: true });

console.log(`\n> ${cenario.titulo}: ${cenario.populacao} pessoas, ${cenario.dias} dias, ${cenario.simulacoes} simulações\n`);

const pad = (v: number | string, n: number) => String(v).padStart(n);
const runs: ResultadoRun[] = [];
const vivosPorRun: number[][] = [];
for (let seed = 1; seed <= cenario.simulacoes; seed++) {
  const t0 = performance.now();
  const { replay: r } = simular(cenario, seed, { gravar: false });
  const s = ((performance.now() - t0) / 1000).toFixed(1);
  runs.push(r.resultado);
  vivosPorRun.push(r.dias.map((d) => d.vivos));
  const x = r.resultado;
  console.log(
    `  seed ${pad(seed, 2)}  náufragos vivos ${pad(x.sobreviventes, 2)}  nasc ${pad(x.nascimentos, 2)}  pop ${pad(x.populacao, 2)}  mortes ${pad(x.mortes, 2)}  ` +
      `roubos ${pad(x.roubos, 4)}  partilhas ${pad(x.partilhas, 4)}  grupos ${pad(x.grupos, 2)}  abrigos ${pad(x.abrigos, 2)}  (${s} s)`,
  );
}

const chaves = ["sobreviventes", "mortes", "roubos", "partilhas", "grupos", "abrigos", "nascimentos", "populacao"] as const;
const media = Object.fromEntries(chaves.map((k) => [k, runs.reduce((s, r) => s + r[k], 0) / runs.length])) as Resumo["media"];

// Execução representativa: menor distância normalizada até a média.
const desvio = (k: (typeof chaves)[number]) => Math.sqrt(runs.reduce((s, r) => s + (r[k] - media[k]) ** 2, 0) / runs.length) || 1;
const distancia = (r: ResultadoRun) =>
  (["sobreviventes", "nascimentos", "roubos", "partilhas", "grupos"] as const).reduce((s, k) => s + ((r[k] - media[k]) / desvio(k)) ** 2, 0);
const representativa = [...runs].sort((a, b) => distancia(a) - distancia(b))[0].seed;

const nDias = Math.min(...vivosPorRun.map((v) => v.length));
const vivosPorDia = Array.from({ length: nDias }, (_, d) => Math.round((vivosPorRun.reduce((s, v) => s + v[d], 0) / vivosPorRun.length) * 10) / 10);
const resumo: Resumo = { cenario, runs, media, representativa, vivosPorDia };
writeFileSync(join(pastaSaida, "resumo.json"), JSON.stringify(resumo, null, 2));

console.log(
  `\n  MÉDIA    náufragos vivos ${media.sobreviventes.toFixed(1)}  nascimentos ${media.nascimentos.toFixed(1)}  população ${media.populacao.toFixed(1)}  ` +
    `mortes ${media.mortes.toFixed(1)}  roubos ${media.roubos.toFixed(1)}  partilhas ${media.partilhas.toFixed(1)}  grupos ${media.grupos.toFixed(1)}`,
);
console.log(`  Representativa: seed ${representativa}\n`);

const { replay: escolhido, brutos } = simular(cenario, representativa, { gravar: true });
compactar(escolhido, brutos, []);
const json = JSON.stringify(escolhido);
writeFileSync(join(pastaSaida, `seed-${String(representativa).padStart(2, "0")}.json`), json);
console.log(`  Replay: ${(json.length / 1e6).toFixed(1)} MB, ${escolhido.quadros.length} quadros, ${escolhido.baloes.length} balões`);

console.log("\n  Como a ilha evoluiu (execução escolhida):");
console.log("     dia   vivos  nasc  mortes  roças  comida  fome");
for (const d of escolhido.dias.filter((d) => d.dia % 60 === 0 || d.dia === 30)) {
  console.log(
    `   ${pad(d.dia, 5)}  ${pad(d.vivos, 6)}  ${pad(d.nascimentosTotal, 4)}  ${pad(d.mortesTotal, 6)}  ${pad(d.rocas, 5)}  ${pad(d.comidaTotal, 6)}  ${pad(d.fomeMedia, 5)}`,
  );
}

console.log("\n  Eventos da execução escolhida:");
for (const e of escolhido.eventos.filter((e) => e.importancia >= 6)) {
  const nomes = e.agentes.map((i) => escolhido.agentes[i].nome).join(", ");
  const extra = e.dados ? `  ${JSON.stringify(e.dados)}` : "";
  console.log(`   dia ${pad(diaDoTick(e.tick), 4)}  ${e.tipo.padEnd(20)} ${nomes}${extra}`);
}
console.log("");
