# Motor de simulação social

Um laboratório em TypeScript: você descreve uma população real num arquivo de cenário, o motor simula a vida
dela — dia a dia, hora a hora — e grava tudo num **replay** que dá para analisar.

Três ideias sustentam o método:

1. **Cidades gêmeas.** Duas populações idênticas, com a mesma gente e a mesma sorte. Numa você muda uma coisa;
   na outra, nada. A diferença entre as duas é o efeito daquela mudança, sem mais nada no meio.
2. **Determinismo.** A mesma seed dá sempre o mesmo resultado: dá para repetir, conferir e discutir.
3. **Nada inventado.** Cada parâmetro do motor tem fonte real (Censo, Cempre, Siconfi, DATASUS, a lei).
   Onde não há dado, o número é marcado como estimativa e testado na sensibilidade.

👉 **[COMO-USAR.md](COMO-USAR.md)** leva do zero a um resultado conferido: escolher o motor, escrever o cenário
com dados reais (inclusive com ajuda de uma IA), rodar, calibrar, placebo e teste de sensibilidade.

## Os três motores

| Motor | O que simula | Comando |
|---|---|---|
| `src/sim/` | Um grupo isolado num mapa: comida, água, abrigo, doença, filhos, roubo, grupos | `npm run simular` |
| `src/cidade/` | Uma cidade de hoje: rotina por ocupação, convívio, conversa e fofoca | `npm run simular-cidade` |
| `src/governo/` | Duas cidades gêmeas por vários anos: emprego, empresas, prefeitura, saúde, eleição | `npm run simular-governo` |

## Como rodar

```bash
npm install
npx tsc --noEmit -p .                                 # checagem de tipos
npm run simular-governo -- cenarios/<seu-cenario>.json
```

Precisa de Node 20 ou mais novo. A pasta `cenarios/` vem vazia: o experimento é seu, e o formato de cada motor
está em [`cenarios/LEIAME.md`](cenarios/LEIAME.md). Cada execução grava `saida/<id>/seed-NN.json` (o replay) e
`resumo.json` (as médias, a seed representativa e a escolhida).

## Mapa das pastas

| Pasta | O que é |
|---|---|
| `src/sim`, `src/cidade`, `src/governo` | os motores de simulação |
| `src/shared` | os tipos: cenário, replay, pessoas, cidade |
| `src/cli` | os comandos de linha |
| `ferramentas/governo` | análise de um replay: diagnóstico ano a ano e ficha de fatos |
| `cenarios/` | o seu experimento (vazia no repositório) |

## Isto é só o motor

Este repositório traz a máquina, não os experimentos de ninguém. Ficaram de fora, de propósito: cenários
prontos, replays, textos, narração, áudio, imagens, vídeo e qualquer dado de um experimento já publicado.
Nada aqui depende deles — escreva o seu cenário e o motor roda.

## Licença

A definir pelo autor. Enquanto não houver um arquivo `LICENSE`, todos os direitos reservados.
